import { decryptRecord, encryptRecord, type Sealed } from '../crypto/vault.ts'
import type { TaskChange } from '../backend/types.ts'
import { parseTask, type Task, type TaskWithId } from './task.ts'

export type TaskRemote = {
  watch(onChange: (changes: TaskChange[]) => void, onError: (e: Error) => void): () => void
  put(id: string, sealed: Sealed): Promise<void>
  remove(id: string): Promise<void>
}

export type StoreState = {
  ready: boolean
  tasks: TaskWithId[]
  /** 同期先に届いていない変更の数 */
  unsent: number
  /** 復号できなかった記録の数。消さずに残し、件数だけ知らせる */
  unreadable: number
  error: string | null
}

/** 画面には変更をすぐ反映し、暗号化と送信は順番に裏で行う。 */
export class TaskStore {
  private tasks = new Map<string, Task>()
  private received = new Map<string, string | null>()
  private pending = new Map<string, number>()
  private unreadable = new Set<string>()
  private queue: Promise<void> = Promise.resolve()
  private listeners = new Set<() => void>()
  private state: StoreState = { ready: false, tasks: [], unsent: 0, unreadable: 0, error: null }
  private readonly key: CryptoKey
  private readonly remote: TaskRemote

  constructor(key: CryptoKey, remote: TaskRemote) {
    this.key = key
    this.remote = remote
  }

  start = () =>
    this.remote.watch(
      (changes) => void this.receive(changes),
      (e) => this.fail(e),
    )

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  getState = () => this.state

  add(task: Task): string {
    const id = crypto.randomUUID()
    this.write(id, task)
    return id
  }

  update(id: string, change: (task: Task) => Task) {
    const current = this.tasks.get(id)
    if (current) this.write(id, change(current))
  }

  remove(id: string) {
    this.write(id, null)
  }

  private emit(patch: Partial<StoreState> = {}) {
    this.state = {
      ...this.state,
      ...patch,
      tasks: [...this.tasks].map(([id, t]) => ({ ...t, id })),
      unreadable: this.unreadable.size,
    }
    for (const listener of this.listeners) listener()
  }

  private fail(e: unknown) {
    this.emit({ error: `同期に失敗しました: ${e instanceof Error ? e.message : String(e)}` })
  }

  private write(id: string, task: Task | null) {
    if (task) this.tasks.set(id, task)
    else this.tasks.delete(id)
    this.pending.set(id, (this.pending.get(id) ?? 0) + 1)
    this.emit({ unsent: this.state.unsent + 1, error: null })

    this.queue = this.queue.then(async () => {
      let sent: Promise<void>
      try {
        const sealed = task && (await encryptRecord(this.key, id, task))
        sent = sealed ? this.remote.put(id, sealed) : this.remote.remove(id)
      } catch (e) {
        sent = Promise.reject(e)
      }
      // 渡した後は、同期先からの通知にこの変更が含まれる
      const left = this.pending.get(id)! - 1
      if (left) this.pending.set(id, left)
      else this.pending.delete(id)
      // オフライン中は完了しないので、次の書き込みを待たせない
      sent
        .catch((e) => this.fail(e))
        .finally(() => this.emit({ unsent: this.state.unsent - 1 }))
    })
  }

  private async receive(changes: TaskChange[]) {
    await Promise.all(
      changes.map(async ({ id, sealed }) => {
        const version = sealed?.ct ?? null
        this.received.set(id, version)
        let task: Task | null = null
        let broken = false
        if (sealed) {
          try {
            task = parseTask(await decryptRecord(this.key, id, sealed))
          } catch {
            broken = true
          }
        }
        // 復号中に新しい通知や手元の変更があれば、そちらを優先する
        if (this.received.get(id) !== version || this.pending.has(id)) return
        if (broken) this.unreadable.add(id)
        else this.unreadable.delete(id)
        if (task) this.tasks.set(id, task)
        else this.tasks.delete(id)
      }),
    )
    this.emit({ ready: true })
  }
}

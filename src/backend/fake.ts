// 自動テスト用(vite --mode fake)。本番のビルドには入らない。
import type { Sealed, WrappedKey } from '../crypto/vault.ts'
import type { Backend, TaskChange, Vault } from './types.ts'

type Data = { check?: Sealed; keys: Record<string, WrappedKey>; tasks: Record<string, Sealed> }
const KEY = 'task-memo/fake'
const read = (): Data =>
  JSON.parse(localStorage.getItem(KEY) ?? '{"keys":{},"tasks":{}}') as Data
const write = (data: Data) => localStorage.setItem(KEY, JSON.stringify(data))

let notify: (changes: TaskChange[]) => void = () => {}

export const backend: Backend = {
  onUser(callback) {
    callback({ uid: 'test-uid', email: 'test@example.com' })
    return () => {}
  },
  signIn: async () => {},
  signOut: async () => {},
  async loadVault(): Promise<Vault | null> {
    const { check, keys } = read()
    return check ? { check, keys: Object.values(keys) } : null
  },
  async createVault(_uid, vault) {
    const data = read()
    if (data.check) throw new Error('exists')
    write({
      ...data,
      check: vault.check,
      keys: Object.fromEntries(vault.keys.map((k) => [k.id, k])),
    })
  },
  async putKey(_uid, key) {
    const data = read()
    data.keys[key.id] = key
    write(data)
  },
  watchTasks(_uid, onChange) {
    notify = onChange
    const all = Object.entries(read().tasks).map(([id, sealed]) => ({ id, sealed }))
    queueMicrotask(() => onChange(all))
    return () => {
      notify = () => {}
    }
  },
  async putTask(_uid, id, sealed) {
    const data = read()
    data.tasks[id] = sealed
    write(data)
    queueMicrotask(() => notify([{ id, sealed }]))
  },
  async deleteTask(_uid, id) {
    const data = read()
    delete data.tasks[id]
    write(data)
    queueMicrotask(() => notify([{ id, sealed: null }]))
  },
}

import { describe, expect, it, vi } from 'vitest'
import type { TaskChange } from '../backend/types.ts'
import { decryptRecord, encryptRecord, generateDataKey, importDataKey, type Sealed } from '../crypto/vault.ts'
import { TaskStore } from './store.ts'
import { formatDate, groupTasks, parseTask, toDateString, type Task, type TaskWithId } from './task.ts'

const task = (over: Partial<Task> = {}): Task => ({
  date: '2027-01-01',
  title: 'a',
  done: false,
  createdAt: 1,
  subtasks: [],
  ...over,
})

describe('日付', () => {
  it('端末の時刻で日付にする', () => {
    expect(toDateString(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01')
  })
  it('今年は年を省く', () => {
    expect(formatDate('2027-01-01', '2027-06-01')).toBe('1月1日(金)')
    expect(formatDate('2026-12-31', '2027-01-01')).toBe('2026年12月31日(木)')
  })
  it('残り・今日・これから・過去に分ける', () => {
    const t = (id: string, date: string, done = false): TaskWithId => ({ ...task({ date, done }), id })
    const g = groupTasks(
      [
        t('late', '2026-12-30'),
        t('old', '2026-12-29', true),
        t('old2', '2026-12-30', true),
        t('now', '2027-01-01', true),
        t('b', '2027-01-03'),
        t('a', '2027-01-02'),
      ],
      '2027-01-01',
    )
    expect(g.overdue.map((d) => d.date)).toEqual(['2026-12-30'])
    expect(g.today.map((x) => x.id)).toEqual(['now'])
    expect(g.upcoming.map((d) => d.date)).toEqual(['2027-01-02', '2027-01-03'])
    expect(g.finished.map((d) => d.date)).toEqual(['2026-12-30', '2026-12-29'])
  })
  it('壊れた形式を受け付けない', () => {
    expect(() => parseTask({ ...task(), date: 'x' })).toThrow()
    expect(() => parseTask(null)).toThrow()
  })
})

async function setup() {
  const key = await importDataKey(generateDataKey())
  let notify: (c: TaskChange[]) => void = () => {}
  const saved = new Map<string, Sealed>()
  const put = vi.fn(async (id: string, sealed: Sealed) => {
    saved.set(id, sealed)
    queueMicrotask(() => notify([{ id, sealed }]))
  })
  const store = new TaskStore(key, {
    watch: (onChange) => {
      notify = onChange
      return () => {}
    },
    put,
    remove: async (id) => {
      saved.delete(id)
      queueMicrotask(() => notify([{ id, sealed: null }]))
    },
  })
  store.start()
  const settled = () => vi.waitFor(() => expect(store.getState().unsent).toBe(0))
  return { key, store, saved, put, settled, notify: (c: TaskChange[]) => notify(c) }
}

describe('TaskStore', () => {
  it('同期先には暗号文だけを渡す', async () => {
    const { key, store, saved, settled } = await setup()
    const id = store.add(task({ title: '秘密の予定' }))
    expect(store.getState().tasks[0].title).toBe('秘密の予定')
    await settled()
    expect(JSON.stringify([...saved])).not.toContain('秘密')
    expect(JSON.stringify([...saved])).not.toContain('2027-01-01')
    expect(await decryptRecord(key, id, saved.get(id)!)).toMatchObject({ title: '秘密の予定' })
  })

  it('続けて変更しても前の変更が消えない', async () => {
    const { key, store, saved, settled } = await setup()
    const id = store.add(task())
    store.update(id, (t) => ({ ...t, done: true }))
    store.update(id, (t) => ({ ...t, title: 'b' }))
    await settled()
    const expected = { title: 'b', done: true }
    expect(store.getState().tasks[0]).toMatchObject(expected)
    expect(await decryptRecord(key, id, saved.get(id)!)).toMatchObject(expected)
  })

  it('他の端末の変更と削除を反映する', async () => {
    const { key, store, notify } = await setup()
    notify([{ id: 'x', sealed: await encryptRecord(key, 'x', task({ title: 'phone' })) }])
    await vi.waitFor(() => expect(store.getState().tasks[0]?.title).toBe('phone'))
    notify([{ id: 'x', sealed: null }])
    await vi.waitFor(() => expect(store.getState().tasks).toEqual([]))
  })

  it('開けない記録は件数だけ知らせ、ほかの記録は表示する', async () => {
    const { key, store, notify } = await setup()
    const good = await encryptRecord(key, 'x', task())
    notify([
      { id: 'x', sealed: good },
      { id: 'swapped', sealed: good },
    ])
    await vi.waitFor(() => expect(store.getState().ready).toBe(true))
    expect(store.getState()).toMatchObject({ unreadable: 1, tasks: [{ id: 'x' }] })
  })

  it('送信に失敗したら知らせる', async () => {
    const { store, put, settled } = await setup()
    put.mockRejectedValueOnce(new Error('denied'))
    store.add(task())
    await settled()
    expect(store.getState().error).toContain('denied')
  })
})

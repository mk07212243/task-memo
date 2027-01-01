export type Subtask = { id: string; title: string; done: boolean }
export type Task = {
  /** YYYY-MM-DD(端末の時刻) */
  date: string
  title: string
  done: boolean
  createdAt: number
  subtasks: Subtask[]
}
export type TaskWithId = Task & { id: string }

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

export function parseTask(value: unknown): Task {
  const t = value as Task
  const ok =
    typeof t === 'object' &&
    t !== null &&
    isDate(t.date) &&
    typeof t.title === 'string' &&
    typeof t.done === 'boolean' &&
    typeof t.createdAt === 'number' &&
    Array.isArray(t.subtasks) &&
    t.subtasks.every(
      (s) =>
        typeof s?.id === 'string' && typeof s.title === 'string' && typeof s.done === 'boolean',
    )
  if (!ok) throw new Error('タスクの形式が不正です')
  return t
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

export const toDateString = (d: Date) =>
  `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function formatDate(date: string, today: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = '日月火水木金土'[new Date(y, m - 1, d).getDay()]
  const year = date.slice(0, 4) === today.slice(0, 4) ? '' : `${y}年`
  return `${year}${m}月${d}日(${weekday})`
}

export type DayGroup = { date: string; tasks: TaskWithId[] }

function byDay(tasks: TaskWithId[], descending = false): DayGroup[] {
  const days = [...Map.groupBy(tasks, (t) => t.date)].map(([date, list]) => ({
    date,
    tasks: list.toSorted((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
  }))
  days.sort((a, b) => a.date.localeCompare(b.date))
  return descending ? days.reverse() : days
}

/** 残り(過去の未完了)・今日・これから・過去の完了分に分ける。 */
export function groupTasks(tasks: TaskWithId[], today: string) {
  const past = tasks.filter((t) => t.date < today)
  return {
    overdue: byDay(past.filter((t) => !t.done)),
    today: byDay(tasks.filter((t) => t.date === today))[0]?.tasks ?? [],
    upcoming: byDay(tasks.filter((t) => t.date > today)),
    finished: byDay(
      past.filter((t) => t.done),
      true,
    ),
  }
}

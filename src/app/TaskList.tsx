import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import type { TaskStore } from '../tasks/store.ts'
import { formatDate, groupTasks, toDateString, type DayGroup, type TaskWithId } from '../tasks/task.ts'

function useToday() {
  const [today, setToday] = useState(() => toDateString(new Date()))
  useEffect(() => {
    const check = () => setToday(toDateString(new Date()))
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return today
}

/** その場で直せる文字。Enter か欄の外を押すと確定、Esc で取り消し。空にはできない。 */
function EditableText(props: { value: string; label: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <textarea
      className="text"
      rows={1}
      aria-label={props.label}
      value={draft ?? props.value}
      onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))}
      onBlur={() => {
        const next = draft?.trim()
        if (next && next !== props.value) props.onSave(next)
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return // 日本語の変換中
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          setDraft(null)
        }
      }}
    />
  )
}

function AddForm(props: {
  label: string
  autoFocus?: boolean
  onAdd: (title: string) => void
  onClose?: () => void
}) {
  const [title, setTitle] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    props.onAdd(title.trim())
    setTitle('')
  }
  return (
    <form className="row" onSubmit={submit}>
      <input
        className="grow"
        aria-label={props.label}
        placeholder={props.label}
        value={title}
        autoFocus={props.autoFocus}
        autoComplete="off"
        onChange={(e) => setTitle(e.target.value)}
      />
      <button className="primary" disabled={!title.trim()}>
        追加
      </button>
      {props.onClose && (
        <button type="button" onClick={props.onClose}>
          閉じる
        </button>
      )}
    </form>
  )
}

function TaskItem({ task, store, today }: { task: TaskWithId; store: TaskStore; today: string }) {
  const [open, setOpen] = useState(false)
  const patchSubtask = (id: string, patch: { title?: string; done?: boolean }) =>
    store.update(task.id, (t) => ({
      ...t,
      subtasks: t.subtasks.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }))

  return (
    <li className="task">
      <div className={`line ${task.done ? 'done' : ''}`}>
        <input
          type="checkbox"
          aria-label={`${task.title} を完了にする`}
          checked={task.done}
          onChange={(e) => {
            const done = e.target.checked
            store.update(task.id, (t) => ({ ...t, done }))
          }}
        />
        <EditableText
          value={task.title}
          label="タスク名"
          onSave={(title) => store.update(task.id, (t) => ({ ...t, title }))}
        />
        <button
          className="icon"
          aria-expanded={open}
          aria-label={`${task.title} の操作`}
          onClick={() => setOpen(!open)}
        >
          ⋯
        </button>
      </div>
      {(task.subtasks.length > 0 || open) && (
        <ul className="subtasks">
          {task.subtasks.map((s) => (
            <li key={s.id} className={`line ${s.done ? 'done' : ''}`}>
              <input
                type="checkbox"
                aria-label={`${s.title} を完了にする`}
                checked={s.done}
                onChange={(e) => patchSubtask(s.id, { done: e.target.checked })}
              />
              <EditableText
                value={s.title}
                label="サブタスク名"
                onSave={(title) => patchSubtask(s.id, { title })}
              />
              {open && (
                <button
                  className="icon"
                  aria-label={`${s.title} を削除`}
                  onClick={() =>
                    store.update(task.id, (t) => ({
                      ...t,
                      subtasks: t.subtasks.filter((x) => x.id !== s.id),
                    }))
                  }
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="panel stack">
          <AddForm
            label="サブタスクを追加"
            autoFocus
            onAdd={(title) =>
              store.update(task.id, (t) => ({
                ...t,
                subtasks: [...t.subtasks, { id: crypto.randomUUID(), title, done: false }],
              }))
            }
            onClose={() => setOpen(false)}
          />
          <div className="row">
            <input
              type="date"
              aria-label="日付を変える"
              value={task.date}
              onChange={(e) => {
                const date = e.target.value
                if (date) store.update(task.id, (t) => ({ ...t, date }))
              }}
            />
            {task.date !== today && (
              <button onClick={() => store.update(task.id, (t) => ({ ...t, date: today }))}>
                今日にする
              </button>
            )}
            <button
              className="danger"
              onClick={() => {
                if (confirm(`「${task.title}」を削除しますか?元に戻せません。`)) {
                  store.remove(task.id)
                }
              }}
            >
              削除
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

export function TaskList({ store }: { store: TaskStore }) {
  const { ready, tasks, unsent, unreadable, error } = useSyncExternalStore(
    store.subscribe,
    store.getState,
  )
  const today = useToday()
  const [picked, setPicked] = useState<string | null>(null)
  const date = picked ?? today
  const groups = groupTasks(tasks, today)

  const items = (list: TaskWithId[]) => (
    <ul className="tasks">
      {list.map((t) => (
        <TaskItem key={t.id} task={t} store={store} today={today} />
      ))}
    </ul>
  )
  const days = (list: DayGroup[]) =>
    list.map((g) => (
      <section key={g.date}>
        <h3>{formatDate(g.date, today)}</h3>
        {items(g.tasks)}
      </section>
    ))

  return (
    <>
      <div className="add stack">
        <AddForm
          label="タスクを追加"
          onAdd={(title) =>
            store.add({ date, title, done: false, createdAt: Date.now(), subtasks: [] })
          }
        />
        <div className="row">
          <input
            type="date"
            aria-label="追加する日付"
            value={date}
            onChange={(e) => setPicked(e.target.value || null)}
          />
          {date !== today && <button onClick={() => setPicked(null)}>今日に戻す</button>}
          <span className="note" role="status">
            {!ready ? '読み込み中…' : unsent > 0 ? `未送信 ${unsent} 件` : '同期済み'}
          </span>
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {unreadable > 0 && (
        <p role="alert" className="error">
          開けない記録が {unreadable} 件あります(削除はしていません)
        </p>
      )}
      {groups.overdue.length > 0 && (
        <section className="overdue">
          <h2>残っているタスク</h2>
          {days(groups.overdue)}
        </section>
      )}
      <section>
        <h2>今日 {formatDate(today, today)}</h2>
        {groups.today.length > 0
          ? items(groups.today)
          : ready && <p className="note">今日のタスクはありません</p>}
      </section>
      {groups.upcoming.length > 0 && (
        <section>
          <h2>これから</h2>
          {days(groups.upcoming)}
        </section>
      )}
      {groups.finished.length > 0 && (
        <details>
          <summary>過去の完了したタスク</summary>
          {days(groups.finished)}
        </details>
      )}
    </>
  )
}

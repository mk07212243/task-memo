import { useCallback, useEffect, useState } from 'react'
import { AccessDeniedError, type Backend, type User, type Vault } from '../backend/types.ts'
import { TaskStore } from '../tasks/store.ts'
import { ErrorText, messageOf, useAction } from './common.tsx'
import { Settings } from './Settings.tsx'
import { RulesSetup, Setup } from './Setup.tsx'
import { TaskList } from './TaskList.tsx'
import { Unlock } from './Unlock.tsx'
import { openVault } from './vaultActions.ts'

type VaultState =
  | { step: 'loading' }
  | { step: 'denied' }
  | { step: 'failed'; message: string }
  | { step: 'none' }
  | { step: 'found'; vault: Vault }

function SignedIn({ user, backend }: { user: User; backend: Backend }) {
  const [state, setState] = useState<VaultState>({ step: 'loading' })
  const [store, setStore] = useState<TaskStore | null>(null)
  const [settings, setSettings] = useState(false)
  const { uid } = user

  const load = useCallback(async () => {
    setState({ step: 'loading' })
    try {
      const vault = await backend.loadVault(uid)
      setState(vault ? { step: 'found', vault } : { step: 'none' })
    } catch (e) {
      setState(
        e instanceof AccessDeniedError
          ? { step: 'denied' }
          : { step: 'failed', message: messageOf(e) },
      )
    }
  }, [backend, uid])

  useEffect(() => void load(), [load])
  useEffect(() => store?.start(), [store])

  const openStore = (key: CryptoKey) =>
    setStore(
      new TaskStore(key, {
        watch: (onChange, onError) => backend.watchTasks(uid, onChange, onError),
        put: (id, sealed) => backend.putTask(uid, id, sealed),
        remove: (id) => backend.deleteTask(uid, id),
      }),
    )

  const signOut = () => void backend.signOut()
  const signOutButton = (
    <p className="note">
      {user.email} <button onClick={signOut}>ログアウト</button>
    </p>
  )

  if (store && state.step === 'found') {
    return (
      <>
        <header className="row">
          <h1 className="grow">タスクメモ</h1>
          <button onClick={() => setSettings(!settings)}>設定</button>
          <button
            onClick={() => {
              setSettings(false)
              setStore(null)
            }}
          >
            ロック
          </button>
        </header>
        {settings ? (
          <Settings
            uid={uid}
            email={user.email}
            vault={state.vault}
            backend={backend}
            onVault={(vault) => setState({ step: 'found', vault })}
            onClose={() => setSettings(false)}
            onSignOut={signOut}
          />
        ) : (
          <TaskList store={store} />
        )}
      </>
    )
  }

  return (
    <>
      <h1>タスクメモ</h1>
      {state.step === 'loading' && <p role="status">読み込み中…</p>}
      {state.step === 'denied' && <RulesSetup uid={uid} onRetry={() => void load()} />}
      {state.step === 'failed' && (
        <>
          <ErrorText text={`読み込めませんでした: ${state.message}`} />
          <button onClick={() => void load()}>もう一度</button>
        </>
      )}
      {state.step === 'none' && (
        <Setup
          uid={uid}
          backend={backend}
          onDone={(vault, key) => {
            setState({ step: 'found', vault })
            openStore(key)
          }}
        />
      )}
      {state.step === 'found' && (
        <Unlock
          vault={state.vault}
          label="パスキーで開く"
          onRaw={async (raw) => {
            const key = await openVault(state.vault, raw)
            raw.fill(0)
            openStore(key)
          }}
        />
      )}
      {signOutButton}
    </>
  )
}

export function App({ backend }: { backend: Backend }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const { busy, error, run } = useAction()
  useEffect(() => backend.onUser(setUser), [backend])

  if (user) return <SignedIn key={user.uid} user={user} backend={backend} />
  return (
    <>
      <h1>タスクメモ</h1>
      {user === undefined ? (
        <p role="status">読み込み中…</p>
      ) : (
        <div className="stack">
          <p>自分用のタスクメモです。中身は端末の中で暗号化してから同期します。</p>
          <ErrorText text={error} />
          <button className="primary" disabled={busy} onClick={run(() => backend.signIn())}>
            Google でログイン
          </button>
        </div>
      )}
    </>
  )
}

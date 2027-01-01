import { useEffect, useRef, useState } from 'react'
import type { Backend, Vault } from '../backend/types.ts'
import type { Bytes } from '../crypto/bytes.ts'
import { generateRecoveryCode } from '../crypto/code.ts'
import type { WrappedKey } from '../crypto/vault.ts'
import { ErrorText, useAction } from './common.tsx'
import { RecoveryCode } from './RecoveryCode.tsx'
import { Unlock } from './Unlock.tsx'
import {
  openVault,
  registerPasskey,
  wrapWithPasskey,
  wrapWithRecoveryCode,
  type NewPasskey,
} from './vaultActions.ts'

type Mode = 'menu' | 'passkey' | 'recovery'

export function Settings(props: {
  uid: string
  email: string | null
  vault: Vault
  backend: Backend
  onVault: (vault: Vault) => void
  onClose: () => void
  onSignOut: () => void
}) {
  const [mode, setMode] = useState<Mode>('menu')
  const [notice, setNotice] = useState('')
  const [verified, setVerified] = useState(false)
  const [made, setMade] = useState<NewPasskey | null>(null)
  const [code, setCode] = useState('')
  const raw = useRef<Bytes | null>(null)
  const { busy, error, run } = useAction()

  const forget = () => {
    raw.current?.fill(0)
    raw.current = null
  }
  useEffect(() => forget, [])

  function go(next: Mode, message = '') {
    forget()
    setVerified(false)
    setMade(null)
    setCode(next === 'recovery' ? generateRecoveryCode() : '')
    setNotice(message)
    setMode(next)
  }

  async function saveKey(key: WrappedKey, message: string) {
    await props.backend.putKey(props.uid, key)
    props.onVault({
      ...props.vault,
      keys: [...props.vault.keys.filter((k) => k.id !== key.id), key],
    })
    go('menu', message)
  }

  const passkeys = props.vault.keys.filter((k) => k.kind === 'passkey').length

  return (
    <section className="stack">
      <h2>設定</h2>
      {notice && <p role="status">{notice}</p>}
      {mode === 'menu' ? (
        <>
          <p>登録済みのパスキー: {passkeys} 個</p>
          <button onClick={() => go('passkey')}>予備のパスキーを追加</button>
          <button onClick={() => go('recovery')}>復旧コードを作り直す</button>
          <p className="note">ログイン中: {props.email}</p>
          <button onClick={props.onSignOut}>ログアウト</button>
          <button className="primary" onClick={props.onClose}>
            タスクに戻る
          </button>
        </>
      ) : (
        <>
          <h3>{mode === 'passkey' ? '予備のパスキーを追加' : '復旧コードを作り直す'}</h3>
          {!verified ? (
            <Unlock
              vault={props.vault}
              label="今のパスキーで本人確認"
              onRaw={async (r) => {
                await openVault(props.vault, r)
                raw.current = r
                setVerified(true)
              }}
            />
          ) : mode === 'recovery' ? (
            <>
              <p>保存すると、前の復旧コードは使えなくなります。</p>
              <RecoveryCode
                code={code}
                onSaved={async () =>
                  saveKey(
                    await wrapWithRecoveryCode(code, raw.current!),
                    '新しい復旧コードに変えました',
                  )
                }
              />
            </>
          ) : (
            <>
              <p>
                {made
                  ? '今作ったパスキーで、もう一度承認してください。'
                  : '今のパスキーとは別の保存先(Mac なら iCloud キーチェーン)を選んでください。'}
              </p>
              <ErrorText text={error} />
              <button
                className="primary"
                disabled={busy}
                onClick={run(async () =>
                  made
                    ? saveKey(
                        await wrapWithPasskey(made, raw.current!),
                        '予備のパスキーを追加しました',
                      )
                    : setMade(await registerPasskey()),
                )}
              >
                {made ? 'パスキーを確認する' : 'パスキーを作る'}
              </button>
            </>
          )}
          <button onClick={() => go('menu')}>やめる</button>
        </>
      )}
    </section>
  )
}

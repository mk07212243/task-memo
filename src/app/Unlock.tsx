import { useState } from 'react'
import type { Vault } from '../backend/types.ts'
import type { Bytes } from '../crypto/bytes.ts'
import { ErrorText, useAction } from './common.tsx'
import { rawFromPasskey, rawFromRecoveryCode } from './vaultActions.ts'

/** パスキーか復旧コードでデータ鍵を取り出す。受け取った側が使い終わったら消すこと。 */
export function Unlock(props: {
  vault: Vault
  label: string
  onRaw: (raw: Bytes) => Promise<void>
}) {
  const [code, setCode] = useState('')
  const { busy, error, run } = useAction()
  return (
    <div className="stack">
      <button
        className="primary"
        disabled={busy}
        onClick={run(async () => props.onRaw(await rawFromPasskey(props.vault)))}
      >
        {props.label}
      </button>
      <ErrorText text={error} />
      <details>
        <summary>パスキーを使えないとき</summary>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => props.onRaw(await rawFromRecoveryCode(props.vault, code)))()
          }}
        >
          <label>
            復旧コード
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </label>
          <button disabled={busy || !code}>復旧コードで開く</button>
        </form>
      </details>
    </div>
  )
}

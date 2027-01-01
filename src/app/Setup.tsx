import { useRef, useState } from 'react'
import rulesTemplate from '../../firestore.rules?raw'
import type { Backend, Vault } from '../backend/types.ts'
import { generateRecoveryCode } from '../crypto/code.ts'
import { generateDataKey, type WrappedKey } from '../crypto/vault.ts'
import { CopyButton, ErrorText, useAction } from './common.tsx'
import { RecoveryCode } from './RecoveryCode.tsx'
import {
  makeCheck,
  openVault,
  registerPasskey,
  wrapWithPasskey,
  wrapWithRecoveryCode,
  type NewPasskey,
} from './vaultActions.ts'

export function RulesSetup({ uid, onRetry }: { uid: string; onRetry: () => void }) {
  const rules = rulesTemplate.replace("uid == 'OWNER_UID'", `uid == '${uid}'`)
  return (
    <section className="stack">
      <h2>データベースに鍵をかける</h2>
      <p>
        このアカウントにはまだ読み書きの許可がありません。Firebase コンソールの Firestore Database →
        「ルール」を開き、中身をすべて次の内容に置き換えて「公開」を押してください。
      </p>
      <pre data-testid="rules">{rules}</pre>
      <div className="row">
        <CopyButton text={rules} label="ルールをコピー" />
        <button className="primary" onClick={onRetry}>
          公開したので再確認
        </button>
      </div>
      <p className="note">
        設定済みなのにこの画面が出るときは、別の Google
        アカウントでログインしています。ルールは変えずに、ログアウトして入り直してください。
      </p>
    </section>
  )
}

/** 初回だけ。すべて済んでから一度に保存するので、途中でやめても何も残らない。 */
export function Setup(props: {
  uid: string
  backend: Backend
  onDone: (vault: Vault, key: CryptoKey) => void
}) {
  const raw = useRef(generateDataKey())
  const [made, setMade] = useState<NewPasskey | null>(null)
  const [wrapped, setWrapped] = useState<WrappedKey | null>(null)
  const [code] = useState(generateRecoveryCode)
  const { busy, error, run } = useAction()

  async function save() {
    const vault: Vault = {
      check: await makeCheck(raw.current),
      keys: [wrapped!, await wrapWithRecoveryCode(code, raw.current)],
    }
    const key = await openVault(vault, raw.current)
    await props.backend.createVault(props.uid, vault)
    raw.current.fill(0)
    props.onDone(vault, key)
  }

  if (wrapped) {
    return (
      <section>
        <h2>3 / 3 復旧コードを控える</h2>
        <RecoveryCode code={code} onSaved={save} />
      </section>
    )
  }
  return (
    <section className="stack">
      {made ? (
        <>
          <h2>2 / 3 パスキーを確かめる</h2>
          <p>今作ったパスキーで、もう一度承認してください。</p>
          <ErrorText text={error} />
          <button
            className="primary"
            disabled={busy}
            onClick={run(async () => setWrapped(await wrapWithPasskey(made, raw.current)))}
          >
            パスキーを確認する
          </button>
          <button disabled={busy} onClick={() => setMade(null)}>
            作り直す
          </button>
        </>
      ) : (
        <>
          <h2>1 / 3 パスキーを作る</h2>
          <p>
            タスクを暗号化する鍵になります。保存先は「Google
            パスワードマネージャー」を選ぶと、Mac と Android の両方で使えます。
          </p>
          <ErrorText text={error} />
          <button
            className="primary"
            disabled={busy}
            onClick={run(async () => setMade(await registerPasskey()))}
          >
            パスキーを作る
          </button>
        </>
      )}
    </section>
  )
}

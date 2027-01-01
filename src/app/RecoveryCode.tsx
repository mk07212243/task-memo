import { useState } from 'react'
import { CopyButton, ErrorText, useAction } from './common.tsx'

/** 復旧コードを見せ、控えたことを末尾 4 文字で確かめてから保存する。 */
export function RecoveryCode({ code, onSaved }: { code: string; onSaved: () => Promise<void> }) {
  const [tail, setTail] = useState('')
  const { busy, error, run } = useAction()
  const matches = tail.normalize('NFKC').trim().toUpperCase() === code.slice(-4)
  return (
    <div className="stack">
      <p>
        パスキーが使えなくなったときに、タスクを開く<strong>最後の手段</strong>
        です。この画面を閉じると二度と表示できません。紙に書くか、パスワード管理アプリに保存してください。
      </p>
      <code className="code" data-testid="recovery-code">
        {code}
      </code>
      <CopyButton text={code} label="コピー" />
      <label>
        控えたコードの最後の 4 文字
        <input
          value={tail}
          onChange={(e) => setTail(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          size={6}
        />
      </label>
      <ErrorText text={error} />
      <button className="primary" disabled={!matches || busy} onClick={run(onSaved)}>
        保存して完了
      </button>
    </div>
  )
}

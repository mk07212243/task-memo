import { useState } from 'react'

export function messageOf(e: unknown): string {
  if (!(e instanceof Error)) return String(e)
  if (e.name === 'NotAllowedError') return 'キャンセルされたか、使えるパスキーがありませんでした'
  const code = (e as { code?: string }).code
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'ログインがキャンセルされました'
  }
  if (code === 'auth/popup-blocked') {
    return 'ログイン画面がブロックされました。ポップアップを許可してください'
  }
  return e.message
}

/** ボタンの処理中と失敗を扱う。 */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = (action: () => Promise<void>) => async () => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export const ErrorText = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="error">
      {text}
    </p>
  ) : null

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }}
    >
      {copied ? 'コピーしました' : label}
    </button>
  )
}

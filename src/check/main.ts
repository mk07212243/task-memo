import './style.css'
import { randomBytes, utf8, type Bytes } from '../crypto/bytes.ts'
import { createPasskey, evaluatePrf, type PasskeyInfo } from '../crypto/passkey.ts'
import { judge, type Entry } from './history.ts'

// 本番とは別の入力値を使うので、ここで出る値で本番のデータは開けない
const CHECK_INPUT = utf8('task-memo/prf-check/v1')
const STORAGE_KEY = 'task-memo/prf-check'

const PROVIDERS: Record<string, string> = {
  'fbfc3007154e4ecc8c0b6e020557d7bd': 'iCloudキーチェーン',
  'ea9b8d664d011d213ce4b6b48cb575d4': 'Googleパスワードマネージャー',
  'adce000235bcc60a648b0b25f1f05503': 'Chromeのプロファイル(同期なし)',
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const message = $('message')

function load(): Entry[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
  } catch {
    return []
  }
}

async function fingerprintOf(prf: Bytes | null): Promise<string | null> {
  if (!prf) return null
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', prf))
  const hex = Array.from(hash.subarray(0, 6), (b) => b.toString(16).padStart(2, '0')).join('')
  return hex.toUpperCase().match(/.{4}/g)!.join('-')
}

const format = (e: Entry) =>
  `${e.at} ${e.action === 'create' ? '作成' : '確認'} / 照合値 ${e.fingerprint ?? 'なし'} / パスキー ${e.credentialId.slice(0, 8)} / ${e.detail}`

function render() {
  const entries = load()
  const verdict = judge(entries)
  $('verdict').textContent = verdict ? `${verdict.ok ? '○' : '×'} ${verdict.text}` : ''
  $('log').replaceChildren(
    ...entries.map((e) => {
      const li = document.createElement('li')
      li.textContent = format(e)
      return li
    }),
  )
}

async function record(action: Entry['action'], info: PasskeyInfo, extra: string[]) {
  const detail = [
    ...extra,
    info.synced ? '同期済み' : info.syncable ? '同期対象(未同期)' : '同期なし',
    info.attachment === 'cross-platform' ? '別の端末を使用' : 'この端末',
  ].join('、')
  const entry: Entry = {
    at: new Date().toLocaleString('ja-JP'),
    action,
    credentialId: info.credentialId,
    fingerprint: await fingerprintOf(info.prf),
    detail,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...load(), entry]))
  render()
}

function onClick(id: string, run: () => Promise<void>) {
  const button = $<HTMLButtonElement>(id)
  button.addEventListener('click', async () => {
    message.textContent = ''
    button.disabled = true
    try {
      await run()
    } catch (e) {
      const error = e as Error
      message.textContent =
        error.name === 'NotAllowedError'
          ? 'キャンセルされたか、使えるパスキーがありませんでした'
          : `失敗しました: ${error.name} ${error.message}`
    } finally {
      button.disabled = false
    }
  })
}

onClick('create', async () => {
  const device = $<HTMLInputElement>('device').value.trim() || '名前なし'
  const made = await createPasskey(
    { id: randomBytes(16), name: `動作確認用 ${device}` },
    CHECK_INPUT,
  )
  await record('create', made, [
    `保存先 ${PROVIDERS[made.aaguid] ?? `不明(${made.aaguid})`}`,
    made.prfEnabled ? 'PRF対応' : 'PRF非対応の可能性',
  ])
  message.textContent = '作りました。次に「パスキーで確認する」を押してください'
})

onClick('get', async () => {
  await record('get', await evaluatePrf(CHECK_INPUT), [])
})

onClick('copy', async () => {
  await navigator.clipboard.writeText([navigator.userAgent, ...load().map(format)].join('\n'))
  message.textContent = 'コピーしました'
})

onClick('clear', async () => {
  localStorage.removeItem(STORAGE_KEY)
  render()
})

if (!window.isSecureContext || !window.PublicKeyCredential) {
  $('support').textContent = 'このブラウザか接続方法ではパスキーを使えません(https か localhost が必要です)'
  $<HTMLButtonElement>('create').disabled = true
  $<HTMLButtonElement>('get').disabled = true
}
render()

export type Entry = {
  at: string
  action: 'create' | 'get'
  credentialId: string
  /** PRF の値の要約。値が返らなかったら null */
  fingerprint: string | null
  detail: string
}

export type Verdict = { ok: boolean; text: string }

/** 同じパスキーの照合値が全部そろっているかを判定する。 */
export function judge(entries: Entry[]): Verdict | null {
  const gets = entries.filter((e) => e.action === 'get')
  if (gets.length === 0) return null
  if (gets.some((e) => !e.fingerprint)) {
    return { ok: false, text: '値が返らなかった回があります' }
  }
  const byCredential = Map.groupBy(
    entries.filter((e) => e.fingerprint),
    (e) => e.credentialId,
  )
  for (const list of byCredential.values()) {
    if (new Set(list.map((e) => e.fingerprint)).size > 1) {
      return { ok: false, text: '不一致: 同じパスキーから違う値が出ました' }
    }
  }
  const most = Math.max(...[...byCredential.values()].map((l) => l.length))
  return most < 2
    ? { ok: true, text: 'まだ 1 回だけです。もう一度確認してください' }
    : { ok: true, text: `一致: 同じパスキーで ${most} 回とも同じ値でした` }
}

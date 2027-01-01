import type { Vault } from '../backend/types.ts'
import { fromBase64Url, randomBytes, toBase64Url, utf8, type Bytes } from '../crypto/bytes.ts'
import { codeToSecret } from '../crypto/code.ts'
import { createPasskey, evaluatePrf } from '../crypto/passkey.ts'
import {
  decryptRecord,
  encryptRecord,
  importDataKey,
  unwrapDataKey,
  wrapDataKey,
  type WrappedKey,
} from '../crypto/vault.ts'

// 変えると既存のパスキーで開けなくなる
const PRF_INPUT = utf8('task-memo/vault/v1')
const CHECK_ID = 'vault-check'
const RECOVERY_ID = 'recovery'

export type NewPasskey = { credentialId: string; prf: Bytes | null }

export const makeCheck = async (raw: Bytes) =>
  encryptRecord(await importDataKey(raw), CHECK_ID, { ok: true })

/** データ鍵が正しいことを確かめてから、普段使う鍵にする。 */
export async function openVault(vault: Vault, raw: Bytes): Promise<CryptoKey> {
  const key = await importDataKey(raw)
  await decryptRecord(key, CHECK_ID, vault.check)
  return key
}

export async function rawFromPasskey(vault: Vault): Promise<Bytes> {
  const keys = vault.keys.filter((k) => k.kind === 'passkey')
  const { credentialId, prf } = await evaluatePrf(
    PRF_INPUT,
    keys.map((k) => fromBase64Url(k.id)),
  )
  if (!prf) throw new Error('このパスキーからは鍵を作れませんでした。復旧コードで開いてください')
  const wrapped = keys.find((k) => k.id === credentialId)
  if (!wrapped) throw new Error('このパスキーは登録されていません')
  try {
    return await unwrapDataKey(wrapped, prf)
  } catch (e) {
    throw new Error('パスキーの値が登録時と違います。復旧コードで開いてください', { cause: e })
  }
}

export async function rawFromRecoveryCode(vault: Vault, input: string): Promise<Bytes> {
  const secret = codeToSecret(input)
  const wrapped = vault.keys.find((k) => k.kind === 'recovery')
  if (!wrapped) throw new Error('復旧コードが登録されていません')
  try {
    return await unwrapDataKey(wrapped, secret)
  } catch (e) {
    throw new Error('復旧コードが違います', { cause: e })
  }
}

export async function registerPasskey(): Promise<NewPasskey> {
  // 同じ user.id で作ると前のパスキーが置き換わるので、毎回変える
  const made = await createPasskey({ id: randomBytes(16), name: 'タスクメモ' }, PRF_INPUT)
  if (!made.prfEnabled && !made.prf) {
    throw new Error('この保存先は鍵づくり(PRF)に対応していません。別の保存先を選んでください')
  }
  return made
}

/** 作った直後の値をうのみにせず、認証し直して得た値で包む。 */
export async function wrapWithPasskey(made: NewPasskey, raw: Bytes): Promise<WrappedKey> {
  const { prf } = await evaluatePrf(PRF_INPUT, [fromBase64Url(made.credentialId)])
  if (!prf) throw new Error('パスキーから鍵の値を取り出せませんでした')
  if (made.prf && toBase64Url(made.prf) !== toBase64Url(prf)) {
    throw new Error('作成時と違う値が出たため、このパスキーは使えません')
  }
  return wrapDataKey(raw, prf, 'passkey', made.credentialId)
}

export const wrapWithRecoveryCode = (code: string, raw: Bytes) =>
  wrapDataKey(raw, codeToSecret(code), 'recovery', RECOVERY_ID)

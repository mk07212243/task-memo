// 暗号の中核。ブラウザ標準の Web Crypto だけを使う。
//
// データ鍵: ランダムな 256 bit。タスクはすべてこの鍵で暗号化する。
// 包み    : データ鍵を、パスキーの PRF 値・復旧コード・端末追加コードのどれかから
//           導いた鍵で暗号化したもの。同期先に置くのは包みと暗号文だけ。
import { fromBase64Url, randomBytes, toBase64Url, utf8, type Bytes } from './bytes.ts'

export type Sealed = { v: 1; iv: string; ct: string }
export type WrapKind = 'passkey' | 'recovery' | 'pairing'
export type WrappedKey = Sealed & { kind: WrapKind; id: string; salt: string }

const DATA_KEY_BYTES = 32
const MIN_SECRET_BYTES = 12

async function seal(key: CryptoKey, plain: Bytes, context: string): Promise<Sealed> {
  const iv = randomBytes(12)
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8(context) },
    key,
    plain,
  )
  return { v: 1, iv: toBase64Url(iv), ct: toBase64Url(new Uint8Array(ct)) }
}

async function open(key: CryptoKey, sealed: Sealed, context: string): Promise<Bytes> {
  if (sealed.v !== 1) throw new Error('対応していない暗号形式です')
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64Url(sealed.iv), additionalData: utf8(context) },
    key,
    fromBase64Url(sealed.ct),
  )
  return new Uint8Array(plain)
}

async function wrappingKey(secret: Bytes, salt: Bytes, kind: WrapKind): Promise<CryptoKey> {
  if (secret.length < MIN_SECRET_BYTES) throw new Error('鍵のもとになる値が短すぎます')
  const ikm = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: utf8(`task-memo/v1/wrap/${kind}`) },
    ikm,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** 生のデータ鍵。包む間だけ持ち、使い終わったら fill(0) で消すこと。 */
export const generateDataKey = (): Bytes => randomBytes(DATA_KEY_BYTES)

/** 普段の読み書きに使う、取り出し不可の鍵にする。 */
export function importDataKey(raw: Bytes): Promise<CryptoKey> {
  if (raw.length !== DATA_KEY_BYTES) throw new Error('データ鍵の長さが不正です')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

const wrapContext = (kind: WrapKind, id: string) => JSON.stringify(['wrap', kind, id])

export async function wrapDataKey(
  raw: Bytes,
  secret: Bytes,
  kind: WrapKind,
  id: string,
): Promise<WrappedKey> {
  const salt = randomBytes(32)
  const key = await wrappingKey(secret, salt, kind)
  return { ...(await seal(key, raw, wrapContext(kind, id))), kind, id, salt: toBase64Url(salt) }
}

export async function unwrapDataKey(wrapped: WrappedKey, secret: Bytes): Promise<Bytes> {
  const key = await wrappingKey(secret, fromBase64Url(wrapped.salt), wrapped.kind)
  return open(key, wrapped, wrapContext(wrapped.kind, wrapped.id))
}

const recordContext = (recordId: string) => JSON.stringify(['record', recordId])

/** recordId も認証対象にして、同期先で暗号文が別の場所へ差し替えられたら開けないようにする。 */
export const encryptRecord = (key: CryptoKey, recordId: string, value: unknown) =>
  seal(key, utf8(JSON.stringify(value)), recordContext(recordId))

export async function decryptRecord(
  key: CryptoKey,
  recordId: string,
  sealed: Sealed,
): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await open(key, sealed, recordContext(recordId))))
}

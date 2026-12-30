import { randomBytes, toBase64Url, type Bytes } from './bytes.ts'

export type PasskeyUser = { id: Bytes; name: string }

export type PasskeyInfo = {
  credentialId: string
  prf: Bytes | null
  /** パスキーが同期対象か / 実際に同期済みか */
  syncable: boolean
  synced: boolean
  /** 'platform' = この端末、'cross-platform' = QR などで別の端末 */
  attachment: string | null
}

function readFlags(authData: ArrayBuffer) {
  const flags = new Uint8Array(authData)[32]
  return { syncable: (flags & 0x08) !== 0, synced: (flags & 0x10) !== 0 }
}

function prfOf(credential: PublicKeyCredential): Bytes | null {
  const first = credential.getClientExtensionResults().prf?.results?.first
  if (!first) return null
  return first instanceof ArrayBuffer
    ? new Uint8Array(first)
    : new Uint8Array(first.buffer as ArrayBuffer, first.byteOffset, first.byteLength).slice()
}

export async function createPasskey(user: PasskeyUser, prfInput: Bytes) {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'タスクメモ' }, // id は省略 = 今開いているホスト名
      user: { id: user.id, name: user.name, displayName: user.name },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'required',
      },
      extensions: { prf: { eval: { first: prfInput } } },
    },
  })) as PublicKeyCredential | null
  if (!credential) throw new Error('パスキーを作れませんでした')

  const authData = (credential.response as AuthenticatorAttestationResponse).getAuthenticatorData()
  const info: PasskeyInfo = {
    credentialId: toBase64Url(new Uint8Array(credential.rawId)),
    prf: prfOf(credential),
    attachment: credential.authenticatorAttachment,
    ...readFlags(authData),
  }
  const aaguid = Array.from(new Uint8Array(authData, 37, 16), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  return {
    ...info,
    /** 作成時に PRF の値が返らなくても、これが true なら認証時に取れる */
    prfEnabled: credential.getClientExtensionResults().prf?.enabled === true,
    aaguid,
  }
}

/** PRF の値を取り出す。credentialIds を省くと、端末にあるパスキーから選ばせる。 */
export async function evaluatePrf(
  prfInput: Bytes,
  credentialIds: Bytes[] = [],
): Promise<PasskeyInfo> {
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32),
      allowCredentials: credentialIds.map((id) => ({ type: 'public-key', id })),
      userVerification: 'required',
      extensions: { prf: { eval: { first: prfInput } } },
    },
  })) as PublicKeyCredential | null
  if (!credential) throw new Error('パスキーを確認できませんでした')
  return {
    credentialId: toBase64Url(new Uint8Array(credential.rawId)),
    prf: prfOf(credential),
    attachment: credential.authenticatorAttachment,
    ...readFlags((credential.response as AuthenticatorAssertionResponse).authenticatorData),
  }
}

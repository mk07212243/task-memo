// 人が書き写すコード。見間違えやすい I L O U を除いた 32 文字を使う(1 文字 5 bit)。
import { randomBytes, utf8, type Bytes } from './bytes.ts'

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
export const RECOVERY_CODE_LENGTH = 32 // 160 bit

export function generateRecoveryCode(): string {
  // 256 は 32 で割り切れるので偏りは出ない
  const chars = Array.from(randomBytes(RECOVERY_CODE_LENGTH), (b) => ALPHABET[b % 32]).join('')
  return chars.match(/.{4}/g)!.join('-')
}

/** 入力の揺れ(小文字、全角、空白、ハイフン、O/I/L)を直してから鍵のもとにする。 */
export function codeToSecret(input: string): Bytes {
  const code = input
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\s\-‐‑–—−ー]/g, '')
    .replaceAll('O', '0')
    .replace(/[IL]/g, '1')
  if (code.length !== RECOVERY_CODE_LENGTH || [...code].some((c) => !ALPHABET.includes(c))) {
    throw new Error(`復旧コードは ${RECOVERY_CODE_LENGTH} 文字の英数字です`)
  }
  return utf8(code)
}

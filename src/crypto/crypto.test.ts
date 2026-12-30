import { describe, expect, it } from 'vitest'
import { randomBytes } from './bytes.ts'
import {
  codeToSecret,
  generatePairingCode,
  generateRecoveryCode,
  PAIRING_CODE_LENGTH,
  RECOVERY_CODE_LENGTH,
} from './code.ts'
import {
  decryptRecord,
  encryptRecord,
  generateDataKey,
  importDataKey,
  unwrapDataKey,
  wrapDataKey,
} from './vault.ts'

const task = { date: '2026-12-29', title: '買い物 🛒', subtasks: [{ title: '牛乳', done: false }] }

describe('データ鍵の包み', () => {
  it('Mac・Android・復旧コードのどれからでも同じデータを開ける', async () => {
    const raw = generateDataKey()
    const sealed = await encryptRecord(await importDataKey(raw), 'r1', task)
    const code = generateRecoveryCode()
    const mac = randomBytes(32)
    const android = randomBytes(32)
    const recovery = codeToSecret(code, RECOVERY_CODE_LENGTH)
    const wraps = [
      [await wrapDataKey(raw, mac, 'passkey', 'mac'), mac],
      [await wrapDataKey(raw, android, 'passkey', 'android'), android],
      [await wrapDataKey(raw, recovery, 'recovery', 'recovery'), recovery],
    ] as const
    for (const [wrapped, secret] of wraps) {
      const stored = JSON.parse(JSON.stringify(wrapped))
      const key = await importDataKey(await unwrapDataKey(stored, secret))
      expect(await decryptRecord(key, 'r1', sealed)).toEqual(task)
    }
  })

  it('違う PRF 値では開けない', async () => {
    const wrapped = await wrapDataKey(generateDataKey(), randomBytes(32), 'passkey', 'mac')
    await expect(unwrapDataKey(wrapped, randomBytes(32))).rejects.toThrow()
  })

  it('種類や ID を書き換えた包みは開けない', async () => {
    const secret = randomBytes(32)
    const wrapped = await wrapDataKey(generateDataKey(), secret, 'passkey', 'mac')
    await expect(unwrapDataKey({ ...wrapped, id: 'other' }, secret)).rejects.toThrow()
    await expect(unwrapDataKey({ ...wrapped, kind: 'recovery' }, secret)).rejects.toThrow()
  })

  it('空や短い秘密では包めない', async () => {
    await expect(wrapDataKey(generateDataKey(), randomBytes(0), 'passkey', 'x')).rejects.toThrow()
  })
})

describe('記録の暗号化', () => {
  it('別の記録 ID へ差し替えると開けず、同じ内容でも毎回違う暗号文になる', async () => {
    const key = await importDataKey(generateDataKey())
    const a = await encryptRecord(key, 'a', task)
    expect((await encryptRecord(key, 'a', task)).ct).not.toBe(a.ct)
    await expect(decryptRecord(key, 'b', a)).rejects.toThrow()
  })

  it('普段使う鍵は取り出せない', async () => {
    const key = await importDataKey(generateDataKey())
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow()
  })
})

describe('コード', () => {
  it('入力の揺れを吸収する', () => {
    const expected = codeToSecret('0123-4567-89AB-CDEF-1111', PAIRING_CODE_LENGTH)
    expect(codeToSecret(' o123 4567 89ab cdef iIlL', PAIRING_CODE_LENGTH)).toEqual(expected)
    expect(codeToSecret('0123ー4567ー89ABーCDEFー1111', PAIRING_CODE_LENGTH)).toEqual(
      expected,
    )
  })

  it('長さ違いと使えない文字を断る', () => {
    expect(() => codeToSecret('ABC', RECOVERY_CODE_LENGTH)).toThrow()
    expect(() => codeToSecret('U'.repeat(20), PAIRING_CODE_LENGTH)).toThrow()
  })

  it('生成したコードをそのまま読める', () => {
    expect(codeToSecret(generateRecoveryCode(), RECOVERY_CODE_LENGTH)).toHaveLength(32)
    expect(codeToSecret(generatePairingCode(), PAIRING_CODE_LENGTH)).toHaveLength(20)
  })
})

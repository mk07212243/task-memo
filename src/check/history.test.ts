import { expect, it } from 'vitest'
import { judge, type Entry } from './history.ts'

const entry = (credentialId: string, fingerprint: string | null, action: Entry['action'] = 'get') =>
  ({ at: '', action, credentialId, fingerprint, detail: '' }) satisfies Entry

it('取り出しがまだなら判定しない', () => {
  expect(judge([entry('a', null, 'create')])).toBeNull()
})
it('作成時に値が無くても、取り出しがそろえば一致', () => {
  expect(judge([entry('a', null, 'create'), entry('a', 'X'), entry('a', 'X')])?.text).toContain('2 回')
})
it('1 回だけでは一致と言わない', () => {
  expect(judge([entry('a', 'X')])?.text).toContain('まだ')
})
it('同じパスキーで値が変わったら不一致', () => {
  expect(judge([entry('a', 'X', 'create'), entry('a', 'Y')])?.ok).toBe(false)
})
it('別のパスキーどうしの違いは問題にしない', () => {
  expect(judge([entry('a', 'X'), entry('a', 'X'), entry('b', 'Y')])?.ok).toBe(true)
})
it('値が返らない回があれば失敗', () => {
  expect(judge([entry('a', 'X'), entry('a', null)])?.ok).toBe(false)
})

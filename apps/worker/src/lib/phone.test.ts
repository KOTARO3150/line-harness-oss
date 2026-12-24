import { describe, expect, it } from 'vitest'
import { isPlausiblePhone, normalizePhoneDigits } from './phone'

describe('isPlausiblePhone', () => {
  it.each([
    '090-1234-5678',
    '09012345678',
    '024-322-5068',
    '0243225068',
    '０９０－１２３４－５６７８',
    '090 1234 5678',
    '(024) 322-5068',
    '+81 90 1234 5678',
    '＋８１９０１２３４５６７８',
  ])('受け付ける: %s', (v) => {
    expect(isPlausiblePhone(v)).toBe(true)
  })

  it.each(['2', '090-1234', '1234567890', '090123456789', 'abc', '', '+1 555 123 4567'])('止める: %s', (v) => {
    expect(isPlausiblePhone(v)).toBe(false)
  })
})

describe('normalizePhoneDigits', () => {
  it('全角・ハイフン・空白をそろえる', () => {
    expect(normalizePhoneDigits('０９０－１２３４ ５６７８')).toBe('09012345678')
  })
})

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PRODUCT_RESERVATION_FORM, buildFormCardFlex } from './form-card'
import { parseFormImport } from './form-import'

const URL = 'https://liff.line.me/2007647470-test?page=form&id=abc-123'

describe('PRODUCT_RESERVATION_FORM', () => {
  it('docs/ops の控えと同じ内容', () => {
    const docs = JSON.parse(readFileSync(resolve(__dirname, '../../../../docs/ops/product-reservation-form.json'), 'utf8'))
    expect(PRODUCT_RESERVATION_FORM).toEqual(docs)
  })

  it('貼り付けの読み取りでそのまま読める（直しなし）', () => {
    const result = parseFormImport(JSON.stringify(PRODUCT_RESERVATION_FORM))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.notes).toEqual([])
    expect(result.form.fields.map((f) => f.name)).toEqual(['customer_name', 'phone', 'items', 'receive_method'])
    expect(result.form.tag).toBe('商品予約')
    expect(result.form.reply).toContain('{{answers}}')
  })
})

describe('buildFormCardFlex', () => {
  it('商品予約フォームは予約用の文面で、ボタンにURLが入る', () => {
    const result = buildFormCardFlex(PRODUCT_RESERVATION_FORM, URL)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const bubble = JSON.parse(result.json)
    expect(bubble.type).toBe('bubble')
    expect(bubble.body.contents[0].text).toBe('ご予約・お取り置きを承ります')
    expect(bubble.footer.contents[0].action).toEqual({ type: 'uri', label: '予約フォームを開く', uri: URL })
    expect(result.json).not.toContain('ここにフォームのURLを貼る')
  })

  it('ほかのフォームは名前と説明でカードを作る', () => {
    const result = buildFormCardFlex({ name: '腹痛の問診シート', description: '分かる範囲で選んでください。' }, URL)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const bubble = JSON.parse(result.json)
    expect(bubble.body.contents.map((c: { text?: string }) => c.text)).toEqual(['腹痛の問診シート', '分かる範囲で選んでください。'])
    expect(bubble.footer.contents[0].action.label).toBe('フォームを開く')
  })

  it('説明が空なら決まった一文を入れる', () => {
    const result = buildFormCardFlex({ name: 'アンケート', description: null }, URL)
    expect(result.ok && JSON.parse(result.json).body.contents[1].text).toBe('下のボタンから入力して、送ってください。')
  })

  it('URLがLIFFでない・空なら作らない', () => {
    expect(buildFormCardFlex(PRODUCT_RESERVATION_FORM, '').ok).toBe(false)
    expect(buildFormCardFlex(PRODUCT_RESERVATION_FORM, 'http://example.com').ok).toBe(false)
    expect(buildFormCardFlex(PRODUCT_RESERVATION_FORM, 'ここにフォームのURLを貼る').ok).toBe(false)
  })
})

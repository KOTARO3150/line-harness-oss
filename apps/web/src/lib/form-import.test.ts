import { describe, expect, it } from 'vitest'
import { parseFormImport, MAX_IMPORT_FIELDS } from './form-import'

const good = {
  name: '腹痛の問診シート',
  description: '分かる範囲で大丈夫です。',
  tag: '問診_腹痛',
  reply: 'ありがとうございます。\n{{answers}}',
  fields: [
    { name: 'red_flags', label: '当てはまるもの', type: 'checkbox', required: true, options: ['熱がある', 'どれもない'] },
    { name: 'where', label: '痛む場所', type: 'radio', required: true, options: ['みぞおち', 'おへその周り'] },
    { name: 'meds', label: '飲んでいるお薬', type: 'textarea', chartTarget: 'current_medications' },
  ],
}

describe('parseFormImport', () => {
  it('正しい定義を読み、必須・選択肢・カルテ保存先を引き継ぐ', () => {
    const r = parseFormImport(JSON.stringify(good))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.form.name).toBe('腹痛の問診シート')
    expect(r.form.tag).toBe('問診_腹痛')
    expect(r.form.reply).toContain('{{answers}}')
    expect(r.form.fields).toHaveLength(3)
    expect(r.form.fields[0]).toMatchObject({ type: 'checkbox', required: true, options: ['熱がある', 'どれもない'] })
    expect(r.form.fields[2]).toMatchObject({ required: false, chartTarget: 'current_medications' })
    expect(r.notes).toEqual([])
  })

  it('```json の囲みや前後の説明文があっても読める', () => {
    const r = parseFormImport('こちらです\n```json\n' + JSON.stringify(good) + '\n```\n以上')
    expect(r.ok).toBe(true)
  })

  it('途中で切れた貼り付けは止める', () => {
    const r = parseFormImport(JSON.stringify(good).slice(0, 80) + '}')
    expect(r.ok).toBe(false)
  })

  it('何も無い・名前が無い・質問が無いときは止める', () => {
    expect(parseFormImport('').ok).toBe(false)
    const noName = parseFormImport(JSON.stringify({ ...good, name: '' }))
    expect(noName.ok).toBe(false)
    if (!noName.ok) expect(noName.errors.join()).toContain('名前')
    expect(parseFormImport(JSON.stringify({ ...good, fields: [] })).ok).toBe(false)
  })

  it('知らない種類・選択肢が足りない選ぶ形式は止める', () => {
    const r = parseFormImport(JSON.stringify({
      name: 'x',
      fields: [
        { label: 'A', type: 'image' },
        { label: 'B', type: 'radio', options: ['ひとつだけ'] },
      ],
    }))
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors.join('\n')).toContain('image')
    expect(r.errors.join('\n')).toContain('選択肢が2つ未満')
  })

  it('質問が多すぎるときは止める', () => {
    const fields = Array.from({ length: MAX_IMPORT_FIELDS + 1 }, (_, i) => ({ label: `Q${i}`, type: 'text' }))
    expect(parseFormImport(JSON.stringify({ name: 'x', fields })).ok).toBe(false)
  })

  it('保存名を英数字にそろえ、重複や空を自動でつける', () => {
    const r = parseFormImport(JSON.stringify({
      name: 'x',
      fields: [
        { name: '痛み', label: 'A', type: 'text' },
        { name: 'pain', label: 'B', type: 'text' },
        { name: 'pain', label: 'C', type: 'text' },
      ],
    }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.form.fields.map((f) => f.name)).toEqual(['q_1', 'pain', 'pain_2'])
  })

  it('知らないカルテ保存先は外して知らせる。個数は必須にしない', () => {
    const r = parseFormImport(JSON.stringify({
      name: 'x',
      fields: [
        { label: 'A', type: 'text', chartTarget: 'tongue_photo' },
        { label: 'B', type: 'quantity', required: true },
      ],
    }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.form.fields[0].chartTarget).toBeUndefined()
    expect(r.notes.join()).toContain('tongue_photo')
    expect(r.form.fields[1].required).toBe(false)
  })

  it('返信は onSubmitMessageContent でも受け取る', () => {
    const r = parseFormImport(JSON.stringify({ name: 'x', onSubmitMessageContent: 'どうも', fields: [{ label: 'A', type: 'text' }] }))
    expect(r.ok && r.form.reply).toBe('どうも')
  })
})

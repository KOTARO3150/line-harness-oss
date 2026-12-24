// 「貼り付けてフォームを作る」ための読み取りと点検。
//
// 使い方:
//   Claude などが作った問診シートの定義（JSON）を管理画面に貼ると、
//   フォーム作成画面に流し込まれる。保存はいつもどおり人が「作成」を押したときだけ。
//
// ここで止めること:
//   - JSON として読めない
//   - 質問が 0 個、または多すぎる（お客様が途中でやめてしまう）
//   - 種類が分からない質問
//   - 選ぶ形式なのに選択肢が 2 つ未満
// 読めたが直したもの（知らないカルテ保存先を外した、など）は notes で知らせる。

export type ImportFieldType =
  | 'text' | 'tel' | 'email' | 'number' | 'textarea' | 'date'
  | 'select' | 'radio' | 'checkbox' | 'quantity'

export type ImportChartTarget =
  | '' | 'customer_name' | 'customer_name_kana' | 'birth_date' | 'phone' | 'allergies'
  | 'current_medications' | 'safety_notes' | 'general_notes' | 'chief_complaint'
  | 'observations' | 'recommendation' | 'products' | 'usage_instructions' | 'follow_up_plan'

export interface ImportedField {
  name: string
  label: string
  type: ImportFieldType
  required: boolean
  placeholder?: string
  options?: string[]
  chartTarget?: ImportChartTarget
}

export interface ImportedForm {
  name: string
  description: string
  fields: ImportedField[]
  /** 回答したお客様へ届く返信。無ければ空文字 */
  reply: string
  /** 回答したら付けるタグ名。無ければ空文字 */
  tag: string
}

export type ImportResult =
  | { ok: true; form: ImportedForm; notes: string[] }
  | { ok: false; errors: string[] }

export const MAX_IMPORT_FIELDS = 30

const FIELD_TYPES: readonly ImportFieldType[] = [
  'text', 'tel', 'email', 'number', 'textarea', 'date', 'select', 'radio', 'checkbox', 'quantity',
]
const CHOICE_TYPES: readonly ImportFieldType[] = ['select', 'radio', 'checkbox']
const CHART_TARGETS: readonly ImportChartTarget[] = [
  '', 'customer_name', 'customer_name_kana', 'birth_date', 'phone', 'allergies',
  'current_medications', 'safety_notes', 'general_notes', 'chief_complaint',
  'observations', 'recommendation', 'products', 'usage_instructions', 'follow_up_plan',
]

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

/** ```json ... ``` で囲まれていても、前後に説明文があっても、最初の { から最後の } までを読む */
function extractJson(text: string): string {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return ''
  return text.slice(start, end + 1)
}

export function parseFormImport(text: string): ImportResult {
  const raw = extractJson(text ?? '')
  if (!raw) return { ok: false, errors: ['貼り付けた中に、フォームの定義（{ から } まで）が見つかりません。'] }

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { ok: false, errors: ['フォームの定義として読めませんでした。途中で切れていないか、全部コピーできているか確かめてください。'] }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['フォームの定義の形が正しくありません。'] }
  }
  const d = data as Record<string, unknown>

  const errors: string[] = []
  const notes: string[] = []

  const name = str(d.name)
  if (!name) errors.push('フォームの名前（name）がありません。')

  const rawFields = Array.isArray(d.fields) ? d.fields : null
  if (!rawFields || rawFields.length === 0) {
    errors.push('質問（fields）が1つもありません。')
  } else if (rawFields.length > MAX_IMPORT_FIELDS) {
    errors.push(`質問が${rawFields.length}個あります。お客様が途中でやめてしまうので、${MAX_IMPORT_FIELDS}個以内にしてください。`)
  }

  const fields: ImportedField[] = []
  const usedNames = new Set<string>()

  ;(rawFields ?? []).slice(0, MAX_IMPORT_FIELDS).forEach((f, i) => {
    const no = i + 1
    if (!f || typeof f !== 'object' || Array.isArray(f)) {
      errors.push(`${no}番目の質問の形が正しくありません。`)
      return
    }
    const r = f as Record<string, unknown>
    const label = str(r.label)
    if (!label) errors.push(`${no}番目の質問に、質問文（label）がありません。`)

    const type = str(r.type) as ImportFieldType
    if (!FIELD_TYPES.includes(type)) {
      errors.push(`${no}番目「${label || '（質問文なし）'}」の種類「${str(r.type) || '（なし）'}」は使えません。`)
      return
    }

    let options: string[] | undefined
    if (CHOICE_TYPES.includes(type)) {
      const opts = Array.isArray(r.options) ? r.options.map(str).filter(Boolean) : []
      const unique = Array.from(new Set(opts))
      if (unique.length < 2) {
        errors.push(`${no}番目「${label}」は選ぶ形式なのに、選択肢が2つ未満です。`)
      }
      if (unique.length !== opts.length) notes.push(`${no}番目「${label}」の同じ選択肢をまとめました。`)
      options = unique
    }

    // 回答の保存名。英数字と _ だけにし、重複しないようにする
    let fieldName = str(r.name).toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '')
    if (!fieldName) fieldName = `q_${no}`
    let candidate = fieldName
    let n = 2
    while (usedNames.has(candidate)) candidate = `${fieldName}_${n++}`
    usedNames.add(candidate)

    let chartTarget: ImportChartTarget | undefined
    const ct = str(r.chartTarget)
    if (ct) {
      if (CHART_TARGETS.includes(ct as ImportChartTarget)) chartTarget = ct as ImportChartTarget
      else notes.push(`${no}番目「${label}」のカルテ保存先「${ct}」は分からないので外しました。`)
    }

    // 個数は 0 個も正しい回答なので必須にはしない（画面側と同じ決まり）
    const required = type === 'quantity' ? false : r.required === true

    const field: ImportedField = { name: candidate, label, type, required }
    const placeholder = str(r.placeholder)
    if (placeholder) field.placeholder = placeholder
    if (options) field.options = options
    if (chartTarget) field.chartTarget = chartTarget
    fields.push(field)
  })

  if (errors.length > 0) return { ok: false, errors }

  return {
    ok: true,
    form: {
      name,
      description: str(d.description),
      fields,
      reply: str(d.reply) || str(d.onSubmitMessageContent),
      tag: str(d.tag),
    },
    notes,
  }
}

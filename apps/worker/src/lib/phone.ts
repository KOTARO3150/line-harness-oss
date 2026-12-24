// 電話番号のかんたんな確認。お客様の打ち間違い（「2」だけ、桁が足りない）を
// 送る前に止めるためのもので、番号が実在するかまでは確かめない。
//
// 受け付ける形：
// - 0 から始まる 10〜11 桁（例：090-1234-5678、024-322-5068、0243225068）
// - +81 から始まる国際表記（例：+81 90 1234 5678）
// 全角数字・ハイフン・空白・かっこは無視する。

const FULLWIDTH_DIGITS = /[０-９]/g

export function normalizePhoneDigits(value: string): string {
  return value
    .replace(FULLWIDTH_DIGITS, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
    .replace(/[＋]/g, '+')
    .replace(/[\s\-‐－ー−()（）]/g, '')
}

export function isPlausiblePhone(value: string): boolean {
  const v = normalizePhoneDigits(value.trim())
  if (/^\+81\d{9,10}$/.test(v)) return true
  return /^0\d{9,10}$/.test(v)
}

export const PHONE_HINT = '電話番号の桁数をご確認ください（例：090-1234-5678）。'

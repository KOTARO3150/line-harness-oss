// フォームを開くボタン付きの LINE カード（Flex）を作る。
// 自動返信の「Flex JSON 直書き」にそのまま貼れる文字列を返す。

// 商品予約（かんたん版）のフォーム定義。docs/ops/product-reservation-form.json と同じ内容
// （テストで一致を確かめている）。お客様に書いてもらうのは4つだけ。
export const PRODUCT_RESERVATION_FORM = {
  name: '商品のご予約',
  description: '分かる範囲で大丈夫です。商品名が分からなければ「前に飲んでいたもの」でも大丈夫です。在庫を確認して、このLINEでご返事します。',
  fields: [
    { name: 'customer_name', label: 'お名前', type: 'text', required: true, placeholder: '鈴木 太郎', chartTarget: 'customer_name' },
    { name: 'phone', label: '電話番号', type: 'tel', required: true, placeholder: '090-1234-5678', chartTarget: 'phone' },
    { name: 'items', label: 'ご希望の商品と個数', type: 'textarea', required: true, placeholder: '例）〇〇を2箱　※分からなければ「前に飲んでいたもの」でも大丈夫です', chartTarget: 'products' },
    { name: 'receive_method', label: 'お受け取り方法', type: 'radio', required: true, options: ['店頭で受け取る', '発送してほしい'] },
  ],
  onSubmitMessageType: 'text',
  onSubmitMessageContent: 'ご予約ありがとうございます。\n下記の内容でお受けしました。\n\n{{answers}}\n\n在庫を確認して、このLINEでご連絡します。\nお支払いはお受け取りのときで大丈夫です。\n\n鈴木薬舗',
  tag: '商品予約',
} as const

type CardText = { title: string; lead: string; notes: string[]; button: string }

const PRODUCT_CARD: CardText = {
  title: 'ご予約・お取り置きを承ります',
  lead: '下のボタンから、選ぶだけで1分ほどで送れます。在庫を確認して、このLINEでご返事します。',
  notes: [
    '商品名がはっきりしなくても大丈夫です。「前に飲んでいたもの」などでもお調べします。',
    'お支払いはお受け取りのときで大丈夫です。',
  ],
  button: '予約フォームを開く',
}

const LINE_URI_MAX = 1000
const BUTTON_LABEL_MAX = 40

function cardTextFor(form: { name: string; description?: string | null }): CardText {
  if (form.name === PRODUCT_RESERVATION_FORM.name) return PRODUCT_CARD
  return {
    title: form.name,
    lead: form.description?.trim() || '下のボタンから入力して、送ってください。',
    notes: [],
    button: 'フォームを開く',
  }
}

export type FormCardResult = { ok: true; json: string } | { ok: false; error: string }

export function buildFormCardFlex(form: { name: string; description?: string | null }, url: string): FormCardResult {
  if (!/^https:\/\/liff\.line\.me\/[^\s]+$/.test(url) || url.length > LINE_URI_MAX) {
    return { ok: false, error: 'フォームのURLが正しくありません。LINEアカウントのLIFF ID設定を確認してください。' }
  }
  const text = cardTextFor(form)
  const bubble = {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      contents: [
        { type: 'text', text: text.title, weight: 'bold', size: 'lg', wrap: true },
        { type: 'text', text: text.lead, size: 'sm', color: '#555555', wrap: true },
        ...(text.notes.length > 0 ? [{ type: 'separator' }] : []),
        ...text.notes.map((note) => ({ type: 'text', text: note, size: 'xs', color: '#888888', wrap: true })),
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#1B5E42',
          action: { type: 'uri', label: text.button.slice(0, BUTTON_LABEL_MAX), uri: url },
        },
        { type: 'text', text: 'フォームが苦手な方は、このままトークで送っていただいても大丈夫です。', size: 'xs', color: '#888888', wrap: true, align: 'center' },
      ],
    },
  }
  return { ok: true, json: JSON.stringify(bubble, null, 2) }
}

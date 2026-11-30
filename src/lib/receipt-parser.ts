export type ScannedItem = { name: string; qty: number; price: number }

/** Receipts commonly mix Indonesian separators (28.000) and POS decimals (28,000.00). */
export function parseRupiah(raw: string): number {
  let value = raw.replace(/[^\d.,]/g, '')
  if (/[.,]\d{2}$/.test(value)) value = value.slice(0, -3)
  return Number(value.replace(/[.,]/g, '')) || 0
}

const amountPattern = /(?:Rp\.?\s*)?\d+(?:[.,]\d{3})*(?:[.,]\d{2})?/gi
const excluded =
  /^(?:sub\s*total|grand\s*total|total|tax|pajak|pb1|ppn|service|servis|svc|diskon|discount|disc|promo|rounding|pembulatan|tunai|cash|change|kembali|bayar|payment|paid|debit|credit|kredit|visa|mastercard|qris|bca|mandiri|bri|bni|dana|gopay|ovo|terima\s*kasih|thank|alamat|address|telp|phone|no[.\s]|npwp|invoice|receipt|struk|kasir|cashier|table|meja|date|tanggal|time|waktu|order\s*(?:no|#)|bill\s*(?:no|#)|qty\b|quantity\b|harga\b|jumlah\b)/i

/**
 * Only imports plausible item rows. Totals, payment details and tax remain
 * separate; the review step is intentional because receipt formats vary.
 */
export function parseReceipt(text: string): ScannedItem[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const items: ScannedItem[] = []
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]
    if (excluded.test(line) || /(?:https?:|www\.|@|^\d{1,4}[-/]\d{1,2}[-/]\d{2,4})/i.test(line))
      continue
    // Some POS receipts put the item name above its quantity and amount.
    if (
      !/\d{3}/.test(line) &&
      /[a-z]{2}/i.test(line) &&
      lines[i + 1] &&
      /^\d+\s*(?:[xX×@]\s*)?\d/.test(lines[i + 1])
    ) {
      line += ' ' + lines[++i]
    }
    const matches = [...line.matchAll(amountPattern)]
    const prices = matches.filter(
      (match) =>
        parseRupiah(match[0]) >= 100 &&
        !line
          .slice(match.index! + match[0].length)
          .trimStart()
          .startsWith('%'),
    )
    if (!prices.length) continue
    const firstPrice = prices[0]
    let name = line
      .slice(0, firstPrice.index)
      .replace(/(?:Rp\.?|IDR)\s*$/i, '')
      .trim()
    if (excluded.test(name)) continue
    let qty = 1
    const leadingQuantity = name.match(/^(\d{1,2})\s*[xX×.)]?\s+(.+)$/)
    if (leadingQuantity) {
      qty = Number(leadingQuantity[1])
      name = leadingQuantity[2]
    }
    const trailingQuantity = name.match(/^(.+?)\s+(\d{1,2})\s*[xX×@]?\s*$/)
    if (trailingQuantity) {
      name = trailingQuantity[1]
      qty = Number(trailingQuantity[2])
    }
    name = name
      .replace(/\s+[xX×]\s*$/, '')
      .replace(/^[*+\-\s]+|[\s@:*+\-]+$/g, '')
      .trim()
    if (!/[a-z]{2}/i.test(name) || name.length < 2 || qty < 1 || qty > 99) continue
    const total = parseRupiah(prices[prices.length - 1][0])
    const unit = prices.length > 1 ? parseRupiah(firstPrice[0]) : total / qty
    if (!Number.isFinite(unit) || unit <= 0 || unit > 100_000_000) continue
    items.push({ name: name.slice(0, 100), qty, price: Math.round(unit) })
    if (items.length === 100) break
  }
  return items
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReceipt, parseRupiah } from '../src/lib/receipt-parser.ts'

test('handles Indonesian and POS currency separators', () => {
  for (const value of ['Rp28.000', '28,000', '28.000,00', '28,000.00', '28000']) {
    assert.equal(parseRupiah(value), 28000)
  }
})

test('imports quantities and unit prices without tax or payment rows', () => {
  assert.deepEqual(
    parseReceipt(`
    KOPI SORE
    Qty Nama Harga Jumlah
    2 Iced Latte 28.000 56.000
    Matcha Latte 2 32.000 64.000
    French Fries 1 x 35.000
    Subtotal 155.000
    PB1 10% 15.500
    Service 5% 7.750
    Diskon 5.000
    TOTAL 173.250
    Cash 200.000
    Kembali 26.750
    Terima kasih
  `),
    [
      { name: 'Iced Latte', qty: 2, price: 28000 },
      { name: 'Matcha Latte', qty: 2, price: 32000 },
      { name: 'French Fries', qty: 1, price: 35000 },
    ],
  )
})

test('divides printed line totals when no unit price is printed', () => {
  assert.deepEqual(parseReceipt('2x Iced latte 56.000\nNasi Goreng 2 50,000.00'), [
    { name: 'Iced latte', qty: 2, price: 28000 },
    { name: 'Nasi Goreng', qty: 2, price: 25000 },
  ])
})

test('supports item names above quantity and amounts', () => {
  assert.deepEqual(parseReceipt('Iced Latte\n2 x 28.000 56.000'), [
    { name: 'Iced Latte', qty: 2, price: 28000 },
  ])
})

test('does not fabricate menu items from blank or non-item text', () => {
  assert.deepEqual(parseReceipt(''), [])
  assert.deepEqual(
    parseReceipt('Telp 021123456\nTanggal 03/04/2026\nTOTAL Rp100.000\nQris 100.000'),
    [],
  )
})

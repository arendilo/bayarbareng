import test from 'node:test'
import assert from 'node:assert/strict'
import { parseBestReceipt, parseReceipt, parseRupiah } from '../src/lib/receipt-parser.ts'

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

test('ignores noisy OCR fragments from service, tax, and payment rows', () => {
  assert.deepEqual(
    parseReceipt(`
      1 Iga Penyet 60.000
      1 Nasi Putih 12.000
      1 Nasi Sambal Leko Bebek 55.000
      1 Nasi Sambal Leko Bebek 55.000
      1 Sup Iga 60.000
      2 Es Teh Tawar 30.000
      Ser 13.600
      iB, 560
      = . Debit BCA 314.160
    `),
    [
      { name: 'Iga Penyet', qty: 1, price: 60000 },
      { name: 'Nasi Putih', qty: 1, price: 12000 },
      { name: 'Nasi Sambal Leko Bebek', qty: 1, price: 55000 },
      { name: 'Nasi Sambal Leko Bebek', qty: 1, price: 55000 },
      { name: 'Sup Iga', qty: 1, price: 60000 },
      { name: 'Es Teh Tawar', qty: 2, price: 15000 },
    ],
  )
})

test('selects the OCR layout pass with more valid menu rows', () => {
  const result = parseBestReceipt(
    'Sup Iga 60.000\nSer 13.600\niB, 560',
    'Iga Penyet 60.000\nNasi Putih 12.000\nEs Teh Tawar 2 30.000',
  )
  assert.equal(result.text, 'Iga Penyet 60.000\nNasi Putih 12.000\nEs Teh Tawar 2 30.000')
  assert.deepEqual(result.items, [
    { name: 'Iga Penyet', qty: 1, price: 60000 },
    { name: 'Nasi Putih', qty: 1, price: 12000 },
    { name: 'Es Teh Tawar', qty: 2, price: 15000 },
  ])
})

test('only imports menu rows before the receipt summary starts', () => {
  assert.deepEqual(
    parseReceipt(`
      Street Food Festival
      Food Centrum Sunter
      Table: 13
      POS Cashier Nelly 20/07/2015
      1 Cumi Balado 14.000
      1 Telur Balado 8.000
      1 Tumis Labusiam Jagung 7.000
      2 Bakwan Jagung 10.000
      2 Nasi Kuning 16.000
      1 Teh Botol 8.000
      SUBTOTAL 63.000
      PB1 10% 6.300
      SC 5% 3.150
      TOTAL 72.500
      CASH 100.000
      Change 27.500
      Closed Bill 20/07/2015 17:05
      Our Values
    `),
    [
      { name: 'Cumi Balado', qty: 1, price: 14000 },
      { name: 'Telur Balado', qty: 1, price: 8000 },
      { name: 'Tumis Labusiam Jagung', qty: 1, price: 7000 },
      { name: 'Bakwan Jagung', qty: 2, price: 5000 },
      { name: 'Nasi Kuning', qty: 2, price: 8000 },
      { name: 'Teh Botol', qty: 1, price: 8000 },
    ],
  )
})

test('ignores heading OCR candidates before the first numbered menu row', () => {
  assert.deepEqual(
    parseReceipt(`
      Street Food Festival
      p saja ~ 021 6.060
      Laper Telp saja 021 6060 3090
      Table: 13
      ------------------------------
      1 Cumi Balado 14.000
      1 Telur Balado 8.000
      2 Bakwan Jagung 10.000
      SUBTOTAL 32.000
      TOTAL 35.200
    `),
    [
      { name: 'Cumi Balado', qty: 1, price: 14000 },
      { name: 'Telur Balado', qty: 1, price: 8000 },
      { name: 'Bakwan Jagung', qty: 2, price: 5000 },
    ],
  )
})

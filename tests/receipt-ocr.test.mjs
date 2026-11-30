import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import sharp from 'sharp'
import { createWorker, PSM } from 'tesseract.js'
import { parseBestReceipt } from '../src/lib/receipt-parser.ts'

test('reads a receipt image with the bundled language data and extracts editable menus', async () => {
  const lines = [
    'KOPI SORE',
    '2 Iced Latte 28.000 56.000',
    '1 French Fries 35.000',
    'Subtotal 91.000',
    'PB1 10% 9.100',
    'TOTAL 100.100',
  ]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="600"><rect width="100%" height="100%" fill="white"/>${lines.map((line, i) => `<text x="50" y="${85 + i * 80}" font-family="DejaVu Sans Mono" font-size="42" fill="black">${line}</text>`).join('')}</svg>`
  const image = await sharp(Buffer.from(svg)).png().toBuffer()
  const worker = await createWorker('eng', 1, {
    langPath: path.resolve('public/ocr'),
    cacheMethod: 'none',
  })
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO })
    const firstPass = await worker.recognize(image)
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    const secondPass = await worker.recognize(image)
    const { items } = parseBestReceipt(firstPass.data.text, secondPass.data.text)
    assert.deepEqual(items, [
      { name: 'Iced Latte', qty: 2, price: 28000 },
      { name: 'French Fries', qty: 1, price: 35000 },
    ])
  } finally {
    await worker.terminate()
  }
})

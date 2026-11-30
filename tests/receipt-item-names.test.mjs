import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReceipt } from '../src/lib/receipt-parser.ts'

test('preserves item names ending in x', () => {
  assert.deepEqual(parseReceipt('Chicken Box 35.000'), [
    { name: 'Chicken Box', qty: 1, price: 35000 },
  ])
})

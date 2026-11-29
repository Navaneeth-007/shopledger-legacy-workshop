var test = require('node:test');
var assert = require('node:assert/strict');

var pricing = require('../lib/pricing');
var orders = require('../lib/orders');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

function makeOrder(items, coupon) {
  var totals = pricing.computeTotals(items, coupon || '');
  var db = { nextOrderId: 1001, orders: [] };
  return orders.add(db, {
    items: items,
    coupon: coupon || '',
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  });
}

test('invoice figures match the order ledger for the same items and coupon', function () {
  var order = makeOrder([
    { id: 4, name: 'Rice', hsn: '1006', price: 600, qty: 1 }
  ], 'WELCOME');
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(invoiceFigures.subtotal, order.subtotal);
  assert.equal(invoiceFigures.discount, order.discount);
  assert.equal(invoiceFigures.tax, order.tax);
  assert.equal(invoiceFigures.cgst, 14.25);
  assert.equal(invoiceFigures.sgst, 14.25);
  assert.equal(invoiceFigures.total, order.total);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.rows[0].lineTax, 28.5);
});

test('invoice uses the order pricing HSN slab when the line has no explicit GST rate', function () {
  var order = makeOrder([
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 2 }
  ]);
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(order.subtotal, 200);
  assert.equal(order.tax, 10);
  assert.equal(order.total, 210);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.tax, 10);
  assert.equal(invoiceFigures.total, 210);
});

test('invoice uses the order pricing WELCOME discount cap and taxable amount', function () {
  var order = makeOrder([
    { id: 2, name: 'Coffee', hsn: '0901', price: 2500, qty: 1 }
  ], 'WELCOME');
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 100);
  assert.equal(order.tax, 432);
  assert.equal(order.total, 2832);
  assert.equal(invoiceFigures.discount, 100);
  assert.equal(invoiceFigures.tax, 432);
  assert.equal(invoiceFigures.total, 2832);
});

test('GST reconciliation reports the invoice and ledger as matched after shared pricing', function () {
  var order = makeOrder([
    { id: 3, name: 'Coffee', hsn: '0901', price: 600, qty: 1 }
  ], 'WELCOME');
  var db = { orders: [order], products: [], customers: [] };
  var reconciliation = reports.getGstReconciliation(db);

  assert.equal(order.total, 672.6);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.rows[0].invoiceTax, 102.6);
  assert.equal(reconciliation.rows[0].ledgerTax, 102.6);
  assert.equal(reconciliation.rows[0].delta, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(reconciliation.rows[0].matched, true);
});

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const feeReporting = require("./delivery-fee-reporting");
const adminOrders = require("./order-utils");
const appSource = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");

const currentOrder = () => adminOrders.mapOrder({
  id: "QB-500",
  status: "Delivered",
  customerName: "Test Customer",
  createdAt: "2026-11-26T10:00:00.000Z",
  subtotal: 29,
  delivery_fee: 500,
  total: 529,
  items: [
    { name: "Garden Bowl", quantity: 1, unitPrice: 14, lineTotal: 14 },
    { name: "Iced Tea", quantity: 1, unitPrice: 15, lineTotal: 15 }
  ]
});

const legacyOrder = () => adminOrders.mapOrder({
  id: "QB-100",
  status: "Delivered",
  customerName: "Legacy Customer",
  createdAt: "2026-11-25T10:00:00.000Z",
  total: 17,
  items: [{ name: "Soup", quantity: 1, unitPrice: 17, lineTotal: 17 }]
});

test("Admin totals distinguish food, delivery fees, and stored gross totals", () => {
  const current = currentOrder();
  const legacy = legacyOrder();

  assert.equal(current.subtotal, 29);
  assert.equal(current.deliveryFee, 500);
  assert.equal(current.total, 529);
  assert.equal(legacy.subtotal, 17);
  assert.equal(legacy.deliveryFee, 0);
  assert.equal(legacy.total, 17);
  assert.deepEqual(adminOrders.summarizeOrders([current, legacy]), {
    foodSales: 46,
    deliveryFeeCollections: 500,
    grossCollections: 546,
    averageOrderValue: 273
  });
  assert.deepEqual(feeReporting.getOrderAmounts(current), {
    foodSales: 29,
    deliveryFeeCollections: 500,
    grossCollections: 529
  });
});

test("sales CSV includes order amounts once across multi-item orders", () => {
  const rows = adminOrders.salesReportRows([currentOrder(), legacyOrder()], String);

  assert.equal(rows.length, 3);
  assert.deepEqual(rows.slice(0, 2).map((row) => row.slice(4, 7)), [
    ["29", "500", "529"],
    ["", "", ""]
  ]);
  assert.deepEqual(rows[2].slice(4, 7), ["17", "0", "17"]);
});

test("Admin charts, summaries, and CSV distinguish all three order amounts", () => {
  assert.match(appSource, /salesChart\(chartData\.chartSeries, true/);
  assert.match(appSource, /salesChart\(periodData\.chartSeries, false/);
  assert.match(appSource, /Food sales/);
  assert.match(appSource, /Delivery-fee collections/);
  assert.match(appSource, /Gross collections/);
  assert.match(appSource, /Average order value \(gross\)/);
  assert.match(appSource, /Food Subtotal \(PKR\).*Delivery Fee \(PKR\).*Grand Total \(PKR\)/);
  assert.match(appSource, /salesReportRows\(report\.orders, money\)/);
});

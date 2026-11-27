const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const customerApi = require("./customer-api");
const deliveryFee = require("./delivery-fee");

const customerPages = ["index.html", "customer web.html"].map((file) =>
  fs.readFileSync(path.join(__dirname, file), "utf8")
);

test("cart estimate charges delivery only when a valid item is present", () => {
  assert.deepEqual(deliveryFee.estimateCartTotals([]), {
    subtotal: 0,
    deliveryFee: 0,
    total: 0
  });
  assert.deepEqual(deliveryFee.estimateCartTotals([
    { priceVerified: true, unavailable: false, price: 29, qty: 1 }
  ]), {
    subtotal: 29,
    deliveryFee: 500,
    total: 529
  });
  assert.deepEqual(deliveryFee.estimateCartTotals([
    { priceVerified: false, unavailable: false, price: 29, qty: 1 },
    { priceVerified: false, unavailable: true, price: 9, qty: 1 }
  ]), {
    subtotal: 0,
    deliveryFee: 0,
    total: 0
  });
});

test("delivery-fee amount mapping supports current and legacy orders", () => {
  assert.deepEqual(deliveryFee.mapOrderAmounts({
    subtotal: 29,
    delivery_fee: 500,
    total: 529
  }, 0), {
    subtotal: 29,
    deliveryFee: 500,
    total: 529
  });
  assert.deepEqual(deliveryFee.mapOrderAmounts({ total: 29 }, 29), {
    subtotal: 29,
    deliveryFee: 0,
    total: 29
  });
  assert.throws(
    () => deliveryFee.mapOrderAmounts({ subtotal: -1, deliveryFee: 500, total: 499 }, 0),
    /invalid order/
  );
});

test("customer order mapping preserves backend totals and supports the fee field", () => {
  const currentOrder = customerApi.mapCustomerOrder({
    id: "QB-500",
    status: "Confirmed",
    subtotal: 29,
    delivery_fee: 500,
    total: 529,
    items: [{ name: "Garden Bowl", quantity: 2, unitPrice: 14.5 }]
  });

  assert.equal(currentOrder.subtotal, 29);
  assert.equal(currentOrder.deliveryFee, 500);
  assert.equal(currentOrder.total, 529);

  const legacyOrder = customerApi.mapCustomerOrder({
    id: "QB-100",
    status: "Delivered",
    total: 29,
    items: [{ name: "Garden Bowl", quantity: 2, unitPrice: 14.5 }]
  });

  assert.equal(legacyOrder.subtotal, 29);
  assert.equal(legacyOrder.deliveryFee, 0);
  assert.equal(legacyOrder.total, 29);
});

test("both customer pages show backend subtotal, fee, and total in all order views", () => {
  assert.equal(customerPages[0], customerPages[1]);

  for (const page of customerPages) {
    assert.match(page, /function renderOrderBreakdown\(order\)/);
    assert.match(page, /Food subtotal<\/span><b>\{money\(order\.subtotal\)\}/);
    assert.match(page, /Delivery fee<\/span><b>\{money\(order\.deliveryFee\)\}/);
    assert.match(page, /Grand total<\/b><b>\{money\(order\.total\)\}/);
    assert.equal((page.match(/renderOrderBreakdown\(trackedOrder\)/g) || []).length, 2);
    assert.equal((page.match(/renderOrderBreakdown\(order\)/g) || []).length, 2);
    assert.doesNotMatch(page, /order\.subtotal\s*\+\s*order\.deliveryFee/);
    assert.doesNotMatch(page, /trackedOrder\.subtotal\s*\+\s*trackedOrder\.deliveryFee/);
  }
});

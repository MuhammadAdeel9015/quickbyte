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

test("customer progress maps only persisted backend statuses to meaningful milestones", () => {
  assert.deepEqual(customerApi.CUSTOMER_PROGRESS_STAGES, [
    "Pending", "Confirmed", "Preparing / Cooking", "Ready", "Out for Delivery", "Delivered"
  ]);
  assert.deepEqual(
    ["Pending", "Confirmed", "Ready", "Assigned", "Accepted", "Picked Up", "On the Way", "Delivered"]
      .map(customerApi.customerProgressIndex),
    [0, 2, 3, 3, 3, 4, 4, 5]
  );
  assert.equal(customerApi.customerProgressIndex("Cancelled"), -1);
  assert.equal(customerApi.customerStatusLabel("Confirmed"), "Preparing / Cooking");
  assert.equal(customerApi.customerStatusLabel("Ready"), "Ready");
  assert.equal(customerApi.customerStatusLabel("Assigned"), "Ready");
  assert.equal(customerApi.customerStatusLabel("On the Way"), "Out for Delivery");
  assert.ok(customerApi.CUSTOMER_ORDER_STATUSES.includes("Ready"));
  assert.ok(customerApi.CUSTOMER_ORDER_STATUSES.includes("Assigned"));
  assert.ok(!customerApi.CUSTOMER_ORDER_STATUSES.includes("Preparing / Cooking"));

  const readyOrder = customerApi.mapCustomerOrder({
    id: "QB-READY",
    status: "Ready",
    subtotal: 10,
    deliveryFee: 500,
    total: 510,
    items: [{ name: "Garden Bowl", quantity: 1, unitPrice: 10 }]
  });
  assert.equal(readyOrder.status, "Ready");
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
    assert.match(page, /CUSTOMER_PROGRESS_STAGES/);
    assert.match(page, /customerProgressIndex\(trackingStatus\)/);
    assert.match(page, /setInterval\(refresh,20000\)/);
    assert.match(page, /progress-steps\{grid-template-columns:repeat\(6/);
  }
});

test("both customer pages refresh current tracking and reopen an order from history", () => {
  for (const page of customerPages) {
    assert.match(page, /customerApi\.getTracking\(trackedId,accessToken\)/);
    assert.match(page, /setTrackingStatus\(tracking\.status\)/);
    assert.match(page, /setTrackedOrder\(old=>old\?\.id===trackedId\?\{\.\.\.old,status:tracking\.status\}:old\)/);
    assert.match(page, /setTrackId\(order\.id\);setTrackedOrder\(order\);setTrackingStatus\(order\.status\);setTrackedId\(order\.id\)/);
  }
});

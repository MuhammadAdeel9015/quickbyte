const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const adminOrders = require("./order-utils");

const appSource = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");

test("Admin can set a confirmed order Ready and assign it from either status", () => {
  assert.ok(adminOrders.ORDER_STATUSES.includes("Ready"));
  assert.deepEqual(adminOrders.adminStatusOptions("Confirmed"), [
    "Confirmed", "Ready", "Cancelled"
  ]);
  assert.deepEqual(adminOrders.adminStatusOptions("Ready"), ["Ready", "Cancelled"]);
  assert.match(appSource, /const canAssign = \["Confirmed", "Ready"\]\.includes\(order\.status\)/);
  assert.match(appSource, /!\["Confirmed", "Ready"\]\.includes\(status\)/);
});

test("Admin order mapping accepts the persisted Ready status", () => {
  const readyOrder = adminOrders.mapOrder({
    id: "QB-READY",
    status: "Ready",
    subtotal: 10,
    deliveryFee: 500,
    total: 510,
    items: [{ name: "Garden Bowl", quantity: 1, unitPrice: 10, lineTotal: 10 }]
  });

  assert.equal(readyOrder.status, "Ready");
});

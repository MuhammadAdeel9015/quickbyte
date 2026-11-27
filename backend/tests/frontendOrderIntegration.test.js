const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const customerApi = require("../../customer web application/customer-api");
const adminOrders = require("../../admin web application/order-utils");
const { phonePattern: backendPhonePattern } = require("../validators/common");

const createdOrder = {
  id: "c2d6d5aa-1fb6-4f82-b213-64aee2a394dd",
  status: "Pending",
  subtotal: 29,
  deliveryFee: 500,
  total: 529,
  createdAt: "2026-03-20T12:30:00.000Z",
  customerName: "Test Customer",
  deliveryAddress: "1 Market Street",
  items: [{ menuItemId: "FOOD-015", name: "Garden Bowl", quantity: 2, unitPrice: 14.5, lineTotal: 29 }]
};

test("customer authentication and checkout call authenticated backend APIs", async () => {
  const calls = [];
  const api = customerApi.createCustomerApi({
    baseUrl: "https://api.example.test/api/",
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return {
        ok: true,
        json: async () => ({
          data: url.endsWith("/orders") ? createdOrder : { token: "customer-token", user: { id: "CUS-1" } }
        })
      };
    }
  });

  await api.register({ name: "Test Customer", email: "test@example.test", phone: "+14155550199", password: "Password123" });
  await api.login({ email: "test@example.test", password: "Password123" });
  await api.createOrder({
    token: "customer-token",
    idempotencyKey: createdOrder.id,
    items: [{ menuItemId: "FOOD-015", quantity: 2, price: 0.01 }],
    deliveryAddress: "1 Market Street"
  });

  assert.equal(calls[0].url, "https://api.example.test/api/auth/customer/register");
  assert.equal(calls[1].url, "https://api.example.test/api/auth/customer/login");
  assert.equal(calls[2].url, "https://api.example.test/api/customers/orders");
  assert.equal(calls[2].options.headers.Authorization, "Bearer customer-token");
  assert.deepEqual(JSON.parse(calls[2].options.body), {
    idempotencyKey: createdOrder.id,
    items: [{ menuItemId: "FOOD-015", quantity: 2 }],
    deliveryAddress: "1 Market Street",
    paymentMethod: "Cash"
  });
});

test("failed or invalid checkout retains the cart; valid backend response clears it", async () => {
  let clearCount = 0;
  const request = { token: "customer-token", idempotencyKey: createdOrder.id, items: [], deliveryAddress: "1 Market Street" };
  await assert.rejects(
    customerApi.submitOrderAndClearCart({
      api: { createOrder: async () => { throw new Error("network unavailable"); } },
      request,
      mapOrder: customerApi.mapCustomerOrder,
      clearCart: () => { clearCount += 1; }
    }),
    /network unavailable/
  );
  await assert.rejects(
    customerApi.submitOrderAndClearCart({
      api: { createOrder: async () => ({ ...createdOrder, items: undefined }) },
      request,
      mapOrder: customerApi.mapCustomerOrder,
      clearCart: () => { clearCount += 1; }
    }),
    /invalid order/
  );
  assert.equal(clearCount, 0);

  const order = await customerApi.submitOrderAndClearCart({
    api: { createOrder: async () => createdOrder },
    request,
    mapOrder: customerApi.mapCustomerOrder,
    clearCart: () => { clearCount += 1; }
  });
  assert.equal(order.items[0].qty, 2);
  assert.equal(order.subtotal, 29);
  assert.equal(order.deliveryFee, 500);
  assert.equal(order.total, 529);
  assert.equal(clearCount, 1);
  const legacyOrder = customerApi.mapCustomerOrder({
    ...createdOrder,
    subtotal: undefined,
    deliveryFee: undefined,
    total: 29
  });
  assert.equal(legacyOrder.subtotal, 29);
  assert.equal(legacyOrder.deliveryFee, 0);
  assert.equal(legacyOrder.total, 29);
});

test("saved cart is reconciled to live menu IDs and prices without losing quantities", () => {
  const savedCart = [
    { id: "FOOD-015", name: "Old bowl name", price: 890, qty: 3 },
    { id: 1, name: "Old burger", price: 760, qty: 2 }
  ];
  const liveMenu = [
    { id: "FOOD-015", name: "Garden Avocado Bowl", price: 14.5, cat: "Healthy bowls" }
  ];

  const unverified = customerApi.markCartPricesUnverified(savedCart);
  assert.equal(unverified[0].qty, 3);
  assert.equal("price" in unverified[0], false);
  const reconciled = customerApi.reconcileCartWithMenu(unverified, liveMenu);

  assert.equal(reconciled[0].name, "Garden Avocado Bowl");
  assert.equal(reconciled[0].price, 14.5);
  assert.equal(reconciled[0].qty, 3);
  assert.equal(reconciled[0].priceVerified, true);
  assert.equal(reconciled[0].unavailable, false);
  assert.equal(reconciled[1].name, "Old burger");
  assert.equal(reconciled[1].qty, 2);
  assert.equal(reconciled[1].unavailable, true);
  assert.equal(reconciled[1].priceVerified, false);
  assert.equal("price" in reconciled[1], false);
  assert.equal(customerApi.canCheckoutCart(reconciled, true), false);
  assert.equal(customerApi.canCheckoutCart([reconciled[0]], true), true);
  assert.equal(customerApi.canCheckoutCart([reconciled[0]], false), false);
});

test("Customer phone pattern accepts backend-supported formatting", () => {
  const phonePattern = new RegExp(`^(?:${customerApi.CUSTOMER_PHONE_PATTERN})$`);
  const examples = [
    "+1 (415) 555-0182",
    "415-555-0182",
    "+1 415 555 0182",
    "4155550182",
    "415-ABC-0182",
    "12-34"
  ];

  for (const phone of examples) {
    assert.equal(phonePattern.test(phone), backendPhonePattern.test(phone), phone);
  }
});

test("Customer pages stay identical and use the Admin API base URL", () => {
  const repositoryRoot = path.resolve(__dirname, "..", "..");
  const customerPage = fs.readFileSync(path.join(repositoryRoot, "customer web application", "index.html"), "utf8");
  const duplicateCustomerPage = fs.readFileSync(path.join(repositoryRoot, "customer web application", "customer web.html"), "utf8");
  const adminPage = fs.readFileSync(path.join(repositoryRoot, "admin web application", "index.html"), "utf8");
  const adminApp = fs.readFileSync(path.join(repositoryRoot, "admin web application", "app.js"), "utf8");
  const riderApi = fs.readFileSync(path.join(repositoryRoot, "rider_application1", "lib", "rider_api_service.dart"), "utf8");
  const riderOrders = fs.readFileSync(path.join(repositoryRoot, "rider_application1", "lib", "order_page.dart"), "utf8");
  const riderDashboard = fs.readFileSync(path.join(repositoryRoot, "rider_application1", "lib", "rider_dashboard.dart"), "utf8");
  const apiBase = (html) => html.match(/<meta name="quickbite-api-base-url" content="([^"]+)"/)?.[1];

  assert.equal(customerPage, duplicateCustomerPage);
  assert.ok(apiBase(customerPage));
  assert.equal(apiBase(customerPage), apiBase(adminPage));
  assert.match(customerPage, /pattern=\{QuickBiteCustomerApi\.CUSTOMER_PHONE_PATTERN\}/);
  assert.match(customerPage, /QuickBiteCustomerApi\.formatCurrency\(value\)/);
  for (const page of [customerPage, duplicateCustomerPage]) {
    assert.match(page, /QuickBiteCustomerApi\.estimateCartTotals\(cart\)/);
  }
  assert.deepEqual(customerApi.estimateCartTotals([]), {
    subtotal: 0,
    deliveryFee: 0,
    total: 0
  });
  assert.deepEqual(customerApi.estimateCartTotals([
    { priceVerified: true, unavailable: false, price: 29, qty: 1 }
  ]), {
    subtotal: 29,
    deliveryFee: 500,
    total: 529
  });
  assert.deepEqual(customerApi.estimateCartTotals([
    { priceVerified: true, unavailable: true, price: 29, qty: 1 }
  ]), {
    subtotal: 0,
    deliveryFee: 0,
    total: 0
  });
  assert.match(customerPage, /function renderOrderBreakdown\(order\)[\s\S]*?money\(order\.total\)/);
  assert.doesNotMatch(customerPage, /money\((?:trackedOrder|order)\.total\+deliveryFee\)/);
  assert.match(adminApp, /Food subtotal/);
  assert.match(adminApp, /Delivery fee/);
  assert.match(adminApp, /Grand total/);
  assert.match(adminApp, /money\(order\.subtotal\)/);
  assert.match(adminApp, /money\(order\.deliveryFee\)/);
  assert.match(riderApi, /amount: _number\(order\['total'\], 'order total'\)/);
  assert.match(riderOrders, /Cash to collect/);
  assert.match(riderOrders, /order\.amount\.toStringAsFixed\(2\)/);
  assert.match(riderDashboard, /Cash to collect/);
  assert.match(adminPage, /<script src="order-utils\.js"><\/script>\s*<script src="app\.js"><\/script>/);
  assert.match(adminApp, /QuickBiteAdminOrders\.formatCurrency\(value\)/);
});

test("Customer and Admin format PKR consistently without changing numeric amounts", () => {
  const amounts = [0, 14.5, 1234.5, 9876543.21];
  const originalAmounts = [...amounts];

  amounts.forEach((amount) => {
    const customerValue = customerApi.formatCurrency(amount);
    const adminValue = adminOrders.formatCurrency(amount);
    assert.equal(customerValue, adminValue);
    assert.match(customerValue, /^Rs\.\s/);
    assert.doesNotMatch(customerValue, /\$/);
    assert.equal(Number(customerValue.replace(/^Rs\.\s*/, "").replace(/[,\s]/g, "")), amount);
  });

  assert.deepEqual(amounts, originalAmounts);
});

test("admin maps backend fields and exposes only supported status transitions", () => {
  const order = adminOrders.mapOrder(createdOrder);
  assert.equal(order.customer, "Test Customer");
  assert.equal(order.subtotal, 29);
  assert.equal(order.deliveryFee, 500);
  assert.equal(order.total, 529);
  const legacyOrder = adminOrders.mapOrder({
    ...createdOrder,
    subtotal: undefined,
    deliveryFee: undefined,
    total: 29
  });
  assert.equal(legacyOrder.subtotal, 29);
  assert.equal(legacyOrder.deliveryFee, 0);
  assert.equal(legacyOrder.total, 29);
  assert.equal(order.items[0].quantity, 2);
  assert.equal(order.items[0].lineTotal, 29);
  assert.deepEqual(adminOrders.adminStatusOptions("Pending"), ["Pending", "Confirmed", "Cancelled"]);
  assert.deepEqual(adminOrders.adminStatusOptions("Confirmed"), ["Confirmed", "Cancelled"]);
  assert.deepEqual(adminOrders.adminStatusOptions("On the Way"), ["On the Way"]);
  assert.ok(adminOrders.ORDER_STATUSES.includes("Delivered"));
  assert.ok(adminOrders.ORDER_STATUSES.includes("Cancelled"));
  assert.equal(adminOrders.mapRider({ id: "RID-1", active: true, availability: "Available" }).status, "Active");
  assert.equal(adminOrders.mapRider({ id: "RID-2", active: false }).availability, "Off duty");
});

test("legacy demo order notifications are removed from saved Admin state", () => {
  const notifications = [
    { id: "NTF-04", title: "New order received", message: "Order QB-2841 is ready." },
    { id: "NTF-05", title: "Low stock", message: "Inventory is low." }
  ];

  assert.deepEqual(adminOrders.removeDemoOrderNotifications(notifications), [notifications[1]]);
});

const { beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const request = require("supertest");
const { createApp } = require("../app");

let app;
let api;
let adminPassword;

beforeEach(async () => {
  app = createApp();
  api = request(app);
  adminPassword = crypto.randomBytes(24).toString("base64url");
  app.locals.repository.updateUser("ADM-001", {
    passwordHash: await bcrypt.hash(adminPassword, 10),
    active: true
  });
});

async function login(path, identifier, password) {
  const credentials = path === "admin/login"
    ? { username: identifier, password }
    : { email: identifier, password };
  const response = await api.post(`/api/auth/${path}`).send(credentials);
  assert.equal(response.status, 200);
  return response.body.data.token;
}

async function loginAdmin() {
  return login("admin/login", "LOCAL-TEST-ADMIN", adminPassword);
}

async function createOrder(customerToken, quantity = 2) {
  const response = await api.post("/api/customers/orders")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({ idempotencyKey: crypto.randomUUID(), items: [{ menuItemId: "FOOD-015", quantity }], deliveryAddress: "1 Market Street" });
  assert.equal(response.status, 201);
  return response.body.data;
}

function addRecipe({ stock = 24, required = 2 } = {}) {
  const repository = app.locals.repository;
  repository.state.menuItemIngredients.push({
    menuItemId: "FOOD-015",
    inventoryItemId: "ING-021",
    quantityRequired: required
  });
  repository.state.inventory.find((item) => item.id === "ING-021").quantity = stock;
}

test("order confirmation deducts recipe stock and records one transaction per ingredient", async () => {
  addRecipe();
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const adminToken = await loginAdmin();
  const order = await createOrder(customerToken, 3);

  assert.equal(order.subtotal, 43.5);
  assert.equal(order.deliveryFee, 500);
  assert.equal(order.total, 543.5);
  assert.equal(order.items[0].lineTotal, 43.5);

  const confirmed = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" });

  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.data.status, "Confirmed");
  assert.equal(app.locals.repository.state.inventory.find((item) => item.id === "ING-021").quantity, 18);
  assert.equal(app.locals.repository.state.inventoryTransactions.length, 1);
  assert.deepEqual(app.locals.repository.state.inventoryTransactions[0], {
    inventoryItemId: "ING-021",
    quantityChange: -6,
    quantityAfter: 18,
    reason: "order_confirmation",
    referenceOrderId: order.id,
    actorUserId: "ADM-001",
    createdAt: app.locals.repository.state.inventoryTransactions[0].createdAt
  });
});

test("retrying the same confirmation is idempotent and does not append another history row", async () => {
  addRecipe({ stock: 12, required: 2 });
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const adminToken = await loginAdmin();
  const order = await createOrder(customerToken, 2);
  assert.equal(order.subtotal, 29);
  assert.equal(order.deliveryFee, 500);
  assert.equal(order.total, 529);

  const first = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" });
  const retry = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" });

  assert.equal(first.status, 200);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.data.status, "Confirmed");
  assert.equal(app.locals.repository.state.inventory.find((item) => item.id === "ING-021").quantity, 8);
  assert.equal(app.locals.repository.state.inventoryTransactions.length, 1);
  assert.equal(retry.body.data.statusHistory.filter((entry) => entry.status === "Confirmed").length, 1);
});

test("insufficient inventory leaves order, history, stock, and transaction log unchanged", async () => {
  addRecipe({ stock: 3, required: 2 });
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const adminToken = await loginAdmin();
  const order = await createOrder(customerToken, 2);

  const response = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" });

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "INSUFFICIENT_STOCK");
  const storedOrder = await app.locals.repository.getOrder(order.id);
  assert.equal(storedOrder.status, "Pending");
  assert.deepEqual(storedOrder.statusHistory.map((entry) => entry.status), ["Pending"]);
  assert.equal(app.locals.repository.state.inventory.find((item) => item.id === "ING-021").quantity, 3);
  assert.equal(app.locals.repository.state.inventoryTransactions.length, 0);
});

test("insufficient stock on a later recipe line rolls back every earlier stock deduction", async () => {
  const repository = app.locals.repository;
  repository.state.menuItemIngredients.push(
    { menuItemId: "FOOD-015", inventoryItemId: "ING-019", quantityRequired: 1 },
    { menuItemId: "FOOD-015", inventoryItemId: "ING-021", quantityRequired: 2 }
  );
  repository.state.inventory.find((item) => item.id === "ING-019").quantity = 20;
  repository.state.inventory.find((item) => item.id === "ING-021").quantity = 3;
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const adminToken = await loginAdmin();
  const order = await createOrder(customerToken, 2);

  const response = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" });

  assert.equal(response.status, 409);
  assert.equal(repository.state.inventory.find((item) => item.id === "ING-019").quantity, 20);
  assert.equal(repository.state.inventory.find((item) => item.id === "ING-021").quantity, 3);
  assert.equal(repository.state.inventoryTransactions.length, 0);
  assert.equal((await repository.getOrder(order.id)).status, "Pending");
});

test("order creation failure does not persist an order and status-write failure does not alter stock", async () => {
  addRecipe({ stock: 20, required: 2 });
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const adminToken = await loginAdmin();
  const repository = app.locals.repository;

  const createOrderOriginal = repository.createOrder.bind(repository);
  const originalError = console.error;
  console.error = () => {};
  repository.createOrder = () => { throw new Error("simulated atomic create failure"); };
  const failedCreation = await api.post("/api/customers/orders")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({ idempotencyKey: crypto.randomUUID(), items: [{ menuItemId: "FOOD-015", quantity: 1 }], deliveryAddress: "1 Market Street" });
  repository.createOrder = createOrderOriginal;

  assert.equal(failedCreation.status, 500);
  assert.equal(repository.state.orders.length, 0);

  const order = await createOrder(customerToken, 1);
  const updateOriginal = repository.updateOrder.bind(repository);
  repository.updateOrder = () => { throw new Error("simulated atomic status failure"); };
  const failedConfirmation = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" });
  repository.updateOrder = updateOriginal;
  console.error = originalError;

  assert.equal(failedConfirmation.status, 500);
  assert.equal((await repository.getOrder(order.id)).status, "Pending");
  assert.equal(repository.state.inventory.find((item) => item.id === "ING-021").quantity, 20);
  assert.equal(repository.state.inventoryTransactions.length, 0);
});

test("orders reject content edits after confirmation and cannot be reassigned to another rider", async () => {
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const adminToken = await loginAdmin();
  const order = await createOrder(customerToken, 1);

  assert.equal((await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" })).status, 200);
  const assigned = await api.post(`/api/admin/orders/${order.id}/assign`)
    .set("Authorization", `Bearer ${adminToken}`).send({ riderId: "RID-208" });
  assert.equal(assigned.status, 200);

  await assert.rejects(repositoryOrderUpdate(order.id), (error) =>
    error.code === "ORDER_PREPARATION_STARTED");
  await assert.rejects(repositoryAmountUpdate(order.id), (error) =>
    error.code === "ORDER_PREPARATION_STARTED");
  await assert.rejects(repositoryRiderReassignment(order.id), (error) =>
    error.code === "RIDER_ALREADY_ASSIGNED");

  async function repositoryOrderUpdate(orderId) {
    return app.locals.repository.updateOrder(orderId, { deliveryAddress: "2 Market Street" });
  }
  async function repositoryAmountUpdate(orderId) {
    return app.locals.repository.updateOrder(orderId, { subtotal: 1, deliveryFee: 500, total: 501 });
  }
  async function repositoryRiderReassignment(orderId) {
    return app.locals.repository.updateOrder(orderId, { riderId: "RID-207" });
  }
});

test("Admin and Rider status transitions refresh in Customer tracking and history", async () => {
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const adminToken = await loginAdmin();
  const rider = await api.post("/api/admin/riders").set("Authorization", `Bearer ${adminToken}`).send({
    name: "Order Flow Rider",
    email: "order.flow.rider@quickbite.test",
    phone: "+923001234570",
    vehicle: "Bicycle",
    password: "OrderFlowRider123"
  });
  assert.equal(rider.status, 201);
  const order = await createOrder(customerToken, 1);
  const expectedHistory = ["Pending"];
  const assertCustomerOrderStatus = async (expectedStatus) => {
    const [orders, detail, tracking] = await Promise.all([
      api.get("/api/customers/orders").set("Authorization", `Bearer ${customerToken}`),
      api.get(`/api/customers/orders/${order.id}`).set("Authorization", `Bearer ${customerToken}`),
      api.get(`/api/customers/orders/${order.id}/tracking`).set("Authorization", `Bearer ${customerToken}`)
    ]);

    assert.equal(orders.status, 200);
    assert.equal(detail.status, 200);
    assert.equal(tracking.status, 200);
    assert.equal(orders.body.data[0].status, expectedStatus);
    assert.equal(detail.body.data.status, expectedStatus);
    assert.equal(tracking.body.data.status, expectedStatus);
    assert.deepEqual(orders.body.data[0].statusHistory.map((entry) => entry.status), expectedHistory);
    assert.deepEqual(detail.body.data.statusHistory.map((entry) => entry.status), expectedHistory);
    assert.deepEqual(tracking.body.data.statusHistory.map((entry) => entry.status), expectedHistory);
  };

  const confirmed = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Confirmed" });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.data.status, "Confirmed");
  expectedHistory.push("Confirmed");
  await assertCustomerOrderStatus("Confirmed");

  const ready = await api.patch(`/api/admin/orders/${order.id}/status`)
    .set("Authorization", `Bearer ${adminToken}`).send({ status: "Ready" });
  assert.equal(ready.status, 200);
  assert.equal(ready.body.data.status, "Ready");
  expectedHistory.push("Ready");
  await assertCustomerOrderStatus("Ready");

  const assigned = await api.post(`/api/admin/orders/${order.id}/assign`)
    .set("Authorization", `Bearer ${adminToken}`).send({ riderId: rider.body.data.id });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.data.status, "Assigned");
  expectedHistory.push("Assigned");
  await assertCustomerOrderStatus("Assigned");

  const riderLogin = await api.post("/api/auth/rider/login").send({
    email: "order.flow.rider@quickbite.test",
    password: "OrderFlowRider123"
  });
  const riderToken = riderLogin.body.data.token;
  const riderNotifications = await api.get("/api/rider/notifications")
    .set("Authorization", `Bearer ${riderToken}`);
  assert.equal(riderNotifications.body.data[0].title, "Delivery assigned");
  assert.match(riderNotifications.body.data[0].message, new RegExp(order.id));
  const accepted = await api.post(`/api/rider/orders/${order.id}/accept`)
    .set("Authorization", `Bearer ${riderToken}`);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.status, "Accepted");
  expectedHistory.push("Accepted");
  await assertCustomerOrderStatus("Accepted");

  for (const status of ["Picked Up", "On the Way", "Delivered"]) {
    const updated = await api.patch(`/api/rider/orders/${order.id}/status`)
      .set("Authorization", `Bearer ${riderToken}`).send({ status });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.status, status);
    expectedHistory.push(status);
    await assertCustomerOrderStatus(status);
  }

  const customerOrders = await api.get("/api/customers/orders").set("Authorization", `Bearer ${customerToken}`);
  assert.equal(customerOrders.body.data[0].status, "Delivered");
  assert.deepEqual(customerOrders.body.data[0].statusHistory.map((entry) => entry.status), expectedHistory);
  const tracking = await api.get(`/api/customers/orders/${order.id}/tracking`)
    .set("Authorization", `Bearer ${customerToken}`);
  assert.equal(tracking.body.data.status, "Delivered");
  assert.deepEqual(tracking.body.data.statusHistory.map((entry) => entry.status), expectedHistory);
  const adminOrders = await api.get("/api/admin/orders").set("Authorization", `Bearer ${adminToken}`);
  assert.equal(adminOrders.body.data.find((item) => item.id === order.id).status, "Delivered");
});

const { beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const request = require("supertest");
const { createApp } = require("../app");
const { periodBounds } = require("../utils/date");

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

async function makeOrder(token, menuItemId = "FOOD-015", idempotencyKey = crypto.randomUUID()) {
  const response = await api.post("/api/customers/orders")
    .set("Authorization", `Bearer ${token}`)
    .send({ idempotencyKey, items: [{ menuItemId, quantity: 2 }], deliveryAddress: "1 Market Street, San Francisco", paymentMethod: "Cash" });
  assert.equal(response.status, 201);
  return response.body.data;
}

test("admin login rejects an incorrect password and protects admin routes", async () => {
  const service = app.locals.services.authService;
  const password = crypto.randomBytes(24).toString("base64url");
  await service.provisionAdmin({ name: "API Test Admin", username: "api-admin", password });

  const incorrect = await api.post("/api/auth/admin/login")
    .send({ username: "api-admin", password: `${password}-wrong` });
  assert.equal(incorrect.status, 401);

  const correct = await api.post("/api/auth/admin/login")
    .send({ username: "API-ADMIN", password });
  assert.equal(correct.status, 200);
  assert.equal(correct.body.data.user.role, "admin");
  assert.equal(correct.body.data.user.username, "api-admin");
  assert.equal("passwordHash" in correct.body.data.user, false);
  assert.equal((await api.get("/api/admin/dashboard")).status, 401);
  assert.equal((await api.get("/api/admin/dashboard")
    .set("Authorization", `Bearer ${correct.body.data.token}`)).status, 200);
});

test("health, customer registration, password login, and protected routes", async () => {
  assert.equal((await api.get("/health")).body.status, "ok");
    const registration = await api.post("/api/auth/customer/register").send({
      name: "Test Customer", email: "test.customer@email.test", phone: "+14155550199", password: "Password123"
    });
    assert.equal(registration.status, 201);
  const token = registration.body.data.token;
  assert.ok(token);
    assert.doesNotMatch(JSON.stringify(registration.body), /password(?:_hash|Hash)/i);
  assert.equal((await api.get("/api/customers/me").set("Authorization", `Bearer ${token}`)).status, 200);
  assert.equal((await api.get("/api/auth/me").set("Authorization", `Bearer ${token}`)).body.data.email, "test.customer@email.test");
  assert.equal((await api.post("/api/auth/logout").set("Authorization", `Bearer ${token}`).send({})).status, 200);
  assert.equal((await api.get("/api/customers/me")).status, 401);
  const admin = await loginAdmin();
  assert.equal((await api.post("/api/admin/customers")
    .set("Authorization", `Bearer ${admin}`)
    .send({})).status, 400);
  assert.equal((await api.post("/api/auth/rider/login").send({ email: "olivia.bennett@email.test", password: "CustomerDemo123" })).status, 401);
  assert.equal((await api.post("/api/auth/customer/register").send({ name: "x", email: "bad", password: "short", phone: "" })).status, 400);
});

test("support chat persists messages, isolates customers, and tracks unread replies", async () => {
  const firstCustomer = await api.post("/api/auth/customer/register").send({
    name: "Chat Customer One", email: "chat.one@email.test", phone: "+14155550191", password: "Password123"
  });
  const secondCustomer = await api.post("/api/auth/customer/register").send({
    name: "Chat Customer Two", email: "chat.two@email.test", phone: "+14155550192", password: "Password123"
  });
  const firstToken = firstCustomer.body.data.token;
  const secondToken = secondCustomer.body.data.token;
  const adminToken = await loginAdmin();
  const managerToken = await login("admin/login", "chloe.n", "ManagerDemo123");

  const sent = await api.post("/api/customers/support/messages")
    .set("Authorization", `Bearer ${firstToken}`)
    .send({ message: "Can you help with my order?" });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.data.senderRole, "customer");
  assert.equal(sent.body.data.senderId, firstCustomer.body.data.user.id);
  assert.equal(app.locals.repository.state.supportMessages.length, 1);

  assert.equal((await api.get("/api/customers/support/messages")
    .set("Authorization", `Bearer ${secondToken}`)).body.data.length, 0);
  assert.equal((await api.post("/api/customers/support/messages")
    .set("Authorization", `Bearer ${firstToken}`)
    .send({ message: "  " })).status, 400);
  assert.equal((await api.post("/api/customers/support/messages")
    .set("Authorization", `Bearer ${firstToken}`)
    .send({ message: "Hello", customerId: secondCustomer.body.data.user.id })).status, 400);

  const inbox = await api.get("/api/admin/support/conversations")
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(inbox.status, 200);
  assert.equal(inbox.body.data[0].customerId, firstCustomer.body.data.user.id);
  assert.equal(inbox.body.data[0].unreadCount, 1);
  assert.equal((await api.get("/api/admin/support/conversations")
    .set("Authorization", `Bearer ${managerToken}`)).status, 200);

  const adminMessages = await api.get(`/api/admin/support/conversations/${firstCustomer.body.data.user.id}/messages`)
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(adminMessages.status, 200);
  assert.equal(adminMessages.body.data[0].body, "Can you help with my order?");
  assert.ok(app.locals.repository.state.supportMessages[0].readAt);

  const reply = await api.post(`/api/admin/support/conversations/${firstCustomer.body.data.user.id}/messages`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ message: "We are checking that for you." });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.data.senderRole, "admin");
  assert.equal((await api.get("/api/customers/support/messages")
    .set("Authorization", `Bearer ${firstToken}`)).body.data.length, 2);
  assert.equal((await api.get("/api/customers/support/messages")
    .set("Authorization", `Bearer ${secondToken}`)).body.data.length, 0);

  assert.equal((await api.get("/api/customers/support/messages")).status, 401);
  assert.equal((await api.get("/api/admin/support/conversations")
    .set("Authorization", `Bearer ${firstToken}`)).status, 403);
  const riderToken = await login("rider/login", "daniel.brooks@quickbite.test", "RiderDemo123");
  assert.equal((await api.get("/api/admin/support/conversations")
    .set("Authorization", `Bearer ${riderToken}`)).status, 403);
  const staff = await api.post("/api/admin/employees")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      name: "Support Test Staff",
      email: "support.staff@email.test",
      phone: "+14155550193",
      jobTitle: "Cashier",
      accessRole: "Staff",
      password: "Password123"
    });
  assert.equal(staff.status, 201);
  const staffToken = await login("admin/login", staff.body.data.username, "Password123");
  assert.equal((await api.get("/api/admin/support/conversations")
    .set("Authorization", `Bearer ${staffToken}`)).status, 403);
});

test("support message reads only mark fetched messages and skip empty fetches", async () => {
  const customer = await api.post("/api/auth/customer/register").send({
    name: "Read Race Customer", email: "read.race@email.test", phone: "+14155550195", password: "Password123"
  });
  const customerId = customer.body.data.user.id;
  const customerToken = customer.body.data.token;
  const adminToken = await loginAdmin();
  const initialMessage = await api.post("/api/customers/support/messages")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({ message: "Initial message" });
  const repository = app.locals.repository;
  const originalMarkSupportMessagesRead = repository.markSupportMessagesRead;
  const markCalls = [];
  let lateMessage;

  repository.markSupportMessagesRead = function (id, senderRole, messageIds) {
    markCalls.push({ customerId: id, senderRole, messageIds: [...messageIds] });
    if (id === customerId) {
      lateMessage = this.createSupportMessage({
        customerId,
        senderId: customerId,
        senderRole: "customer",
        body: "Arrived after the message fetch"
      });
    }
    return originalMarkSupportMessagesRead.call(this, id, senderRole, messageIds);
  };

  let fetchedMessages;
  let emptyCustomer;
  let emptyFetchMessages;
  try {
    fetchedMessages = await api.get(`/api/admin/support/conversations/${customerId}/messages`)
      .set("Authorization", `Bearer ${adminToken}`);
    emptyCustomer = await api.post("/api/auth/customer/register").send({
      name: "Empty Chat Customer", email: "empty.chat@email.test", phone: "+14155550196", password: "Password123"
    });
    emptyFetchMessages = await api.get(`/api/admin/support/conversations/${emptyCustomer.body.data.user.id}/messages`)
      .set("Authorization", `Bearer ${adminToken}`);
  } finally {
    repository.markSupportMessagesRead = originalMarkSupportMessagesRead;
  }

  assert.equal(fetchedMessages.status, 200);
  assert.deepEqual(fetchedMessages.body.data.map((message) => message.id), [initialMessage.body.data.id]);
  assert.ok(repository.state.supportMessages.find((message) => message.id === initialMessage.body.data.id).readAt);
  assert.equal(lateMessage.readAt, null);
  assert.deepEqual(markCalls, [{
    customerId,
    senderRole: "customer",
    messageIds: [initialMessage.body.data.id]
  }]);
  assert.equal(emptyFetchMessages.status, 200);
  assert.deepEqual(emptyFetchMessages.body.data, []);
  assert.equal(markCalls.length, 1);
});

test("support message cursors return timestamp ties and newer messages without older history", async () => {
  const customer = await api.post("/api/auth/customer/register").send({
    name: "Cursor Chat Customer", email: "cursor.chat@email.test", phone: "+14155550194", password: "Password123"
  });
  const customerToken = customer.body.data.token;
  const first = await api.post("/api/customers/support/messages")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({ message: "Earlier message" });
  const second = await api.post("/api/customers/support/messages")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({ message: "Cursor message one" });
  const third = await api.post("/api/customers/support/messages")
    .set("Authorization", `Bearer ${customerToken}`)
    .send({ message: "Cursor message two" });
  const messages = app.locals.repository.state.supportMessages;
  const cursor = "2026-01-02T10:00:00.000Z";
  messages.find((message) => message.id === first.body.data.id).createdAt = "2026-01-01T10:00:00.000Z";
  messages.find((message) => message.id === second.body.data.id).createdAt = cursor;
  messages.find((message) => message.id === third.body.data.id).createdAt = cursor;

  const adminToken = await loginAdmin();
  const reply = await api.post(`/api/admin/support/conversations/${customer.body.data.user.id}/messages`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ message: "New reply" });
  const response = await api.get(`/api/customers/support/messages?after=${encodeURIComponent(cursor)}`)
    .set("Authorization", `Bearer ${customerToken}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.map((message) => message.id), [
    second.body.data.id,
    third.body.data.id,
    reply.body.data.id
  ]);
  assert.equal((await api.get("/api/customers/support/messages?after=not-a-timestamp")
    .set("Authorization", `Bearer ${customerToken}`)).status, 400);
});

test("weekly and monthly report windows have exact calendar boundaries", () => {
  const sunday = new Date(2024, 5, 9, 12, 0, 0);
  const week = periodBounds("week", sunday);
  assert.equal(week.start.getDate(), 3);
  assert.equal(week.start.getHours(), 0);
  assert.equal(week.end.getDate(), 9);
  assert.equal(week.end.getHours(), 23);
  const month = periodBounds("month", new Date(2024, 1, 15, 12, 0, 0));
  assert.equal(month.start.getDate(), 1);
  assert.equal(month.end.getDate(), 29);
  assert.equal(periodBounds("year"), null);
});

test("menu retrieval and endpoint role authorization", async () => {
  const menu = await api.get("/api/menu?category=Healthy%20bowls&available=true");
  assert.equal(menu.status, 200);
  assert.equal(menu.body.data.length, 1);
  const customer = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  assert.equal((await api.get("/api/admin/dashboard").set("Authorization", `Bearer ${customer}`)).status, 403);
  const manager = await login("admin/login", "CHLOE.N", "ManagerDemo123");
  assert.equal((await api.get("/api/admin/dashboard").set("Authorization", `Bearer ${manager}`)).status, 200);
  assert.equal((await api.get("/api/admin/roles").set("Authorization", `Bearer ${manager}`)).status, 403);
  const admin = await loginAdmin();
  const roles = await api.get("/api/admin/roles").set("Authorization", `Bearer ${admin}`);
  assert.equal(roles.status, 200);
  assert.deepEqual(roles.body.data.map((role) => role.name), ["Super Admin", "Manager", "Staff"]);
});

test("rider notifications are restricted to the authenticated rider and broadcasts", async () => {
  const riderToken = await login("rider/login", "daniel.brooks@quickbite.test", "RiderDemo123");
  const otherRiderToken = await login("rider/login", "sofia.garcia@quickbite.test", "RiderDemo123");
  const customerToken = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const repository = app.locals.repository;
  repository.createNotification({
    id: "NTF-BROADCAST",
    title: "Broadcast",
    message: "Visible to all riders.",
    read: false,
    recipientUserId: null,
    createdByUserId: "ADM-001",
    createdAt: "2026-01-03T00:00:00.000Z"
  });
  repository.createNotification({
    id: "NTF-RIDER-208",
    title: "Private",
    message: "Visible to this rider.",
    read: false,
    recipientUserId: "RID-208",
    createdByUserId: "ADM-001",
    createdAt: "2026-01-02T00:00:00.000Z"
  });
  repository.createNotification({
    id: "NTF-RIDER-207",
    title: "Private",
    message: "Visible to another rider.",
    read: false,
    recipientUserId: "RID-207",
    createdByUserId: "ADM-001",
    createdAt: "2026-01-01T00:00:00.000Z"
  });

  assert.equal((await api.get("/api/rider/notifications")).status, 401);
  assert.equal((await api.get("/api/rider/notifications")
    .set("Authorization", `Bearer ${customerToken}`)).status, 403);

  const response = await api.get("/api/rider/notifications?recipientUserId=RID-207")
    .set("Authorization", `Bearer ${riderToken}`);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.map((item) => item.id), ["NTF-001", "NTF-BROADCAST", "NTF-RIDER-208"]);
  assert.equal(response.body.data[0].read, false);
  assert.equal(response.body.data[0].recipientUserId, undefined);
  assert.equal(response.body.data[0].createdByUserId, undefined);

  const otherRiderResponse = await api.get("/api/rider/notifications")
    .set("Authorization", `Bearer ${otherRiderToken}`);
  assert.deepEqual(otherRiderResponse.body.data.map((item) => item.id), ["NTF-001", "NTF-BROADCAST", "NTF-RIDER-207"]);
});

test("order ownership, confirmation, rider assignment constraints, delivery workflow, and reports", async () => {
  const customer = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const otherRegistration = await api.post("/api/auth/customer/register").send({
    name: "Second Customer", email: "second.customer@email.test", phone: "+14155550198", password: "Password123"
  });
  const other = otherRegistration.body.data.token;
  const admin = await loginAdmin();
  const order = await makeOrder(customer);
  assert.equal(order.subtotal, 29);
  assert.equal(order.deliveryFee, 500);
  assert.equal(order.total, 529);
  assert.equal((await api.get(`/api/customers/orders/${order.id}`).set("Authorization", `Bearer ${other}`)).status, 403);
  const listed = await api.get("/api/admin/orders").set("Authorization", `Bearer ${admin}`);
  assert.equal(listed.status, 200);
  assert.ok(listed.body.data.some((item) => item.id === order.id && item.status === "Pending"));
  assert.equal((await api.get("/api/admin/orders").set("Authorization", `Bearer ${customer}`)).status, 403);

  const confirm = await api.patch(`/api/admin/orders/${order.id}/status`).set("Authorization", `Bearer ${admin}`).send({ status: "Confirmed" });
  assert.equal(confirm.body.data.status, "Confirmed");
  const assigned = await api.post(`/api/admin/orders/${order.id}/assign`).set("Authorization", `Bearer ${admin}`).send({ riderId: "RID-208" });
  assert.equal(assigned.body.data.status, "Assigned");
  assert.equal((await api.patch("/api/admin/riders/RID-208").set("Authorization", `Bearer ${admin}`).send({ availability: "Available" })).status, 409);
  assert.equal((await api.get("/api/admin/dashboard").set("Authorization", `Bearer ${admin}`)).body.data.availableRiders, 1);
  const otherRider = await login("rider/login", "sofia.garcia@quickbite.test", "RiderDemo123");
  assert.equal((await api.post(`/api/rider/orders/${order.id}/accept`).set("Authorization", `Bearer ${otherRider}`)).status, 403);
  const assignedRider = await login("rider/login", "daniel.brooks@quickbite.test", "RiderDemo123");
  assert.equal((await api.patch("/api/rider/availability").set("Authorization", `Bearer ${assignedRider}`).send({ availability: "Available" })).status, 409);

  const secondOrder = await makeOrder(customer, "FOOD-014");
  await api.patch(`/api/admin/orders/${secondOrder.id}/status`).set("Authorization", `Bearer ${admin}`).send({ status: "Confirmed" });
  const busyAssignment = await api.post(`/api/admin/orders/${secondOrder.id}/assign`).set("Authorization", `Bearer ${admin}`).send({ riderId: "RID-208" });
  assert.equal(busyAssignment.status, 409);

  await api.patch("/api/admin/riders/RID-207").set("Authorization", `Bearer ${admin}`).send({ availability: "Off duty" });
  const unavailableAssignment = await api.post(`/api/admin/orders/${secondOrder.id}/assign`).set("Authorization", `Bearer ${admin}`).send({ riderId: "RID-207" });
  assert.equal(unavailableAssignment.status, 409);

  const rider = await login("rider/login", "daniel.brooks@quickbite.test", "RiderDemo123");
  const activeEarnings = await api.get("/api/rider/earnings").set("Authorization", `Bearer ${rider}`);
  assert.equal(activeEarnings.body.data.cashToCollect, order.total);
  assert.equal((await api.post(`/api/rider/orders/${order.id}/accept`).set("Authorization", `Bearer ${rider}`)).body.data.status, "Accepted");
  for (const status of ["Picked Up", "On the Way", "Delivered"]) {
    const response = await api.patch(`/api/rider/orders/${order.id}/status`).set("Authorization", `Bearer ${rider}`).send({ status });
    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, status);
  }
  const completedEarnings = await api.get("/api/rider/earnings").set("Authorization", `Bearer ${rider}`);
  assert.equal(completedEarnings.body.data.today.earnings, 2.9);
  const riders = (await api.get("/api/admin/riders").set("Authorization", `Bearer ${admin}`)).body.data;
  assert.equal(riders.find((item) => item.id === "RID-208").availability, "Available");
  assert.equal((await api.get(`/api/customers/orders/${order.id}/tracking`).set("Authorization", `Bearer ${customer}`)).body.data.status, "Delivered");

  for (const period of ["day", "week", "month"]) {
    const report = await api.get(`/api/admin/reports/sales?period=${period}`).set("Authorization", `Bearer ${admin}`);
    assert.equal(report.status, 200);
    assert.equal(report.body.data.ordersCount, 2);
    assert.equal(report.body.data.revenue, 1061);
    assert.ok(report.body.data.bestSellers.some((item) => item.menuItemId === "FOOD-015" && item.quantity === 2));
  }
  assert.equal((await api.get("/api/admin/reports/sales?period=year").set("Authorization", `Bearer ${admin}`)).status, 400);
});

test("customer order retries with the same idempotency key return one order", async () => {
  const customer = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const key = crypto.randomUUID();
  const body = {
    idempotencyKey: key,
    items: [{ menuItemId: "FOOD-015", quantity: 2, price: 0.01 }],
    deliveryAddress: "1 Market Street, San Francisco",
    paymentMethod: "Cash",
    subtotal: 0.02,
    deliveryFee: 0.01,
    total: 0.03
  };
  const requests = await Promise.all([1, 2].map(() =>
    api.post("/api/customers/orders").set("Authorization", `Bearer ${customer}`).send(body)));

  assert.deepEqual(requests.map((response) => response.status), [201, 201]);
  assert.equal(requests[0].body.data.id, requests[1].body.data.id);
  assert.equal(requests[0].body.data.items[0].unitPrice, 14.5);
  assert.equal(requests[0].body.data.subtotal, 29);
  assert.equal(requests[0].body.data.deliveryFee, 500);
  assert.equal(requests[0].body.data.total, 529);
  assert.equal(requests[1].body.data.total, 529);
  assert.equal(app.locals.repository.state.orders.length, 1);
});

test("customer retry returns the original order after its menu item becomes unavailable", async () => {
  const customer = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const key = crypto.randomUUID();
  const original = await makeOrder(customer, "FOOD-015", key);
  app.locals.repository.updateMenuItem("FOOD-015", { available: false });

  const retried = await makeOrder(customer, "FOOD-015", key);

  assert.equal(retried.id, original.id);
  assert.equal(retried.total, original.total);
  assert.equal(retried.subtotal, original.subtotal);
  assert.equal(retried.deliveryFee, 500);
  assert.equal(app.locals.repository.state.orders.length, 1);
});

test("another customer cannot reuse an existing order idempotency key", async () => {
  const customer = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const key = crypto.randomUUID();
  const original = await makeOrder(customer, "FOOD-015", key);
  const otherRegistration = await api.post("/api/auth/customer/register").send({
    name: "Second Customer", email: "idempotency.customer@email.test",
    phone: "+14155550197", password: "Password123"
  });
  assert.equal(otherRegistration.status, 201);

  const conflict = await api.post("/api/customers/orders")
    .set("Authorization", `Bearer ${otherRegistration.body.data.token}`)
    .send({
      idempotencyKey: key,
      items: [{ menuItemId: "FOOD-015", quantity: 2 }],
      deliveryAddress: "1 Market Street, San Francisco",
      paymentMethod: "Cash"
    });

  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error.code, "ORDER_IDEMPOTENCY_CONFLICT");
  assert.equal(conflict.body.data, undefined);
  assert.equal(app.locals.repository.state.orders.length, 1);
  assert.equal(app.locals.repository.state.orders[0].id, original.id);
});

test("customer registration accepts phone numbers with spaces, parentheses, and hyphens", async () => {
  const response = await api.post("/api/auth/customer/register").send({
    name: "Formatted Phone", email: "formatted.phone@email.test",
    phone: "+1 (415) 555-0182", password: "Password123"
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.user.phone, "+1 (415) 555-0182");
});

test("cancellation releases assigned rider and off-duty rider cannot be assigned", async () => {
  const customer = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  const admin = await loginAdmin();
  const order = await makeOrder(customer);
  await api.patch(`/api/admin/orders/${order.id}/status`).set("Authorization", `Bearer ${admin}`).send({ status: "Confirmed" });
  await api.post(`/api/admin/orders/${order.id}/assign`).set("Authorization", `Bearer ${admin}`).send({ riderId: "RID-208" });
  const cancelled = await api.patch(`/api/admin/orders/${order.id}/status`).set("Authorization", `Bearer ${admin}`).send({ status: "Cancelled" });
  assert.equal(cancelled.body.data.status, "Cancelled");
  const riders = (await api.get("/api/admin/riders").set("Authorization", `Bearer ${admin}`)).body.data;
  assert.equal(riders.find((item) => item.id === "RID-208").availability, "Available");
  assert.equal((await api.patch(`/api/admin/orders/${order.id}/status`).set("Authorization", `Bearer ${admin}`).send({ status: "Delivered" })).status, 409);

  const rejectedOrder = await makeOrder(customer);
  await api.patch(`/api/admin/orders/${rejectedOrder.id}/status`).set("Authorization", `Bearer ${admin}`).send({ status: "Confirmed" });
  await api.post(`/api/admin/orders/${rejectedOrder.id}/assign`).set("Authorization", `Bearer ${admin}`).send({ riderId: "RID-208" });
  const rider = await login("rider/login", "daniel.brooks@quickbite.test", "RiderDemo123");
  const rejected = await api.post(`/api/rider/orders/${rejectedOrder.id}/reject`).set("Authorization", `Bearer ${rider}`);
  assert.equal(rejected.body.data.status, "Rejected");
  const released = (await api.get("/api/admin/riders").set("Authorization", `Bearer ${admin}`)).body.data;
  assert.equal(released.find((item) => item.id === "RID-208").availability, "Available");
});

test("inventory adjustments, notifications, menu administration, and input validation", async () => {
  const admin = await loginAdmin();
  const stock = await api.post("/api/admin/inventory/ING-021/adjust").set("Authorization", `Bearer ${admin}`).send({ quantityChange: 3 });
  assert.equal(stock.body.data.quantity, 27);
  assert.equal((await api.post("/api/admin/inventory/ING-021/adjust").set("Authorization", `Bearer ${admin}`).send({ quantityChange: -999 })).status, 400);
  const ingredient = await api.post("/api/admin/inventory").set("Authorization", `Bearer ${admin}`).send({
    name: "Test ingredient", category: "Produce", unit: "kg", quantity: 3, minimum: 1, supplier: "Local supplier"
  });
  assert.equal(ingredient.status, 201);
  assert.equal((await api.patch(`/api/admin/inventory/${ingredient.body.data.id}`).set("Authorization", `Bearer ${admin}`).send({
    name: "Test ingredient", category: "Produce", unit: "kg", quantity: 4, minimum: 1, supplier: "Local supplier"
  })).body.data.quantity, 4);
  assert.equal((await api.delete(`/api/admin/inventory/${ingredient.body.data.id}`).set("Authorization", `Bearer ${admin}`)).status, 204);
  const notification = await api.post("/api/admin/notifications").set("Authorization", `Bearer ${admin}`).send({ title: "Test update", message: "A test notification." });
  assert.equal(notification.status, 201);
  const marked = await api.patch(`/api/admin/notifications/${notification.body.data.id}/read`).set("Authorization", `Bearer ${admin}`);
  assert.equal(marked.body.data.read, true);
  assert.equal((await api.delete(`/api/admin/notifications/${notification.body.data.id}`).set("Authorization", `Bearer ${admin}`)).status, 204);
  const added = await api.post("/api/admin/menu").set("Authorization", `Bearer ${admin}`).send({
    name: "Test Salad", category: "Salads", price: 12, description: "Fresh greens."
  });
  assert.equal(added.status, 201);
  assert.match(added.body.data.id, /^FOOD-/);
  assert.equal((await api.patch(`/api/admin/menu/${added.body.data.id}`).set("Authorization", `Bearer ${admin}`).send({
    name: "Test Salad", category: "Salads", price: 12, description: "Fresh greens.", available: false
  })).body.data.available, false);
  assert.equal((await api.post("/api/admin/menu").set("Authorization", `Bearer ${admin}`).send({
    id: "FAKE", name: "x", category: "Food", price: -1, description: ""
  })).status, 400);
});

test("admin CRUD hashes passwords and refuses unsafe mass assignment", async () => {
  const admin = await loginAdmin();
  const customer = await api.post("/api/admin/customers").set("Authorization", `Bearer ${admin}`).send({
    name: "Managed Customer", email: "managed.customer@email.test", phone: "+14155550177", password: "CustomerDemo123"
  });

  assert.equal(customer.status, 201);
  const changedCustomer = await api.patch(`/api/admin/customers/${customer.body.data.id}`).set("Authorization", `Bearer ${admin}`).send({ name: "Updated Customer" });
  assert.equal(changedCustomer.body.data.name, "Updated Customer");
  assert.equal((await api.delete(`/api/admin/customers/${customer.body.data.id}`).set("Authorization", `Bearer ${admin}`)).status, 204);

  const rider = await api.post("/api/admin/riders").set("Authorization", `Bearer ${admin}`).send({
    name: "Managed Rider", email: "managed.rider@quickbite.test", phone: "+14155550176", password: "RiderDemo123", vehicle: "Bicycle"
  });
  assert.equal(rider.status, 201);
  assert.equal((await api.patch(`/api/admin/riders/${rider.body.data.id}`).set("Authorization", `Bearer ${admin}`).send({ availability: "Off duty" })).body.data.availability, "Off duty");
  assert.equal((await api.delete(`/api/admin/riders/${rider.body.data.id}`).set("Authorization", `Bearer ${admin}`)).status, 204);

  const employee = await api.post("/api/admin/employees").set("Authorization", `Bearer ${admin}`).send({
    name: "New Employee", email: "new.employee@email.test", phone: "+14155550188",
    jobTitle: "Barista", accessRole: "Staff", password: "EmployeeDemo123"
  });
  assert.equal(employee.status, 201);
  assert.equal(employee.body.data.username, "new.employee");
  assert.equal(employee.body.data.passwordHash, undefined);
  assert.equal(employee.body.data.password, undefined);
  assert.doesNotMatch(JSON.stringify(employee.body), /password(?:_hash|Hash)/i);
  assert.equal(employee.body.data.joined, new Date().toISOString().slice(0, 10));
  assert.equal(employee.body.data.status, "Active");
  assert.equal(employee.body.data.shift, "Day");
  const duplicateUsername = await api.post("/api/admin/employees").set("Authorization", `Bearer ${admin}`).send({
    name: "Duplicate Username", username: "NEW.EMPLOYEE", email: "another.employee@email.test",
    phone: "+14155550189", jobTitle: "Barista", password: "EmployeeDemo123"
  });
  assert.equal(duplicateUsername.status, 409);
  assert.equal(duplicateUsername.body.error.code, "USERNAME_IN_USE");
  const badProfile = await api.patch(`/api/admin/employees/${employee.body.data.id}`).set("Authorization", `Bearer ${admin}`).send({
    name: "Changed", email: "new.employee@email.test", phone: "+14155550188", jobTitle: "Barista", password: "plain-text"
  });
  assert.equal(badProfile.status, 400);
  const assignedRole = await api.patch(`/api/admin/employees/${employee.body.data.id}/access-role`)
    .set("Authorization", `Bearer ${admin}`).send({ accessRole: "Manager" });
  assert.equal(assignedRole.body.data.accessRole, "Manager");
  assert.equal((await api.delete(`/api/admin/employees/${employee.body.data.id}`).set("Authorization", `Bearer ${admin}`)).status, 204);
});

test("Admin-created Rider credentials are hashed, unique, and compatible with Rider login", async () => {
  const riderInput = {
    name: "New Rider",
    email: "new.rider@quickbite.test",
    phone: "+923001234567",
    vehicle: "Bicycle",
    password: "RiderSecure123"
  };

  assert.equal((await api.post("/api/admin/riders").send(riderInput)).status, 401);
  const customer = await login("customer/login", "olivia.bennett@email.test", "CustomerDemo123");
  assert.equal((await api.post("/api/admin/riders").set("Authorization", `Bearer ${customer}`).send(riderInput)).status, 403);

  const admin = await loginAdmin();
  const created = await api.post("/api/admin/riders").set("Authorization", `Bearer ${admin}`).send(riderInput);
  assert.equal(created.status, 201);
  assert.equal(created.body.data.email, riderInput.email);
  assert.equal(created.body.data.passwordHash, undefined);
  assert.equal(created.body.data.password, undefined);

  const storedRider = app.locals.repository.getUserById(created.body.data.id);
  assert.notEqual(storedRider.passwordHash, riderInput.password);
  assert.equal(await bcrypt.compare(riderInput.password, storedRider.passwordHash), true);

  const riderLogin = await api.post("/api/auth/rider/login").send({
    email: riderInput.email,
    password: riderInput.password
  });
  assert.equal(riderLogin.status, 200);
  assert.equal(riderLogin.body.data.user.role, "rider");

  const duplicate = await api.post("/api/admin/riders").set("Authorization", `Bearer ${admin}`).send({
    ...riderInput,
    name: "Duplicate Rider",
    email: "NEW.RIDER@quickbite.test"
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, "EMAIL_IN_USE");

  const weakPassword = await api.post("/api/admin/riders").set("Authorization", `Bearer ${admin}`).send({
    ...riderInput,
    email: "weak.password@quickbite.test",
    password: "short"
  });
  assert.equal(weakPassword.status, 400);

  const oversizedUtf8Password = await api.post("/api/admin/riders").set("Authorization", `Bearer ${admin}`).send({
    ...riderInput,
    email: "long.password@quickbite.test",
    password: "é".repeat(37)
  });
  assert.equal(oversizedUtf8Password.status, 400);
});

test("Admin Rider CRUD uses persistent profiles and deactivation revokes login and access", async () => {
  const admin = await loginAdmin();
  const created = await api.post("/api/admin/riders")
    .set("Authorization", `Bearer ${admin}`)
    .send({
      name: "Rider Lifecycle",
      email: "rider.lifecycle@quickbite.test",
      phone: "+923001234568",
      vehicle: "Bicycle",
      password: "RiderLifecycle123"
    });
  assert.equal(created.status, 201);
  const riderId = created.body.data.id;

  const listed = await api.get("/api/admin/riders").set("Authorization", `Bearer ${admin}`);
  assert.equal(listed.status, 200);
  assert.equal(listed.body.data.find((rider) => rider.id === riderId).email, "rider.lifecycle@quickbite.test");
  assert.doesNotMatch(JSON.stringify(listed.body), /password(?:_hash|Hash)/i);

  const updated = await api.patch(`/api/admin/riders/${riderId}`)
    .set("Authorization", `Bearer ${admin}`)
    .send({
      name: "Updated Rider",
      phone: "+923001234569",
      vehicle: "Car",
      availability: "Off duty"
    });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.name, "Updated Rider");
  assert.equal(updated.body.data.availability, "Off duty");
  assert.equal(updated.body.data.active, true);
  assert.doesNotMatch(JSON.stringify(updated.body), /password(?:_hash|Hash)/i);

  const riderLogin = await api.post("/api/auth/rider/login").send({
    email: "rider.lifecycle@quickbite.test",
    password: "RiderLifecycle123"
  });
  assert.equal(riderLogin.status, 200);
  const deactivated = await api.patch(`/api/admin/riders/${riderId}`)
    .set("Authorization", `Bearer ${admin}`)
    .send({ active: false });
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.data.active, false);
  assert.equal((await api.post("/api/auth/rider/login").send({
    email: "rider.lifecycle@quickbite.test",
    password: "RiderLifecycle123"
  })).status, 401);
  assert.equal((await api.get("/api/rider/me")
    .set("Authorization", `Bearer ${riderLogin.body.data.token}`)).status, 401);
});

test("legacy Admin accounts can access authenticated support conversations", async () => {
  app.locals.repository.updateUser("ADM-001", { accessRole: null });
  const admin = await loginAdmin();

  const response = await api.get("/api/admin/support/conversations")
    .set("Authorization", `Bearer ${admin}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, []);
});

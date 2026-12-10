const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createCustomerApi } = require("./customer-api");

test("customer support chat requests use the authenticated customer API", async () => {
  const requests = [];
  const api = createCustomerApi({
    baseUrl: "https://quickbite.example/api",
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ data: [] }) };
    }
  });

  await api.getSupportMessages("customer-token");
  await api.getSupportMessages("customer-token", "2026-11-27T12:00:00.000Z");
  await api.sendSupportMessage("Need help", "customer-token");

  assert.equal(requests[0].url, "https://quickbite.example/api/customers/support/messages");
  assert.equal(requests[0].options.headers.Authorization, "Bearer customer-token");
  assert.equal(requests[1].url, "https://quickbite.example/api/customers/support/messages?after=2026-11-27T12%3A00%3A00.000Z");
  assert.equal(requests[1].options.headers.Authorization, "Bearer customer-token");
  assert.equal(requests[2].options.method, "POST");
  assert.deepEqual(JSON.parse(requests[2].options.body), { message: "Need help" });
  assert.equal(requests[2].options.headers.Authorization, "Bearer customer-token");
});

test("customer tracking fetches the latest status for the reopened order", async () => {
  const statuses = ["Confirmed", "Ready", "On the Way", "Delivered"];
  const requests = [];
  const api = createCustomerApi({
    baseUrl: "https://quickbite.example/api",
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ data: { status: statuses.shift() } }) };
    }
  });

  const refreshedStatuses = [];
  for (let index = 0; index < 4; index += 1) {
    refreshedStatuses.push((await api.getTracking("QB 500", "customer-token")).status);
  }

  assert.deepEqual(refreshedStatuses, ["Confirmed", "Ready", "On the Way", "Delivered"]);
  assert.deepEqual(requests.map((request) => request.url), [
    "https://quickbite.example/api/customers/orders/QB%20500/tracking",
    "https://quickbite.example/api/customers/orders/QB%20500/tracking",
    "https://quickbite.example/api/customers/orders/QB%20500/tracking",
    "https://quickbite.example/api/customers/orders/QB%20500/tracking"
  ]);
  assert.ok(requests.every((request) => request.options.headers.Authorization === "Bearer customer-token"));
});

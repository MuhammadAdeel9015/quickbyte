const { beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const request = require("supertest");
const { createApp } = require("../app");

let app;
let api;
let adminToken;

beforeEach(async () => {
  app = createApp();
  api = request(app);
  const password = crypto.randomBytes(24).toString("base64url");
  app.locals.repository.updateUser("ADM-001", {
    passwordHash: await bcrypt.hash(password, 10),
    active: true
  });
  const response = await api.post("/api/auth/admin/login")
    .send({ username: "LOCAL-TEST-ADMIN", password });
  assert.equal(response.status, 200);
  adminToken = response.body.data.token;
});

test("Admin Rider create, list, edit, activate, deactivate, and delete use persisted profiles", async () => {
  const password = "RiderManagement123";
  const created = await api.post("/api/admin/riders")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      name: "Rider Management",
      email: "rider.management@quickbite.test",
      phone: "+923001234599",
      vehicle: "E-bike",
      password
    });

  assert.equal(created.status, 201);
  const riderId = created.body.data.id;
  assert.equal(created.body.data.active, true);
  assert.equal(created.body.data.password, undefined);
  assert.equal(created.body.data.passwordHash, undefined);
  assert.equal(created.body.data.password_hash, undefined);
  const storedRider = app.locals.repository.getUserById(riderId);
  assert.notEqual(storedRider.passwordHash, password);
  assert.equal(await bcrypt.compare(password, storedRider.passwordHash), true);

  const listed = await api.get("/api/admin/riders")
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(listed.status, 200);
  assert.equal(listed.body.data.find((rider) => rider.id === riderId).email, "rider.management@quickbite.test");
  assert.doesNotMatch(JSON.stringify(listed.body), /password(?:_hash|Hash)/i);

  const edited = await api.patch(`/api/admin/riders/${riderId}`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ name: "Updated Rider", phone: "+923001234598", vehicle: "Car" });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.name, "Updated Rider");
  assert.equal(edited.body.data.vehicle, "Car");

  const deactivated = await api.patch(`/api/admin/riders/${riderId}`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ active: false });
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.data.active, false);
  assert.equal((await api.post("/api/auth/rider/login")
    .send({ email: "rider.management@quickbite.test", password })).status, 401);

  const activated = await api.patch(`/api/admin/riders/${riderId}`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ active: true });
  assert.equal(activated.status, 200);
  assert.equal(activated.body.data.active, true);
  assert.equal((await api.post("/api/auth/rider/login")
    .send({ email: "rider.management@quickbite.test", password })).status, 200);

  const deleted = await api.delete(`/api/admin/riders/${riderId}`)
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(deleted.status, 204);
  const refreshed = await api.get("/api/admin/riders")
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(refreshed.body.data.some((rider) => rider.id === riderId), false);
  assert.equal((await api.post("/api/auth/rider/login")
    .send({ email: "rider.management@quickbite.test", password })).status, 401);
});

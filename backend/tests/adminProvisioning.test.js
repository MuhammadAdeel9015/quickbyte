const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { AuthService } = require("../services/authService");
const { MemoryRepository } = require("../data/memoryRepository");

test("admin provisioning creates bcrypt-hashed credentials and supplies required profile fields", async () => {
  const repository = new MemoryRepository();
  const service = new AuthService(repository);
  const firstPassword = crypto.randomBytes(24).toString("base64url");

  const created = await service.provisionAdmin({
    name: "Provisioned Admin",
    username: "provisioned.admin",
    password: firstPassword
  });
  const stored = await repository.getUserByUsername("PROVISIONED.ADMIN");
  assert.equal(created.created, true);
  assert.equal(created.user.role, "admin");
  assert.equal(created.user.username, "provisioned.admin");
  assert.equal(created.user.email, null);
  assert.equal(created.user.phone, "");
  assert.equal(created.user.address, "");
  assert.equal(created.user.accessRole, "Super Admin");
  assert.equal("passwordHash" in created.user, false);
  assert.notEqual(stored.passwordHash, firstPassword);
  assert.equal(await bcrypt.compare(firstPassword, stored.passwordHash), true);

  const secondPassword = crypto.randomBytes(24).toString("base64url");
  await assert.rejects(service.provisionAdmin({
    name: "Updated Admin",
    username: "PROVISIONED.ADMIN",
    password: secondPassword
  }), (error) => error.status === 409 && error.code === "USERNAME_IN_USE");
  const afterRejectedRepeat = await repository.getUserByUsername("provisioned.admin");
  assert.equal(afterRejectedRepeat.id, created.user.id);
  assert.equal(afterRejectedRepeat.name, "Provisioned Admin");
  assert.equal(await bcrypt.compare(firstPassword, afterRejectedRepeat.passwordHash), true);
  assert.equal(await bcrypt.compare(secondPassword, afterRejectedRepeat.passwordHash), false);
});

test("admin provisioning rejects role escalation, duplicate username and weak credentials", async () => {
  const repository = new MemoryRepository();
  const service = new AuthService(repository);
  repository.state.users.find((user) => user.id === "CUS-1042").username = "olivia";
  await assert.rejects(
    service.provisionAdmin({
      name: "Customer Account",
      username: "olivia",
      password: "Long-Enough-Test-Password"
    }),
    (error) => error.status === 409
  );
  await repository.createUser({
    id: "EMP-TEST-1",
    role: "employee",
    username: "taken.name",
    email: "taken.name@email.test",
    passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString("base64url"), 10),
    active: true
  });
  await assert.rejects(
    service.provisionAdmin({
      name: "Another Admin",
      username: "TAKEN.NAME",
      password: "Long-Enough-Test-Password"
    }),
    (error) => error.status === 409 && error.code === "USERNAME_IN_USE"
  );
  await assert.rejects(
    service.provisionAdmin({
      name: "New Admin",
      username: "new.admin",
      password: "short"
    }),
    (error) => error.status === 400 && error.code === "WEAK_ADMIN_PASSWORD"
  );
});

test("memory repository rejects username duplicates case-insensitively", async () => {
  const repository = new MemoryRepository();
  const user = {
    id: "EMP-TEST-2",
    role: "employee",
    username: "duplicate.name",
    email: "duplicate.name@email.test",
    passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString("base64url"), 10),
    active: true
  };
  await repository.createUser(user);
  assert.throws(
    () => repository.createUser({ ...user, id: "EMP-TEST-3", username: "DUPLICATE.NAME" }),
    (error) => error.status === 409 && error.code === "USERNAME_IN_USE"
  );
});
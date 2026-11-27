const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { MemoryRepository } = require("../data/memoryRepository");
const { resetExistingAdminPassword } = require("../services/adminPasswordResetService");

async function createRepository() {
  const repository = new MemoryRepository();
  await repository.createUser({
    id: "ADM-RESET-1",
    role: "admin",
    username: "admin",
    passwordHash: await bcrypt.hash("Previous-Admin-Password", 12),
    active: true
  });
  await repository.createUser({
    id: "CUS-RESET-1",
    role: "customer",
    email: "customer@example.test",
    passwordHash: await bcrypt.hash("Customer-Password", 10),
    active: true
  });
  return repository;
}

test("admin password reset changes only the existing admin password and verifies the stored hash", async () => {
  const repository = await createRepository();
  const adminBefore = await repository.getUserByUsername("admin");
  const customerBefore = await repository.getUserById("CUS-RESET-1");
  const updates = [];
  const updateAdminPassword = repository.updateAdminPassword.bind(repository);
  repository.updateAdminPassword = async (id, passwordHash) => {
    updates.push({ id, passwordHash });
    return updateAdminPassword(id, passwordHash);
  };
  const password = "New-Admin-Password-2026";

  await resetExistingAdminPassword(repository, password);

  const adminAfter = await repository.getUserById("ADM-RESET-1");
  const customerAfter = await repository.getUserById("CUS-RESET-1");
  assert.equal(updates.length, 1);
  assert.equal(updates[0].id, "ADM-RESET-1");
  assert.equal(typeof updates[0].passwordHash, "string");
  assert.notEqual(adminAfter.passwordHash, adminBefore.passwordHash);
  assert.equal(adminAfter.passwordHash.split("$")[2], "12");
  assert.equal(await bcrypt.compare(password, adminAfter.passwordHash), true);
  assert.equal(adminAfter.role, adminBefore.role);
  assert.equal(adminAfter.username, adminBefore.username);
  assert.deepEqual(customerAfter, customerBefore);
});

test("admin password reset refuses missing or non-admin targets without updating a user", async () => {
  const repository = await createRepository();
  const updates = [];
  const updateAdminPassword = repository.updateAdminPassword.bind(repository);
  repository.updateAdminPassword = async (id, passwordHash) => {
    updates.push({ id, passwordHash });
    return updateAdminPassword(id, passwordHash);
  };
  await repository.createUser({
    id: "EMP-RESET-1",
    role: "employee",
    username: "not-admin",
    passwordHash: await bcrypt.hash("Employee-Password", 10),
    active: true
  });
  const getUserByUsername = repository.getUserByUsername.bind(repository);
  repository.getUserByUsername = async (username) => username === "admin"
    ? getUserByUsername("not-admin")
    : null;

  await assert.rejects(
    resetExistingAdminPassword(repository, "New-Admin-Password-2026"),
    /existing Admin account 'admin' was not found/
  );
  repository.getUserByUsername = async () => null;
  await assert.rejects(
    resetExistingAdminPassword(repository, "New-Admin-Password-2026"),
    /existing Admin account 'admin' was not found/
  );
  assert.equal(updates.length, 0);
});

test("admin password reset refuses an inactive admin without updating a user", async () => {
  const repository = await createRepository();
  await repository.updateUser("ADM-RESET-1", { active: false });
  const updates = [];
  const updateAdminPassword = repository.updateAdminPassword.bind(repository);
  repository.updateAdminPassword = async (id, passwordHash) => {
    updates.push({ id, passwordHash });
    return updateAdminPassword(id, passwordHash);
  };

  await assert.rejects(
    resetExistingAdminPassword(repository, "New-Admin-Password-2026"),
    /existing Admin account 'admin' was not found/
  );
  assert.equal(updates.length, 0);
});

test("admin password reset rejects passwords outside the existing byte-length limits", async () => {
  const repository = await createRepository();
  const updates = [];
  const updateAdminPassword = repository.updateAdminPassword.bind(repository);
  repository.updateAdminPassword = async (id, passwordHash) => {
    updates.push({ id, passwordHash });
    return updateAdminPassword(id, passwordHash);
  };

  await assert.rejects(resetExistingAdminPassword(repository, "short"), /12–72 bytes/);
  await assert.rejects(resetExistingAdminPassword(repository, "a".repeat(73)), /12–72 bytes/);
  assert.equal(updates.length, 0);
});

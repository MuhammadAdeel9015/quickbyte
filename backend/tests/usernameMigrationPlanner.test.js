const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { planUsernameBackfill } = require("../utils/usernameMigrationPlanner");

const migration = fs.readFileSync(
  path.join(__dirname, "../supabase/migrations/20261114000100_admin_usernames.sql"),
  "utf8"
);

test("backfill avoids a generated username colliding with an existing username", () => {
  const profiles = [
    { id: "1", role: "employee", username: "shared.name", email: "old@email.test", passwordHash: "hash-1", orderIds: ["order-1"] },
    { id: "2", role: "admin", username: null, email: "shared.name@email.test", passwordHash: "hash-2", orderIds: ["order-2"] }
  ];
  const result = planUsernameBackfill(profiles);
  assert.deepEqual(result.map((profile) => profile.username), ["shared.name", "shared.name-2"]);
  assert.deepEqual(result.map(({ id, role, email, passwordHash, orderIds }) => ({ id, role, email, passwordHash, orderIds })), profiles.map(({ id, role, email, passwordHash, orderIds }) => ({ id, role, email, passwordHash, orderIds })));
});

test("pre-existing usernames that differ only by case receive deterministic suffixes", () => {
  const profiles = [
    { id: "10", role: "admin", username: "QuickBite.Admin", email: "one@email.test" },
    { id: "20", role: "employee", username: "quickbite.admin", email: "two@email.test" }
  ];
  const result = planUsernameBackfill(profiles);
  assert.deepEqual(result.map((profile) => profile.username), ["quickbite.admin", "quickbite.admin-2"]);
});

test("generated suffix allocation skips a username reserved by another account", () => {
  const profiles = [
    { id: "0", role: "employee", username: "alex-2", email: "reserved@email.test" },
    { id: "1", role: "admin", username: null, email: "alex@email.test" },
    { id: "2", role: "employee", username: null, email: "alex@email.test" }
  ];
  const result = planUsernameBackfill(profiles);
  assert.deepEqual(result.map((profile) => profile.username), ["alex-2", "alex", "alex-3"]);
});

test("generated suffixes cannot collide with later generated usernames", () => {
  const profiles = [
    { id: "1", role: "admin", username: null, email: "alex@email.test" },
    { id: "2", role: "employee", username: null, email: "alex@email.test" },
    { id: "3", role: "employee", username: null, email: "alex-2@email.test" }
  ];
  const result = planUsernameBackfill(profiles);
  assert.deepEqual(result.map((profile) => profile.username), ["alex", "alex-2", "alex-2-2"]);
});

test("Customer and Rider usernames are preserved and reserved for Admin allocation", () => {
  const profiles = [
    { id: "1", role: "customer", username: "Alex", email: "customer@email.test", passwordHash: "customer-hash" },
    { id: "2", role: "rider", username: "Rider.One", email: "rider@email.test", passwordHash: "rider-hash" },
    { id: "3", role: "admin", username: null, email: "alex@email.test", passwordHash: "admin-hash" }
  ];
  const result = planUsernameBackfill(profiles);
  assert.deepEqual(result.map((profile) => profile.username), ["Alex", "Rider.One", "alex-2"]);
  assert.deepEqual(result.slice(0, 2), profiles.slice(0, 2));
});

test("duplicate Customer/Rider usernames stop the migration instead of changing their logins", () => {
  const profiles = [
    { id: "1", role: "customer", username: "same.name", email: "one@email.test" },
    { id: "2", role: "rider", username: "SAME.NAME", email: "two@email.test" },
    { id: "3", role: "admin", username: null, email: "admin@email.test" }
  ];
  assert.throws(
    () => planUsernameBackfill(profiles),
    /Non-Admin\/Employee usernames contain case-insensitive duplicates/
  );
});

test("null usernames are generated for portal accounts only", () => {
  const profiles = [
    { id: "1", role: "admin", username: null, email: null },
    { id: "2", role: "employee", username: null, email: "!!!@email.test" },
    { id: "3", role: "customer", username: null, email: "customer@email.test", passwordHash: "unchanged" },
    { id: "4", role: "rider", username: null, email: "rider@email.test", passwordHash: "unchanged" }
  ];
  const result = planUsernameBackfill(profiles);
  assert.deepEqual(result.map((profile) => profile.username), ["admin", "admin-2", null, null]);
  assert.deepEqual(result.map((profile) => profile.id), profiles.map((profile) => profile.id));
  assert.deepEqual(result.map((profile) => profile.passwordHash), profiles.map((profile) => profile.passwordHash));
});

test("backfill is deterministic and safe to rerun", () => {
  const profiles = [
    { id: "a", role: "admin", username: null, email: "Repeated.Name@email.test", passwordHash: "hash-a" },
    { id: "b", role: "employee", username: null, email: "repeated.name@email.test", passwordHash: "hash-b" }
  ];
  const once = planUsernameBackfill(profiles);
  const twice = planUsernameBackfill(once);
  assert.deepEqual(twice, once);
});

test("SQL migration uses stable ordering, a case-insensitive reservation set, and a unique index", () => {
  assert.match(migration, /BEGIN;[\s\S]*COMMIT;/);
  assert.match(migration, /WHERE \(role IS NULL OR role NOT IN \('admin', 'employee'\)\)[\s\S]*GROUP BY LOWER\(username\)[\s\S]*RAISE EXCEPTION/);
  assert.match(migration, /INSERT INTO quickbite_username_reservations[\s\S]*WHERE \(role IS NULL OR role NOT IN \('admin', 'employee'\)\)/);
  assert.match(migration, /ORDER BY \(username IS NULL\), id::text COLLATE "C"/);
  assert.match(migration, /LOWER\(reserved\.username\) = LOWER\(v_candidate\)/);
  assert.match(migration, /ON COMMIT DROP/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_unique_idx\s+ON public\.profiles \(LOWER\(username\)\)/);
  assert.match(migration, /verify_username_index[\s\S]*indisunique[\s\S]*indisvalid[\s\S]*lower\(username\)/);
});

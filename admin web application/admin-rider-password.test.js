const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const adminOrders = require("./order-utils");

const appSource = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");

test("new Rider form confirms a password and sends it to the authorized API", () => {
  assert.match(appSource, /type === "riders" && isNew/);
  assert.match(appSource, /textField\("password", "Password"/);
  assert.match(appSource, /textField\("confirmPassword", "Confirm password"/);
  assert.match(appSource, /data\.password !== data\.confirmPassword/);
  assert.match(appSource, /apiRequest\("\/admin\/riders",\s*\{[\s\S]*?authenticated: true/);
  assert.match(appSource, /password: data\.password/);
  assert.doesNotMatch(appSource, /password:\s*data\.confirmPassword/);
});

test("Rider management loads and updates backend records without localStorage fallback", () => {
  assert.match(appSource, /apiRequest\("\/admin\/riders", \{ authenticated: true, token: requestToken \}\)/);
  assert.match(appSource, /riders:\s*\[\]/);
  assert.doesNotMatch(appSource, /riders:\s*\[\s*\{/);
  assert.match(appSource, /method: isNew \? "POST" : "PATCH"/);
  assert.match(appSource, /async function setRiderActive[\s\S]*body: \{ active \}/);
  assert.match(appSource, /async function deleteRider[\s\S]*method: "DELETE"[\s\S]*authenticated: true/);
  assert.match(appSource, /state\.riders = state\.riders\.filter\(\(item\) => item\.id !== id\)/);
  assert.match(appSource, /loaded\.riders = \[\]/);
  assert.match(appSource, /delete savedState\.riders/);
  assert.match(appSource, /data-action="deactivate-rider"/);
  assert.match(appSource, /data-action="activate-rider"/);
  assert.match(appSource, /data-action="delete-rider"/);
});

test("Rider data mapping never retains password fields", () => {
  const rider = adminOrders.mapRider({
    id: "RID-001",
    active: true,
    password: "plain-text",
    passwordHash: "bcrypt-hash",
    password_hash: "bcrypt-hash"
  });

  assert.equal(rider.status, "Active");
  assert.equal(rider.password, undefined);
  assert.equal(rider.passwordHash, undefined);
  assert.equal(rider.password_hash, undefined);
});

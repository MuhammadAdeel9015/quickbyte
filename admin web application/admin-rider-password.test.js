const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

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

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const appSource = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
const pageSource = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

test("Admin navigation keeps Support / Chat next to Orders and permits Admin accounts", () => {
  const navPages = [...pageSource.matchAll(/data-page="(orders|support|customers)"/g)]
    .map((match) => match[1]);

  assert.deepEqual(navPages.slice(0, 3), ["orders", "support", "customers"]);
  assert.match(pageSource, /data-page="support">[^<]*<span class="nav-icon">✉<\/span>Support \/ Chat/);
  assert.match(appSource, /user\.role !== "admin" && !\["Super Admin", "Manager"\]\.includes\(user\.accessRole\)/);
});

test("Admin support inbox polls conversations and marks opened threads read", () => {
  assert.match(appSource, /supportRefreshTimer = window\.setInterval\(refreshSupportInbox, 10000\)/);
  assert.match(appSource, /activePage === "support" && supportActiveCustomerId/);
  assert.match(appSource, /unreadCount: 0/);
  assert.match(appSource, /\/admin\/support\/conversations\/\$\{encodeURIComponent\(customerId\)\}\/messages/);
});

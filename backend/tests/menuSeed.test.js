const { test } = require("node:test");
const assert = require("node:assert/strict");
const { SAMPLE_CATEGORIES, SAMPLE_MENU_ITEMS, seedSampleMenu } = require("../scripts/seed-sample-menu");

function createMemorySupabase() {
  const tables = {
    menu_categories: [],
    menu_items: []
  };

  return {
    tables,
    from(table) {
      return {
        select: async () => ({ data: tables[table].map(({ name }) => ({ name })), error: null }),
        insert: async (rows) => {
          tables[table].push(...rows.map((row) => ({ ...row })));
          return { error: null };
        },
        upsert: async (rows, options) => {
          assert.deepEqual(options, { onConflict: "id", ignoreDuplicates: true });
          for (const row of rows) {
            if (!tables[table].some((existing) => existing.id === row.id)) {
              tables[table].push({ ...row });
            }
          }
          return { error: null };
        }
      };
    }
  };
}

test("sample menu seed inserts required categories and items idempotently", async () => {
  const client = createMemorySupabase();

  const first = await seedSampleMenu(client);
  client.tables.menu_items[0].price = 999;
  const second = await seedSampleMenu(client);

  assert.deepEqual(SAMPLE_CATEGORIES, ["Burgers", "Pizza", "Pakistani Food", "Drinks"]);
  assert.deepEqual(first, { categoriesAdded: 4, menuItemsProcessed: 7 });
  assert.deepEqual(second, { categoriesAdded: 0, menuItemsProcessed: 7 });
  assert.equal(client.tables.menu_categories.length, 4);
  assert.equal(client.tables.menu_items.length, 7);
  assert.equal(client.tables.menu_items[0].price, 999);
  assert.deepEqual(SAMPLE_MENU_ITEMS.map(({ name }) => name), [
    "Zinger Burger", "Chicken Burger", "Chicken Pizza", "Biryani",
    "Chicken Karahi", "Fries", "Cold Drink"
  ]);
  assert.ok(SAMPLE_MENU_ITEMS.every((item) => item.image.startsWith("https://")));
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { OrderService } = require("../services/orderService");

const migrationPath = path.join(__dirname, "..", "supabase", "migrations", "20261126000100_order_delivery_fee.sql");
const migration = fs.readFileSync(migrationPath, "utf8");
const functionStart = migration.indexOf("CREATE OR REPLACE FUNCTION public.quickbite_create_order_atomic(");
const functionEnd = migration.indexOf("$function$;", functionStart) + "$function$;".length;
const createOrderFunction = migration.slice(functionStart, functionEnd);

test("order creation ignores client fee values and stores the fixed fee once", async () => {
  let storedOrder = null;
  let createCount = 0;
  const repository = {
    getOrder: async () => storedOrder,
    getMenuItem: async (id) => ({
      id,
      name: "Meal",
      price: 14.5,
      available: true
    }),
    createOrder: async (order) => {
      createCount += 1;
      storedOrder = order;
      return order;
    }
  };
  const service = new OrderService(repository);
  const customer = { id: "customer-1", name: "Test Customer" };
  const input = {
    idempotencyKey: "order-1",
    items: [{ menuItemId: "meal-1", quantity: 2 }],
    deliveryAddress: "1 Main Street",
    subtotal: 0.02,
    deliveryFee: 0.01,
    total: 0.03
  };

  const created = await service.create(customer, input);
  const retried = await service.create(customer, { ...input, deliveryFee: 9000 });

  assert.equal(created.subtotal, 29);
  assert.equal(created.deliveryFee, 500);
  assert.equal(created.total, 529);
  assert.equal(created.items[0].lineTotal, 29);
  assert.equal(retried.total, 529);
  assert.equal(retried.deliveryFee, 500);
  assert.equal(createCount, 1);
});

test("legacy SQL payloads without either fee field use total as subtotal and zero delivery fee", () => {
  assert.match(createOrderFunction, /v_is_legacy := NOT \(p_order \? 'subtotal'\)/i);
  assert.match(createOrderFunction, /IF v_is_legacy THEN\s+v_subtotal := v_total;\s+v_delivery_fee := 0;/i);
  assert.match(createOrderFunction, /v_subtotal,\s+v_delivery_fee,\s+v_total,/i);
});

test("new SQL payloads accept only the fixed Rs.500 fee and matching item subtotal", () => {
  assert.match(createOrderFunction, /v_delivery_fee <> 500/i);
  assert.match(createOrderFunction, /v_subtotal <> v_items_subtotal/i);
  assert.match(createOrderFunction, /v_total <> v_subtotal \+ v_delivery_fee/i);
});

test("SQL rejects payloads where only one fee field is missing before idempotent lookup", () => {
  const missingFieldGuard = createOrderFunction.indexOf(
    "IF (p_order ? 'subtotal') IS DISTINCT FROM (p_order ? 'delivery_fee') THEN"
  );
  const idempotentLookup = createOrderFunction.indexOf("PERFORM pg_advisory_xact_lock");

  assert.notEqual(missingFieldGuard, -1);
  assert.ok(missingFieldGuard < idempotentLookup);
  assert.match(createOrderFunction.slice(missingFieldGuard, idempotentLookup), /INVALID_ORDER_TOTAL/);
});

test("SQL rejects an incorrect subtotal for new payloads", () => {
  assert.match(createOrderFunction, /v_subtotal <> v_items_subtotal/i);
  assert.match(createOrderFunction, /v_subtotal <> v_items_subtotal[\s\S]*?INVALID_ORDER_TOTAL/i);
});

test("SQL rejects an incorrect total for new payloads", () => {
  assert.match(createOrderFunction, /v_total <> v_subtotal \+ v_delivery_fee[\s\S]*?INVALID_ORDER_TOTAL/i);
});

test("SQL idempotent retry returns the existing order before amount validation", () => {
  const existingOrder = createOrderFunction.indexOf("IF FOUND THEN");
  const retryReturn = createOrderFunction.indexOf("RETURN v_order_id;", existingOrder);
  const amountValidation = createOrderFunction.indexOf("v_total := (p_order->>'total')::numeric;");

  assert.notEqual(existingOrder, -1);
  assert.ok(existingOrder < retryReturn);
  assert.ok(retryReturn < amountValidation);
});

test("delivery-fee migration backfills legacy orders without changing their totals", () => {
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.quickbite_create_order_atomic\(\s*p_order jsonb,\s*p_items jsonb,\s*p_status_history jsonb\s*\)/i);
  assert.match(migration, /SECURITY INVOKER/i);
  assert.match(migration, /SET search_path = ''/i);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.quickbite_create_order_atomic\(jsonb, jsonb, jsonb\) FROM PUBLIC, anon, authenticated/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.quickbite_create_order_atomic\(jsonb, jsonb, jsonb\) TO service_role/i);
  assert.doesNotMatch(migration, /CREATE OR REPLACE FUNCTION public\.quickbite_update_order_atomic/i);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS subtotal numeric/i);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS delivery_fee numeric/i);
  assert.match(migration, /subtotal = COALESCE\(subtotal, total - COALESCE\(delivery_fee, 0\)\)/i);
  assert.match(migration, /delivery_fee = COALESCE\(delivery_fee, 0\)/i);
  assert.doesNotMatch(migration, /UPDATE public\.orders\s+SET\s+total\s*=/i);
  assert.match(migration, /ALTER COLUMN delivery_fee SET DEFAULT 0/i);
  assert.match(migration, /v_delivery_fee <> 500/i);
  assert.match(migration, /v_total <> v_subtotal \+ v_delivery_fee/i);
  assert.match(migration, /subtotal, delivery_fee, total/i);
});

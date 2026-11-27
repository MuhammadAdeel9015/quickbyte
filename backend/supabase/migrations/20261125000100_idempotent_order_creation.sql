CREATE OR REPLACE FUNCTION public.quickbite_create_order_atomic(
  p_order jsonb,
  p_items jsonb,
  p_status_history jsonb
)
RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_order_id text;
  v_customer_id text;
BEGIN
  IF jsonb_typeof(p_order) IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_status_history) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_ORDER_PAYLOAD';
  END IF;

  v_order_id := p_order->>'id';
  v_customer_id := p_order->>'customer_id';
  IF v_order_id IS NULL OR v_order_id = ''
     OR v_customer_id IS NULL OR v_customer_id = ''
     OR p_order->>'status' IS DISTINCT FROM 'Pending' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INVALID_ORDER_PAYLOAD';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_status_history) AS history(entry)
    WHERE entry->>'status' = 'Pending'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'INITIAL_ORDER_HISTORY_REQUIRED';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_order_id)::bigint);
  SELECT customer_id INTO v_customer_id
  FROM public.orders
  WHERE id = v_order_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_customer_id IS DISTINCT FROM p_order->>'customer_id' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'ORDER_IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_order_id;
  END IF;

  INSERT INTO public.orders (
    id, customer_id, customer_name, customer_phone, delivery_address, total,
    status, rider_id, payment_method, created_at, updated_at
  )
  VALUES (
    v_order_id,
    p_order->>'customer_id',
    p_order->>'customer_name',
    COALESCE(p_order->>'customer_phone', ''),
    p_order->>'delivery_address',
    (p_order->>'total')::numeric,
    'Pending',
    NULLIF(p_order->>'rider_id', ''),
    COALESCE(p_order->>'payment_method', 'Cash'),
    COALESCE((p_order->>'created_at')::timestamptz, now()),
    COALESCE((p_order->>'updated_at')::timestamptz, now())
  );

  INSERT INTO public.order_items (
    order_id, menu_item_id, name, quantity, unit_price, line_total
  )
  SELECT
    v_order_id, item.menu_item_id, item.name, item.quantity, item.unit_price, item.line_total
  FROM jsonb_to_recordset(p_items) AS item(
    menu_item_id text,
    name text,
    quantity integer,
    unit_price numeric,
    line_total numeric
  );

  INSERT INTO public.order_status_history (order_id, status, at, by_user_id)
  SELECT
    v_order_id,
    entry->>'status',
    COALESCE((entry->>'at')::timestamptz, now()),
    entry->>'by_user_id'
  FROM jsonb_array_elements(p_status_history) AS history(entry);

  RETURN v_order_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.quickbite_create_order_atomic(jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quickbite_create_order_atomic(jsonb, jsonb, jsonb) TO service_role;

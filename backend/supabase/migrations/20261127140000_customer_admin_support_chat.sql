CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_id text NOT NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('customer', 'admin')),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT support_messages_customer_sender_check
    CHECK (sender_role <> 'customer' OR sender_id = customer_id)
);

CREATE INDEX support_messages_customer_created_idx
  ON public.support_messages (customer_id, created_at, id);

CREATE INDEX support_messages_unread_customer_idx
  ON public.support_messages (customer_id, sender_role)
  WHERE read_at IS NULL;

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.support_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_messages TO service_role;

CREATE OR REPLACE FUNCTION public.quickbite_list_support_conversations()
RETURNS TABLE (
  customer_id text,
  customer_name text,
  customer_email text,
  last_message text,
  last_message_at timestamptz,
  unread_count bigint
)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  WITH conversation_summary AS (
    SELECT
      message.customer_id,
      max(message.created_at) AS last_message_at,
      count(*) FILTER (
        WHERE message.sender_role = 'customer' AND message.read_at IS NULL
      ) AS unread_count
    FROM public.support_messages AS message
    GROUP BY message.customer_id
  ),
  latest_messages AS (
    SELECT DISTINCT ON (message.customer_id)
      message.customer_id,
      message.body
    FROM public.support_messages AS message
    ORDER BY message.customer_id, message.created_at DESC, message.id DESC
  )
  SELECT
    summary.customer_id,
    profile.name,
    profile.email,
    latest.body,
    summary.last_message_at,
    summary.unread_count
  FROM conversation_summary AS summary
  JOIN public.profiles AS profile ON profile.id = summary.customer_id
  JOIN latest_messages AS latest ON latest.customer_id = summary.customer_id
  ORDER BY summary.last_message_at DESC;
$function$;

REVOKE ALL ON FUNCTION public.quickbite_list_support_conversations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quickbite_list_support_conversations() TO service_role;

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username text;

ALTER TABLE public.profiles
  ALTER COLUMN email DROP NOT NULL;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_email_required_for_non_admins'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_email_required_for_non_admins
      CHECK (role = 'admin' OR (role IS NOT NULL AND email IS NOT NULL))
      NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_username_format'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_username_format
      CHECK (
        username IS NULL
        OR role IS NULL
        OR role NOT IN ('admin', 'employee')
        OR LOWER(username) ~ '^[a-z0-9][a-z0-9._-]{2,31}$'
      )
      NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND conname = 'profiles_portal_users_require_username'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_portal_users_require_username
      CHECK (role IS NULL OR role NOT IN ('admin', 'employee') OR username IS NOT NULL)
      NOT VALID;
  END IF;
END;
$migration$;

CREATE TEMP TABLE quickbite_username_reservations (
  profile_id text PRIMARY KEY,
  username text NOT NULL
) ON COMMIT DROP;

DO $reserve_non_portal_usernames$
BEGIN
  IF EXISTS (
    SELECT LOWER(username)
    FROM public.profiles
    WHERE (role IS NULL OR role NOT IN ('admin', 'employee'))
      AND username IS NOT NULL
    GROUP BY LOWER(username)
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add Admin usernames while non-Admin/Employee usernames contain case-insensitive duplicates';
  END IF;

  INSERT INTO quickbite_username_reservations (profile_id, username)
  SELECT id::text, username
  FROM public.profiles
  WHERE (role IS NULL OR role NOT IN ('admin', 'employee'))
    AND username IS NOT NULL;
END;
$reserve_non_portal_usernames$;

DO $backfill$
DECLARE
  v_profile record;
  v_source text;
  v_base text;
  v_candidate text;
  v_suffix integer;
  v_suffix_text text;
BEGIN
  FOR v_profile IN
    SELECT id, role, email, username
    FROM public.profiles
    WHERE role IN ('admin', 'employee')
    ORDER BY (username IS NULL), id::text COLLATE "C"
  LOOP
    v_source := COALESCE(
      NULLIF(BTRIM(v_profile.username), ''),
      SPLIT_PART(COALESCE(v_profile.email, ''), '@', 1),
      'admin'
    );
    v_base := REGEXP_REPLACE(LOWER(v_source), '[^a-z0-9._-]+', '-', 'g');
    v_base := REGEXP_REPLACE(v_base, '(^[^a-z0-9]+|[^a-z0-9]+$)', '', 'g');
    IF LENGTH(v_base) < 3 THEN
      v_base := 'admin';
    END IF;
    v_base := LEFT(v_base, 32);
    v_candidate := v_base;
    v_suffix := 1;

    WHILE EXISTS (
      SELECT 1
      FROM quickbite_username_reservations AS reserved
      WHERE LOWER(reserved.username) = LOWER(v_candidate)
    ) LOOP
      v_suffix := v_suffix + 1;
      v_suffix_text := '-' || v_suffix::text;
      IF LENGTH(v_suffix_text) > 30 THEN
        RAISE EXCEPTION 'Unable to allocate a unique username for profile %', v_profile.id;
      END IF;
      v_candidate := LEFT(v_base, 32 - LENGTH(v_suffix_text)) || v_suffix_text;
    END LOOP;

    UPDATE public.profiles
    SET username = v_candidate
    WHERE id = v_profile.id;

    INSERT INTO quickbite_username_reservations (profile_id, username)
    VALUES (v_profile.id::text, v_candidate);
  END LOOP;
END;
$backfill$;

ALTER TABLE public.profiles
  VALIDATE CONSTRAINT profiles_email_required_for_non_admins;

ALTER TABLE public.profiles
  VALIDATE CONSTRAINT profiles_username_format;

ALTER TABLE public.profiles
  VALIDATE CONSTRAINT profiles_portal_users_require_username;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_unique_idx
  ON public.profiles (LOWER(username))
  WHERE username IS NOT NULL;

DO $verify_username_index$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_index AS index_metadata
    JOIN pg_class AS index_relation ON index_relation.oid = index_metadata.indexrelid
    JOIN pg_namespace AS index_schema ON index_schema.oid = index_relation.relnamespace
    WHERE index_schema.nspname = 'public'
      AND index_relation.relname = 'profiles_username_lower_unique_idx'
      AND index_metadata.indisunique
      AND index_metadata.indisvalid
      AND index_metadata.indisready
      AND POSITION('lower(username)' IN LOWER(pg_get_indexdef(index_metadata.indexrelid))) > 0
      AND COALESCE(
        pg_get_expr(index_metadata.indpred, index_metadata.indrelid),
        ''
      ) IN ('', '(username IS NOT NULL)', 'username IS NOT NULL')
  ) THEN
    RAISE EXCEPTION 'The case-insensitive profiles username unique index is missing or incompatible';
  END IF;
END;
$verify_username_index$;

COMMIT;
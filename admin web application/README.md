# QuickBite Admin Web Portal

The static Admin page accepts a username and password and authenticates through the QuickBite backend at `POST /api/auth/admin/login`. It verifies the returned bearer token with `GET /api/auth/me`; the token stays in page memory and is discarded on logout or reload. There are no built-in Admin credentials.

Orders are loaded from authenticated `GET /api/admin/orders` requests after login and refreshed every 20 seconds. The Orders page and dashboard include a manual refresh action and show API failures instead of falling back to demo orders. Order confirmation and rider assignment use the existing Admin order endpoints; rider status transitions remain in the Rider app.

Other portal areas (customers, employees, menu, inventory, reports, and notifications) still use seeded browser demo data and `localStorage`. Rider accounts are loaded from and managed through the authenticated backend API.

## Configure and serve

Serve this folder over HTTP(S); the page must be served from an origin allowed by the backend. The API base URL is read from the `quickbite-api-base-url` meta tag in `index.html`. Set it to the deployed API base ending in `/api` for each environment. Static hosting does not automatically substitute process environment variables into HTML.

For local development, set `DATA_PROVIDER=memory` or configure Supabase in the backend, then serve this folder from a local HTTP server. The backend `CORS_ORIGINS` must include the exact Admin page origin.

The Customer app and Admin portal must use the same backend deployment. Customer orders are persisted through the backend's atomic Supabase order workflow. Before deploying a backend version that requires idempotency keys, review and apply `backend/supabase/migrations/20261125000100_idempotent_order_creation.sql` to the intended Supabase project. This migration is not applied automatically and must not be run against production without the usual review and backup.

## Provision an Admin account

Before deploying, inspect `backend/supabase/migrations/20261114000100_admin_usernames.sql` against the live `profiles` schema. Back up the database, check for an existing username column/index or constraint differences, then apply the migration in the Supabase SQL editor. It adds a case-insensitively unique username, backfills Admin/Employee usernames from their existing email local-parts, and allows a null email only for Admin rows while keeping email mandatory for all other roles. Verify the resulting column, index, and checks before deploying the backend.

From the `backend` directory, configure `DATA_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `JWT_SECRET`, and `NODE_ENV=production` in the backend environment, then run `npm run admin:provision` in an interactive terminal. The command prompts for a unique Admin username and display name, reads the password and confirmation without echoing them, and stores only a bcrypt hash. It creates a new Admin only; if the username is already in use, it refuses without changing that account or its password. Keep the Supabase secret key and JWT secret server-side and out of Git.

Configure `CORS_ORIGINS` with the deployed Admin origin and any other required browser origins. `JWT_SECRET` must be at least 32 characters in production. Never put backend secrets in this static frontend.

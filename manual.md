# Basera deployment and service manual

This file lists the one-time account and deployment settings needed for email sign-in, persistent app data, roommate requests, and living-service emails. Never commit secret values to this repository.

## Supabase email sign-in

1. In Supabase, open **Authentication → Providers → Email** and enable email sign-in. The app sends a magic link for both sign-up and sign-in; it does not use an OTP code.
2. Under **Authentication → URL Configuration**, set the production **Site URL** to the deployed Basera frontend URL. Add that frontend URL, Vercel preview URLs used by contributors, and `http://localhost:5173` to **Redirect URLs** as needed.
3. In the backend/Vercel project, add these environment variables for Production and Preview:
   - `SUPABASE_URL` — the project URL.
   - `SUPABASE_ANON_KEY` — the project’s public anon/publishable key. Never use a service-role key in the app.
4. Supabase’s default mailer has sending limits. If email delivery is unreliable, configure Supabase’s custom SMTP provider in the Supabase dashboard; no n8n flow is required for authentication emails.

## Persistent app database

The Vercel API uses Neon Postgres. Add `DATABASE_URL` to the Vercel project environment variables and redeploy. The API creates its Basera tables on the first request. Keep the database URL private and use a pooled Neon connection string for serverless traffic.

The roommate directory, mutual requests, contact-number sharing, service request records, and existing listing data use this database. Requests and profiles are tied to the authenticated Supabase user ID.

## Demo sample data

The frontend now includes 100 generated sample listings (60 Bengaluru, 25 Delhi NCR, 15 Pune) and 24 sample community posts, in addition to the original sample content. Listing cards show 25 results per page. Generated records are explicitly labelled as fictional and unverified; they have no photos, real contact details, or real reviews. The 60 Bengaluru records span the city's expanded locality filter.

The sample data is available locally without a database. To also insert the listings and community posts into the Vercel API's Neon database, configure `DATABASE_URL` in your local PowerShell session with the Neon connection string, then run `npm run seed:demo` from the repository root. The script is idempotent and does not overwrite rows with the same sample IDs. Keep the connection string private. If no Neon database is configured yet, ask the project owner for the database connection details and access; do not paste the connection string into chat or commit it.

Roommate profiles and contact/service requests are deliberately not fabricated: those flows use account identities, email notifications, and private contact details. Seed them only with consented demo accounts if they are needed for a presentation.

## Frontend and API on different hosts

The frontend defaults to requesting `/api` from its own host. That works when Vercel hosts both the static files and the functions. A Render static site does not run this repository's Vercel functions, so point it to the separate API host:

1. Keep the API deployed as Vercel Functions from this repository (or use another server that implements the same `/api/*` routes).
2. In the frontend host's build environment, set `BASERA_API_URL` to the API origin plus `/api`, such as `https://your-basera-project.vercel.app/api`. This value is public; do not use a secret here.
3. Build/publish with `npm ci`, `npm run build`, and `dist` as the publish directory. The build writes the URL into `dist/index.html` before the app bundle loads.
4. The API derives its public URL from the request host for service-team links. If the API sits behind a proxy that changes the host, set `BASERA_API_URL` in the API host's environment too.
5. Redeploy the frontend and API. In browser DevTools → Network, check that `auth-config`, `roommates/*`, and `living/requests` go to the API host and return 2xx responses. A `401` means sign-in/token configuration; `503` means a backend environment variable is missing; `404` means the API URL points at a host/path without these routes.

The API currently sends permissive CORS headers for its bearer-token API. Do not switch the app to cookie credentials without changing that policy. The demo login in the UI is browser-only and cannot create authenticated roommate/contact requests; use a verified Supabase account for live flows.

## n8n email notifications

Contact and roommate requests are persisted in Neon by the authenticated API. After a successful database write, the API sends a webhook event to n8n. n8n is the only provider for these notification emails; it sends them using the connected Gmail, SMTP, or other mail-provider credentials. Supabase magic-link authentication remains separate and does not use this workflow.

The API checks the Supabase user and commits contact/roommate changes to Neon first. n8n only sends notifications; matching, request status, and contact-number sharing remain controlled by the authenticated API. Supabase magic-link authentication is separate and does not use this workflow.

An importable workflow is provided at [`n8n/basera-contact-roommate-notifications.json`](n8n/basera-contact-roommate-notifications.json). In n8n, choose **Import from File**, select that JSON, then:

1. In **Validate and Route Event**, the six service categories are pre-routed to `95cs2425@rkgit.edu.in` for this demo. You can replace them with separate service inboxes later. Roommate notifications go directly to the intended recipient email from Basera.
2. In **Send Notification Email**, the sender is prefilled as `explorevikhyat@gmail.com`; select/create an SMTP credential and confirm this address is permitted by that mail account. The JSON intentionally does not contain credentials.
3. In **Basera Webhook**, select/create an HTTP Header Auth credential with header name `X-Basera-Webhook-Secret` and a long random secret. Keep that exact secret private.
4. Save and activate the workflow. Copy its **Production URL**, not its test URL.
5. In the Vercel API project's environment variables, set `BASERA_N8N_WEBHOOK_URL` to the Production URL and `BASERA_N8N_WEBHOOK_SECRET` to the same value used by the n8n Header Auth credential. Redeploy the API.
6. Test with two verified Supabase accounts: submit a contact request, send a roommate request, then accept it. Confirm requests persist in Basera/Neon, the intended inbox receives each notification, and acceptance unlocks the two users' contact numbers in the app.

The workflow handles `contact.request.created`, `roommate.request.created`, and `roommate.request.accepted`. It validates event fields and inbox placeholders, sends plain-text email, and responds `{ "ok": true }` after successful sending. Errors before the response node return a non-2xx webhook response. Do not put inbox credentials or the shared webhook secret in browser code.

Expected event fields: contact events use `event`, `requestId`, `category`, `urgency`, `subject`, `description`, `requesterName`, `requesterEmail`, `emailSubject`, `emailText`, and `serviceUrl`. Roommate events use `event`, `to`, `replyTo`, `subject`, `text`, plus the requester/accepter name. Contact events have no `to`; your category Switch must select the right service-team address.

Test with two verified Supabase accounts: submit a contact request, send a roommate request, then accept it. Confirm the requests persist in Basera/Neon, the right inbox receives each email, and the acceptance unlocks the two users' contact numbers in the app. The API writes the data before calling n8n, so a mail delivery failure does not erase a request.

## Publish updates

Changes are committed and pushed to `main` when the project owner has granted direct write access. With Vercel’s GitHub integration, pushes to its configured production branch trigger a deployment; check the Vercel deployment page to confirm it completed. Preview deployments depend on the project’s branch settings.

## Protect credentials

- Do not paste `DATABASE_URL`, the n8n webhook secret, SMTP credentials, or any Supabase service-role key into source files, issues, screenshots, or this manual.
- Store server secrets in Vercel Project Settings → Environment Variables.
- Rotate any credential that has been committed or shared outside the authorized team.

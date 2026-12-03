# Basera deployment and service manual

This file lists the one-time account and deployment settings needed for email sign-in, persistent app data, roommate requests, and living-service emails. Never commit secret values to this repository.

## Supabase email sign-in

1. In Supabase, open **Authentication → Providers → Email** and enable email sign-in. The app sends a magic link for both sign-up and sign-in; it does not use an OTP code.
2. Under **Authentication → URL Configuration**, set the production **Site URL** to the deployed Basera URL. Add the production URL, Vercel preview URLs used by contributors, and `http://localhost:5173` to **Redirect URLs** as needed.
3. In the Vercel project, add these environment variables for Production and Preview:
   - `SUPABASE_URL` — the project URL.
   - `SUPABASE_ANON_KEY` — the project’s public anon/publishable key. Never use a service-role key in the app.
4. Supabase’s default mailer has sending limits. If email delivery is unreliable, configure Supabase’s custom SMTP provider in the Supabase dashboard; no n8n flow is required for authentication emails.

## Persistent app database

The Vercel API uses Neon Postgres. Add `DATABASE_URL` to the Vercel project environment variables and redeploy. The API creates its Basera tables on the first request. Keep the database URL private and use a pooled Neon connection string for serverless traffic.

The roommate directory, mutual requests, contact-number sharing, service request records, and existing listing data use this database. Requests and profiles are tied to the authenticated Supabase user ID.

## Service email delivery with Resend

The living contact form saves every submitted request in Postgres. It sends an email only when a category inbox and Resend sender are configured. Add these variables in Vercel (Production and Preview if preview email delivery is wanted):

- `RESEND_API_KEY` — secret API key from the Basera Resend account.
- `BASERA_EMAIL_FROM` — a sender address on a domain verified with Resend, for example `Basera Support <support@example.com>`.
- `BASERA_SITE_URL` — canonical deployed app URL used to build service status links.
- `BASERA_MAINTENANCE_EMAIL` — maintenance inbox.
- `BASERA_MOVERS_EMAIL` — movers and relocation inbox.
- `BASERA_FURNITURE_EMAIL` — furniture inbox.
- `BASERA_INSURANCE_EMAIL` — insurance inbox.
- `BASERA_COMMUNITY_EMAIL` — community inbox.
- `BASERA_COWORKING_EMAIL` — co-working inbox (used for professional accounts).

Each inbox can contain one email address or a comma-separated list. The request email includes a reference, category, urgency, selected property (if any), and the requester’s sign-up email as the reply-to address. It also contains a private, 30-day link the service team can use to set the request status to Accepted, In progress, or Resolved. Limit access to the service inbox to the people handling requests. Roommate request and acceptance notification emails use the same Resend sender and API key. A requester’s contact number is not included in those notifications; it is shown in the app only after both people accept.

If a service inbox or Resend setting is missing, Basera still stores the request and shows that email delivery is not configured. Set the variables and redeploy to enable email delivery. The requester can refresh the status list in Basera after the service team updates it from the email link; email replies themselves are not parsed automatically.

## Publish updates

Changes are committed and pushed to `main` when the project owner has granted direct write access. With Vercel’s GitHub integration, pushes to its configured production branch trigger a deployment; check the Vercel deployment page to confirm it completed. Preview deployments depend on the project’s branch settings.

## Protect credentials

- Do not paste `DATABASE_URL`, `RESEND_API_KEY`, SMTP credentials, or any Supabase service-role key into source files, issues, screenshots, or this manual.
- Store server secrets in Vercel Project Settings → Environment Variables.
- Rotate any credential that has been committed or shared outside the authorized team.

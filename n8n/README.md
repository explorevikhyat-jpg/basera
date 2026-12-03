# Basera notification workflow

Import [`basera-contact-roommate-notifications.json`](basera-contact-roommate-notifications.json) into n8n. The workflow sends service contact requests and roommate request/acceptance notifications. It starts inactive so credentials and recipient routing can be configured before it receives production events.

## Required configuration

1. Edit **Validate and Route Event** and the six categories are already routed to `95cs2425@rkgit.edu.in` for the demo; replace those values with separate team inboxes if needed.
2. Edit **Send Notification Email** and the sender is prefilled as `explorevikhyat@gmail.com`; confirm the SMTP provider authorizes it. Assign an SMTP credential whose provider allows that sender.
3. Edit **Basera Webhook** and assign an HTTP Header Auth credential. The header name must be `X-Basera-Webhook-Secret`; choose a long random secret.
4. Save and activate the workflow. Copy its Production URL.
5. In Vercel's API project environment, set `BASERA_N8N_WEBHOOK_URL` to the Production URL and `BASERA_N8N_WEBHOOK_SECRET` to the same secret. Redeploy the API.

The workflow accepts the three event types `contact.request.created`, `roommate.request.created`, and `roommate.request.accepted`. Contact email recipients are selected by category inside the workflow. Roommate notifications use the `to` address supplied by the authenticated API. The workflow sends plain-text messages and acknowledges only after sending succeeds.

Do not commit actual inbox addresses, SMTP credentials, or webhook secrets. Supabase magic-link authentication is independent and does not use this workflow. See [`../manual.md`](../manual.md) for the app deployment and end-to-end setup details.

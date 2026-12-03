# Supabase email sign-in setup

Basera now uses Supabase Auth for email magic-link sign-in and sign-up. Tenant/owner and student/professional choices remain on the existing login page and are attached to the Auth user as metadata. No Supabase database is used by this flow.

## Configure Supabase

1. Create or open the Supabase project and enable **Email** under **Authentication → Sign In / Providers**. Keep email confirmation enabled.
2. In **Authentication → URL Configuration**, set the Site URL to the deployed Basera URL and add that URL to the redirect URL allow list. For local development, add `http://localhost:3000` or the exact local origin you use.
3. Configure SMTP under **Authentication → SMTP Settings** before sending links to ordinary users. Supabase's built-in sender is restricted and intended for testing.
4. Copy the project URL and the publishable/anon key. Add them to Vercel as `SUPABASE_URL` and `SUPABASE_ANON_KEY`, for Preview and Production as needed, then redeploy.

The public auth config endpoint returns only those two client-side values. Never put a Supabase secret/service-role key in the browser or in these variables.

## Flow

- Sign-up asks for name, email, role, and category, then sends a confirmation/sign-in link.
- Login asks for email, role, and category, then sends a sign-in link only for an existing Auth account.
- Opening the link returns to Basera. Supabase verifies the link and restores the session; Basera checks the saved role/category and continues into the app.
- The UI offers a resend link action with a short cooldown.

No n8n workflow or separate OTP verification endpoint is needed. Email delivery comes from Supabase Auth through the configured SMTP provider.

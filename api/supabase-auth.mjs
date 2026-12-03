/** Verify the Supabase access token remotely and map the verified identity to a Basera account. */
export async function getSupabaseAccount(bearerToken, sql) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;
  if (!bearerToken || !supabaseUrl || !supabaseKey) return null;

  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${bearerToken}` },
  });
  if (!response.ok) return null;

  const user = await response.json();
  if (!user?.id || !user.email) return null;
  const metadata = user.user_metadata || {};
  const role = metadata.basera_role === 'lister' ? 'lister' : 'customer';
  const persona = metadata.basera_persona === 'professional' ? 'professional' : 'student';
  const phone = String(user.phone || user.email).slice(0, 255);
  const name = String(metadata.full_name || user.email.split('@')[0] || 'Basera member').slice(0, 100);

  const rows = await sql`INSERT INTO basera_accounts (phone, name, role, persona)
    VALUES (${phone}, ${name}, ${role}, ${persona})
    ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, persona = EXCLUDED.persona
    RETURNING phone, name, role, persona, subscription_active, plan`;
  return { ...rows[0], user_id: user.id, email: user.email };
}

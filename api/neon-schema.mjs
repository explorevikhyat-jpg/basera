let schemaReady;

/** Create Basera's persistent Postgres tables once per serverless instance. */
export function ensureBaseraSchema(sql) {
  schemaReady ||= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS basera_accounts (
      phone text PRIMARY KEY, name text NOT NULL, role text NOT NULL CHECK (role IN ('customer','lister')),
      persona text NOT NULL CHECK (persona IN ('student','professional')),
      subscription_active boolean NOT NULL DEFAULT false, plan text, created_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_properties (
      id uuid PRIMARY KEY, owner_phone text NOT NULL REFERENCES basera_accounts(phone), data jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_posts (
      id uuid PRIMARY KEY, data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_roommate_profiles (
      user_id text PRIMARY KEY, name text NOT NULL, email text NOT NULL, city text NOT NULL,
      persona text NOT NULL CHECK (persona IN ('student','professional')), contact_phone text NOT NULL,
      profile jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_roommate_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), from_user_id text NOT NULL, to_user_id text NOT NULL,
      status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
      created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (from_user_id, to_user_id), CHECK (from_user_id <> to_user_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_living_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, data jsonb NOT NULL,
      service_token_hash text, service_token_expires_at timestamptz,
      status text NOT NULL DEFAULT 'Received', created_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`ALTER TABLE basera_living_requests ADD COLUMN IF NOT EXISTS service_token_hash text`;
    await sql`ALTER TABLE basera_living_requests ADD COLUMN IF NOT EXISTS service_token_expires_at timestamptz`;
    await sql`CREATE TABLE IF NOT EXISTS basera_reservations (
      user_id text NOT NULL, property_id text NOT NULL, reserved_at timestamptz NOT NULL DEFAULT now(),
      summary_downloaded_at timestamptz, PRIMARY KEY (user_id, property_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_listing_reviews (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), property_id text NOT NULL, user_id text NOT NULL,
      data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_otp_rate_limits (
      phone text PRIMARY KEY, last_sent_at timestamptz NOT NULL, window_started_at timestamptz NOT NULL, sends integer NOT NULL
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_revoked_sessions (
      jti uuid PRIMARY KEY, expires_at timestamptz NOT NULL
    )`;
  })();
  return schemaReady;
}

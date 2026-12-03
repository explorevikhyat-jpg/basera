import { randomUUID, randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

const OTP_TTL_MS = 5 * 60_000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60_000;
let sqlClient;
let schemaReady;

function response(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.end(status === 204 ? '' : JSON.stringify(data));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2_000_000) throw Object.assign(new Error('Request too large'), { status: 413 });
  }
  return raw ? JSON.parse(raw) : {};
}

function getSql() {
  if (!process.env.DATABASE_URL) throw Object.assign(new Error('Set DATABASE_URL in Vercel project environment variables.'), { status: 503 });
  sqlClient ||= neon(process.env.DATABASE_URL);
  return sqlClient;
}

async function ensureSchema(sql) {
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
    await sql`CREATE TABLE IF NOT EXISTS basera_otp_rate_limits (
      phone text PRIMARY KEY, last_sent_at timestamptz NOT NULL, window_started_at timestamptz NOT NULL, sends integer NOT NULL
    )`;
    await sql`CREATE TABLE IF NOT EXISTS basera_revoked_sessions (
      jti uuid PRIMARY KEY, expires_at timestamptz NOT NULL
    )`;
  })();
  return schemaReady;
}

function secret() {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw Object.assign(new Error('Set SESSION_SECRET to a random value of at least 32 characters.'), { status: 503 });
  }
  return process.env.SESSION_SECRET;
}

function signedToken(payload) {
  const value = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret()).update(value).digest('base64url');
  return `${value}.${sig}`;
}

function readSignedToken(value) {
  if (!value) return null;
  const [encoded, sig] = value.split('.');
  if (!encoded || !sig) return null;
  const expected = createHmac('sha256', secret()).update(encoded).digest();
  const received = Buffer.from(sig, 'base64url');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString());
  return payload.exp > Date.now() ? payload : null;
  } catch { return null; }
}

async function currentAccount(req, sql) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  const payload = token?.split('.').length === 2 ? readSignedToken(token) : null;
  if (payload?.purpose === 'session' && payload.phone && payload.jti) {
    const rows = await sql`SELECT a.phone, a.name, a.role, a.persona, a.subscription_active, a.plan
      FROM basera_accounts a WHERE a.phone = ${payload.phone}
      AND NOT EXISTS (SELECT 1 FROM basera_revoked_sessions r WHERE r.jti = ${payload.jti}::uuid)`;
    return rows[0] || null;
  }
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;
  if (!token || !supabaseUrl || !supabaseKey) return null;
  const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${token}` } });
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

function publicAccount(account) {
  return { phone: account.phone, name: account.name, role: account.role, persona: account.persona, subscriptionActive: account.subscription_active, plan: account.plan };
}

async function sendEmail(to, subject, text, replyTo) {
  if (!process.env.RESEND_API_KEY || !process.env.BASERA_EMAIL_FROM || !to) return false;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.BASERA_EMAIL_FROM, to: Array.isArray(to) ? to : [to], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    return response.ok;
  } catch { return false; }
}

function twilioConfig() {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = process.env;
  return TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_VERIFY_SERVICE_SID ? { accountSid: TWILIO_ACCOUNT_SID, authToken: TWILIO_AUTH_TOKEN, serviceSid: TWILIO_VERIFY_SERVICE_SID } : null;
}

async function twilioVerify(path, params) {
  const cfg = twilioConfig();
  if (!cfg) throw Object.assign(new Error('SMS verification is not configured. Add the Twilio Verify environment variables in Vercel.'), { status: 503 });
  const url = `https://verify.twilio.com/v2/Services/${cfg.serviceSid}/${path}`;
  const result = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) {
    if (path === 'VerificationCheck' && result.status === 404) return { status: 'invalid' };
    throw Object.assign(new Error(result.status === 429 ? 'Too many code requests. Wait before trying again.' : 'SMS verification is temporarily unavailable.'), { status: result.status === 429 ? 429 : 502 });
  }
  return data;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return response(res, 204, {});
  try {
    const sql = getSql();
    await ensureSchema(sql);
    const path = new URL(req.url, `https://${req.headers.host || 'localhost'}`).pathname;

    if (req.method === 'GET' && path === '/api/health') return response(res, 200, { ok: true });

    const serviceStatus = path.match(/^\/api\/living\/requests\/([0-9a-f-]+)\/service$/i);
    if (serviceStatus && (req.method === 'GET' || req.method === 'PATCH')) {
      const requestUrl = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
      const input = req.method === 'PATCH' ? await readBody(req) : {};
      const token = String(input.token || requestUrl.searchParams.get('token') || '');
      if (!token) return response(res, 401, { error: 'This service link is invalid or expired.' });
      const tokenHash = createHash('sha256').update(token).digest('hex');
      if (req.method === 'GET') {
        const rows = await sql`SELECT id::text AS id, data, status FROM basera_living_requests
          WHERE id = ${serviceStatus[1]}::uuid AND service_token_hash = ${tokenHash} AND service_token_expires_at > now()`;
        if (!rows.length) return response(res, 401, { error: 'This service link is invalid or expired.' });
        const row = rows[0];
        const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Basera service request</title><body style="font:16px system-ui;max-width:620px;margin:40px auto;padding:0 20px;color:#1e2a38"><h1>Basera service request</h1><p><b>${escapeHtml(row.data.subject)}</b> · ${escapeHtml(row.data.category)} · ${escapeHtml(row.data.urgency)} urgency</p><p>${escapeHtml(row.data.description)}</p><p>Current status: <b id="current">${escapeHtml(row.status)}</b></p><form id="status-form"><label>Update status <select name="status"><option>Accepted</option><option>In progress</option><option>Resolved</option></select></label> <button>Save status</button></form><p id="message" role="status"></p><script>const f=document.getElementById('status-form');f.addEventListener('submit',async e=>{e.preventDefault();const m=document.getElementById('message');m.textContent='Saving…';try{const r=await fetch(location.pathname+location.search,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:${JSON.stringify(token)},status:f.status.value})});const d=await r.json();if(!r.ok)throw Error(d.error||'Could not update');document.getElementById('current').textContent=d.status;m.textContent='Status updated.'}catch(err){m.textContent=err.message}})</script></body></html>`);
      }
      if (!['Accepted', 'In progress', 'Resolved'].includes(input.status)) return response(res, 400, { error: 'Choose an allowed service status.' });
      const rows = await sql`UPDATE basera_living_requests SET status = ${input.status}
        WHERE id = ${serviceStatus[1]}::uuid AND service_token_hash = ${tokenHash} AND service_token_expires_at > now()
        RETURNING id::text AS id, status`;
      if (!rows.length) return response(res, 401, { error: 'This service link is invalid or expired.' });
      return response(res, 200, { id: rows[0].id, status: rows[0].status });
    }

    if (req.method === 'POST' && path === '/api/auth/otp') {
      const { phone, mode, role, persona } = await readBody(req);
      if (!/^\+\d{10,15}$/.test(String(phone || ''))) return response(res, 400, { error: 'Enter a valid phone number.' });
      if (mode !== 'login' && mode !== 'signup') return response(res, 400, { error: 'Choose log in or sign up.' });
      const normalizedRole = role === 'lister' ? 'lister' : 'customer';
      const normalizedPersona = persona === 'professional' ? 'professional' : 'student';
      const rows = await sql`SELECT phone, name, role, persona FROM basera_accounts WHERE phone = ${phone}`;
      const existing = rows[0];
      if (mode === 'signup' && existing) return response(res, 409, { error: 'An account with this number already exists — log in instead.' });
      if (mode === 'login' && !existing) return response(res, 404, { error: 'No account found with this number — sign up instead.' });
      if (existing && (existing.role !== normalizedRole || existing.persona !== normalizedPersona)) {
        return response(res, 403, { error: `This number is registered as ${existing.role === 'lister' ? 'Owner' : 'Tenant'} · ${existing.persona === 'professional' ? 'Professional' : 'Student'}. Choose that option above to log in.` });
      }
      secret();
      const limits = await sql`INSERT INTO basera_otp_rate_limits (phone, last_sent_at, window_started_at, sends)
        VALUES (${phone}, now(), now(), 1)
        ON CONFLICT (phone) DO UPDATE SET
          last_sent_at = now(),
          window_started_at = CASE WHEN basera_otp_rate_limits.window_started_at < now() - interval '1 hour' THEN now() ELSE basera_otp_rate_limits.window_started_at END,
          sends = CASE WHEN basera_otp_rate_limits.window_started_at < now() - interval '1 hour' THEN 1 ELSE basera_otp_rate_limits.sends + 1 END
        WHERE basera_otp_rate_limits.last_sent_at < now() - interval '30 seconds'
          AND (basera_otp_rate_limits.window_started_at < now() - interval '1 hour' OR basera_otp_rate_limits.sends < 5)
        RETURNING phone`;
      if (!limits.length) return response(res, 429, { error: 'Please wait before requesting another code. You can request up to five codes per hour.' });
      await twilioVerify('Verifications', { To: phone, Channel: 'sms' });
      const challenge = signedToken({ purpose: 'otp', phone, mode, role: normalizedRole, persona: normalizedPersona, exp: Date.now() + OTP_TTL_MS });
      return response(res, 200, { expiresAt: Date.now() + OTP_TTL_MS, challenge, delivery: 'sms' });
    }

    if (req.method === 'POST' && path === '/api/auth/verify') {
      const { phone, code, challenge, name } = await readBody(req);
      const ticket = readSignedToken(challenge);
      if (!ticket || ticket.purpose !== 'otp' || ticket.phone !== phone) return response(res, 400, { error: 'This code request expired. Request a new one.' });
      const checked = await twilioVerify('VerificationCheck', { To: phone, Code: String(code || '') });
      if (checked.status !== 'approved') return response(res, 400, { error: 'Incorrect, expired, or already used code. Please try again or request a new one.' });
      let account;
      if (ticket.mode === 'signup') {
        if (!String(name || '').trim()) return response(res, 400, { error: 'Enter your name.' });
        const rows = await sql`INSERT INTO basera_accounts (phone, name, role, persona)
          VALUES (${phone}, ${String(name).trim().slice(0, 100)}, ${ticket.role}, ${ticket.persona})
          ON CONFLICT (phone) DO NOTHING
          RETURNING phone, name, role, persona, subscription_active, plan`;
        account = rows[0];
        if (!account) return response(res, 409, { error: 'An account with this number already exists — log in instead.' });
      } else {
        const rows = await sql`SELECT phone, name, role, persona, subscription_active, plan FROM basera_accounts WHERE phone = ${phone}`;
        account = rows[0];
        if (!account) return response(res, 404, { error: 'No account found with this number — sign up instead.' });
        if (account.role !== ticket.role || account.persona !== ticket.persona) return response(res, 403, { error: 'Your account type changed. Request a new code using the registered account type.' });
      }
      return response(res, 200, { token: signedToken({ purpose: 'session', phone, jti: randomUUID(), exp: Date.now() + SESSION_TTL_MS }), account: publicAccount(account) });
    }

    const account = await currentAccount(req, sql);
    if (!account) return response(res, 401, { error: 'Sign in required.' });
    if (req.method === 'GET' && path === '/api/me') return response(res, 200, { account: publicAccount(account) });
    if (req.method === 'POST' && path === '/api/auth/logout') {
      const token = readSignedToken(req.headers.authorization?.replace(/^Bearer\s+/i, ''));
      if (token?.jti) await sql`INSERT INTO basera_revoked_sessions (jti, expires_at) VALUES (${token.jti}::uuid, to_timestamp(${token.exp} / 1000.0)) ON CONFLICT (jti) DO NOTHING`;
      return response(res, 200, { ok: true });
    }

    if (path.startsWith('/api/roommates')) {
      if (!account.user_id) return response(res, 403, { error: 'Roommate matching requires a verified email account.' });
      if (req.method === 'GET' && path === '/api/roommates/profile') {
        const rows = await sql`SELECT city, contact_phone, profile FROM basera_roommate_profiles WHERE user_id = ${account.user_id}`;
        const row = rows[0];
        return response(res, 200, { profile: row ? { ...row.profile, city: row.city, contactPhone: row.contact_phone } : null });
      }
      if (req.method === 'POST' && path === '/api/roommates/profile') {
        const input = await readBody(req);
        const phone = String(input.contactPhone || '').trim();
        if (!/^\+\d{10,15}$/.test(phone)) return response(res, 400, { error: 'Enter your contact number with country code, such as +919876543210.' });
        const profile = {
          area: String(input.area || '').slice(0, 100), budget: Math.max(0, Math.min(1000000, Number(input.budget) || 0)),
          gender: String(input.gender || 'Any').slice(0, 30), food: String(input.food || 'Either').slice(0, 30),
          sleep: String(input.sleep || 'Flexible').slice(0, 40), clean: String(input.clean || 'Moderately tidy').slice(0, 40),
          smoking: String(input.smoking || 'No').slice(0, 30), study: String(input.study || '').slice(0, 50), bio: String(input.bio || '').trim().slice(0, 500),
        };
        await sql`INSERT INTO basera_roommate_profiles (user_id, name, email, city, persona, contact_phone, profile)
          VALUES (${account.user_id}, ${account.name}, ${account.email}, ${String(input.city || '').slice(0, 80)}, ${account.persona}, ${phone}, ${JSON.stringify(profile)}::jsonb)
          ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, city = EXCLUDED.city,
            persona = EXCLUDED.persona, contact_phone = EXCLUDED.contact_phone, profile = EXCLUDED.profile, updated_at = now()`;
        return response(res, 200, { profile: { ...profile, id: account.user_id, name: account.name, city: String(input.city || ''), personaType: account.persona } });
      }
      if (req.method === 'GET' && path === '/api/roommates') {
        const rows = await sql`SELECT user_id, name, city, persona, profile FROM basera_roommate_profiles
          WHERE user_id <> ${account.user_id} AND city = ${String(new URL(req.url, `https://${req.headers.host || 'localhost'}`).searchParams.get('city') || '')}
            AND persona = ${account.persona} ORDER BY updated_at DESC LIMIT 100`;
        const profiles = rows.map((row) => ({ id: row.user_id, name: row.name, city: row.city, personaType: row.persona, ...row.profile }));
        return response(res, 200, { profiles });
      }
      if (req.method === 'GET' && path === '/api/roommates/requests') {
        const rows = await sql`SELECT r.id::text AS id, r.from_user_id, r.to_user_id, r.status, r.created_at,
            p.user_id AS other_user_id, p.name AS other_name, p.contact_phone AS other_phone, p.profile AS other_profile
          FROM basera_roommate_requests r
          JOIN basera_roommate_profiles p ON p.user_id = CASE WHEN r.from_user_id = ${account.user_id} THEN r.to_user_id ELSE r.from_user_id END
          WHERE r.from_user_id = ${account.user_id} OR r.to_user_id = ${account.user_id}
          ORDER BY r.created_at DESC LIMIT 100`;
        const requests = rows.map((row) => ({
          id: row.id, fromUserId: row.from_user_id, toUserId: row.to_user_id,
          direction: row.from_user_id === account.user_id ? 'outgoing' : 'incoming', status: row.status,
          createdAt: row.created_at,
          other: { id: row.other_user_id, name: row.other_name, ...(row.status === 'accepted' ? { contactPhone: row.other_phone } : {}), profile: row.other_profile },
        }));
        return response(res, 200, { requests });
      }
      if (req.method === 'POST' && path === '/api/roommates/requests') {
        const input = await readBody(req);
        const targetId = String(input.targetUserId || '').slice(0, 100);
        if (!targetId || targetId === account.user_id) return response(res, 400, { error: 'Choose another roommate profile.' });
        const [target] = await sql`SELECT user_id, email FROM basera_roommate_profiles WHERE user_id = ${targetId}`;
        if (!target) return response(res, 404, { error: 'That roommate profile is no longer available.' });
        const existing = await sql`SELECT id, status FROM basera_roommate_requests WHERE from_user_id = ${account.user_id} AND to_user_id = ${targetId}`;
        if (existing[0]?.status === 'pending' || existing[0]?.status === 'accepted') return response(res, 409, { error: 'You have already sent a request to this person.' });
        if (existing[0]?.status === 'declined') {
          await sql`UPDATE basera_roommate_requests SET status = 'pending', created_at = now() WHERE id = ${existing[0].id}`;
        } else {
          await sql`INSERT INTO basera_roommate_requests (from_user_id, to_user_id) VALUES (${account.user_id}, ${targetId})`;
        }
        const emailNotified = await sendEmail(target.email, 'You have a roommate request on Basera',
          `${account.name} would like to connect with you as a potential roommate. Sign in to Basera and open Roommates to accept or decline. Contact numbers stay private unless you both accept.`);
        return response(res, 201, { ok: true, status: 'pending', emailNotified });
      }
      const decision = path.match(/^\/api\/roommates\/requests\/([0-9a-f-]+)$/i);
      if (req.method === 'PATCH' && decision) {
        const { status } = await readBody(req);
        if (status !== 'accepted' && status !== 'declined') return response(res, 400, { error: 'Choose accept or decline.' });
        const rows = await sql`UPDATE basera_roommate_requests SET status = ${status}
          WHERE id = ${decision[1]}::uuid AND to_user_id = ${account.user_id} AND status = 'pending' RETURNING id, from_user_id`;
        if (!rows.length) return response(res, 404, { error: 'This pending request was not found.' });
        let emailNotified = false;
        if (status === 'accepted') {
          const [requester] = await sql`SELECT email FROM basera_roommate_profiles WHERE user_id = ${rows[0].from_user_id}`;
          if (requester) emailNotified = await sendEmail(requester.email, 'Your roommate request was accepted',
            `${account.name} accepted your roommate request on Basera. Sign in and open Roommates to see each other's contact numbers.`);
        }
        return response(res, 200, { ok: true, status, emailNotified });
      }
    }

    if (path === '/api/living/requests' && req.method === 'GET') {
      const rows = await sql`SELECT id::text AS id, data, status, created_at FROM basera_living_requests
        WHERE user_id = ${account.user_id || account.phone} ORDER BY created_at DESC LIMIT 100`;
      return response(res, 200, { requests: rows.map((row) => ({ id: row.id, ...row.data, status: row.status, createdAt: row.created_at })) });
    }
    if (path === '/api/living/requests' && req.method === 'POST') {
      const input = await readBody(req);
      const recipients = {
        maintenance: process.env.BASERA_MAINTENANCE_EMAIL,
        movers: process.env.BASERA_MOVERS_EMAIL,
        furniture: process.env.BASERA_FURNITURE_EMAIL,
        insurance: process.env.BASERA_INSURANCE_EMAIL,
        community: process.env.BASERA_COMMUNITY_EMAIL,
        coworking: process.env.BASERA_COWORKING_EMAIL,
      };
      const category = String(input.category || '');
      if (!Object.hasOwn(recipients, category)) return response(res, 400, { error: 'Choose a service category.' });
      const urgency = ['Low', 'Medium', 'High'].includes(input.urgency) ? input.urgency : 'Medium';
      const description = String(input.description || '').trim().slice(0, 3000);
      const subject = String(input.subject || '').trim().slice(0, 160);
      if (!subject || !description) return response(res, 400, { error: 'Add a subject and describe what you need.' });
      const data = { category, subject, description, urgency, propertyTitle: String(input.propertyTitle || '').slice(0, 200), requesterName: account.name, requesterEmail: account.email || '' };
      const serviceToken = randomBytes(32).toString('base64url');
      const serviceTokenHash = createHash('sha256').update(serviceToken).digest('hex');
      const [saved] = await sql`INSERT INTO basera_living_requests (user_id, data, service_token_hash, service_token_expires_at)
        VALUES (${account.user_id || account.phone}, ${JSON.stringify(data)}::jsonb, ${serviceTokenHash}, now() + interval '30 days')
        RETURNING id::text AS id, status, created_at`;
      let emailStatus = 'not-configured';
      const to = String(recipients[category] || '').split(',').map((email) => email.trim()).filter(Boolean);
      const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
      const forwardedProto = req.headers['x-forwarded-proto'] || 'https';
      const siteUrl = (process.env.BASERA_SITE_URL || `${forwardedProto}://${forwardedHost}`).replace(/\/$/, '');
      const serviceUrl = `${siteUrl}/api/living/requests/${saved.id}/service?token=${serviceToken}`;
      if (to.length && process.env.RESEND_API_KEY && process.env.BASERA_EMAIL_FROM) {
        emailStatus = await sendEmail(to, `[Basera ${category}] ${subject}`,
          `Service request ${saved.id}\n\nCategory: ${category}\nUrgency: ${urgency}\nProperty: ${data.propertyTitle || 'Not specified'}\nFrom: ${data.requesterName} <${data.requesterEmail}>\n\n${description}\n\nReply to this email to contact the requester.\nUpdate request status (link expires in 30 days): ${serviceUrl}`, data.requesterEmail) ? 'sent' : 'failed';
      }
      return response(res, 201, { request: { id: saved.id, ...data, status: saved.status, createdAt: saved.created_at, emailStatus } });
    }

    if (req.method === 'GET' && path === '/api/properties') {
      const rows = await sql`SELECT data FROM basera_properties ORDER BY created_at DESC`;
      return response(res, 200, { properties: rows.map((row) => row.data) });
    }
    if (req.method === 'POST' && path === '/api/properties') {
      if (account.role !== 'lister' || !account.subscription_active) return response(res, 403, { error: 'An active owner subscription is required to publish listings.' });
      const input = await readBody(req);
      const candidates = Array.isArray(input.tenantFor) ? input.tenantFor : input.tenantFor === 'any' || !input.tenantFor ? ['students', 'professionals'] : [input.tenantFor];
      const tenantFor = [...new Set(candidates.filter((item) => item === 'students' || item === 'professionals'))];
      if (!tenantFor.length) return response(res, 400, { error: 'Choose at least one renter category for this listing.' });
      const id = randomUUID();
      const listing = { ...input, tenantFor, id, ownerPhone: account.phone, ownerName: account.name, status: 'pending', premium: false, reviews: [] };
      await sql`INSERT INTO basera_properties (id, owner_phone, data) VALUES (${id}, ${account.phone}, ${JSON.stringify(listing)}::jsonb)`;
      return response(res, 201, { listing });
    }

    const property = path.match(/^\/api\/properties\/([0-9a-f-]+)(?:\/(review|verify|boost))?$/i);
    if (property && req.method === 'PATCH') {
      const [row] = await sql`SELECT data, owner_phone FROM basera_properties WHERE id = ${property[1]}::uuid`;
      if (!row) return response(res, 404, { error: 'Listing not found.' });
      const listing = row.data;
      const action = property[2];
      if (action === 'review') {
        if (account.role !== 'customer') return response(res, 403, { error: 'Only tenants can review listings.' });
        const input = await readBody(req);
        if (!(input.rating >= 1 && input.rating <= 5) || !String(input.text || '').trim()) return response(res, 400, { error: 'A rating and review are required.' });
        listing.reviews = Array.isArray(listing.reviews) ? listing.reviews : [];
        listing.reviews.unshift({ id: randomUUID(), author: account.name, rating: input.rating, text: String(input.text).slice(0, 1500), date: new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) });
      } else {
        if (account.role !== 'lister' || row.owner_phone !== account.phone) return response(res, 403, { error: 'Only the listing owner can update it.' });
        if (action === 'verify') listing.status = 'verified';
        if (action === 'boost') listing.premium = true;
      }
      await sql`UPDATE basera_properties SET data = ${JSON.stringify(listing)}::jsonb WHERE id = ${property[1]}::uuid`;
      return response(res, 200, { listing });
    }

    if (req.method === 'POST' && path === '/api/subscription') {
      const { plan, price } = await readBody(req);
      if (!plan) return response(res, 400, { error: 'Select a plan.' });
      const rows = await sql`UPDATE basera_accounts SET subscription_active = true, plan = ${String(plan).slice(0, 100)} WHERE phone = ${account.phone}
        RETURNING phone, name, role, persona, subscription_active, plan`;
      return response(res, 200, { account: publicAccount(rows[0]), price: Number(price) || 0 });
    }
    if (req.method === 'GET' && path === '/api/posts') {
      const rows = await sql`SELECT data FROM basera_posts ORDER BY created_at DESC`;
      return response(res, 200, { posts: rows.map((row) => row.data) });
    }
    if (req.method === 'POST' && path === '/api/posts') {
      const input = await readBody(req);
      if (!String(input.text || '').trim()) return response(res, 400, { error: 'Post text is required.' });
      const id = randomUUID();
      const post = { id, author: account.name, tag: String(input.tag || 'General').slice(0, 40), text: String(input.text).trim().slice(0, 1500), date: 'Just now', likes: 0 };
      await sql`INSERT INTO basera_posts (id, data) VALUES (${id}, ${JSON.stringify(post)}::jsonb)`;
      return response(res, 201, { post });
    }
    const like = path.match(/^\/api\/posts\/([0-9a-f-]+)\/like$/i);
    if (like && req.method === 'POST') {
      const rows = await sql`UPDATE basera_posts SET data = jsonb_set(data, '{likes}', to_jsonb(COALESCE((data->>'likes')::integer, 0) + 1)) WHERE id = ${like[1]}::uuid RETURNING data`;
      return rows[0] ? response(res, 200, { post: rows[0].data }) : response(res, 404, { error: 'Post not found.' });
    }
    return response(res, 404, { error: 'Not found.' });
  } catch (error) {
    console.error('Basera API error:', error);
    return response(res, error.status || 500, { error: error.status ? error.message : 'Internal server error.' });
  }
}

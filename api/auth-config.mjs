export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed.' }));
    return;
  }
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
  if (!supabaseUrl || !supabaseAnonKey) {
    res.statusCode = 503;
    res.end(JSON.stringify({ error: 'Set SUPABASE_URL and SUPABASE_ANON_KEY in the Vercel environment variables.' }));
    return;
  }
  res.statusCode = 200;
  res.end(JSON.stringify({ supabaseUrl, supabaseAnonKey }));
}

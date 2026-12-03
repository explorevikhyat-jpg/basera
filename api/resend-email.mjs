/** Send mail through Resend. Returns false when settings are absent or delivery fails. */
export async function sendBaseraEmail(to, subject, text, replyTo) {
  if (!process.env.RESEND_API_KEY || !process.env.BASERA_EMAIL_FROM || !to) return false;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.BASERA_EMAIL_FROM,
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function serviceInbox(category) {
  const variables = {
    maintenance: 'BASERA_MAINTENANCE_EMAIL',
    movers: 'BASERA_MOVERS_EMAIL',
    furniture: 'BASERA_FURNITURE_EMAIL',
    insurance: 'BASERA_INSURANCE_EMAIL',
    community: 'BASERA_COMMUNITY_EMAIL',
    coworking: 'BASERA_COWORKING_EMAIL',
  };
  const variable = variables[category];
  return variable ? (process.env[variable] || '').split(',').map((email) => email.trim()).filter(Boolean) : [];
}

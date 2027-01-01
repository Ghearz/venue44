/** Sends mail through Microsoft Graph as one mailbox, with an app registration (client credentials). No mailbox password involved. */
export function graphMail(o: { tenant: string; clientId: string; secret: string; from: string }) {
  let token = '', until = 0;
  async function bearer() {
    if (token && Date.now() < until - 60_000) return token;
    const r = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(o.tenant)}/oauth2/v2.0/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: o.clientId, client_secret: o.secret, scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials' }) });
    const j = await r.json() as { access_token?: string; expires_in?: number; error_description?: string };
    if (!r.ok || !j.access_token) throw new Error(`Microsoft sign-in for email failed: ${(j.error_description ?? r.status).toString().split('\n')[0]}`);
    token = j.access_token; until = Date.now() + (j.expires_in ?? 3600) * 1000;
    return token;
  }
  return async (to: string, subject: string, text: string) => {
    const r = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(o.from)}/sendMail`, { method: 'POST', headers: { authorization: `Bearer ${await bearer()}`, 'content-type': 'application/json' }, body: JSON.stringify({ message: { subject, body: { contentType: 'Text', content: text }, toRecipients: [{ emailAddress: { address: to } }] }, saveToSentItems: true }) });
    if (!r.ok) throw new Error(`Microsoft would not send the email (${r.status}): ${(await r.text()).slice(0, 300)}`);
  };
}

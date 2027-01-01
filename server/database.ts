/** Reads DATABASE_URL the way people actually paste it, and explains a failed connection without repeating the address or password. */
export type Target = { host: string; port: number; user: string; password: string; database: string; local: boolean; note: string };

const plain = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
/** Passwords often hold @ # / ? or %, which are not allowed in an address unless escaped, so this finds the parts by position. */
export function readAddress(raw: string): Target {
  let s = raw.trim().replace(/^DATABASE_URL\s*=\s*/, '').trim(), note = '';
  const quoted = s.match(/^(["'`])([\s\S]*)\1$/); if (quoted) s = quoted[2].trim();
  const m = s.match(/^postgres(?:ql)?:\/\/([\s\S]*)@([^@/?#\s]+)(?:\/([^?#\s]*))?(?:\?\S*)?$/i);
  if (!m) throw new Error('DATABASE_URL is not a full database address. Copy the URI from Supabase, under Connect and then Session pooler. It starts with postgresql://');
  const [, login, place, name] = m, cut = login.indexOf(':'), user = plain(cut < 0 ? login : login.slice(0, cut));
  let password = cut < 0 ? '' : plain(login.slice(cut + 1));
  const at = place.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
  if (!at) throw new Error('The server name in DATABASE_URL is not readable. Copy the whole URI from Supabase again.');
  const host = at[1].replace(/^\[|\]$/g, ''); const local = ['localhost', '127.0.0.1', '::1'].includes(host);
  if ((!password && !local) || /^\[?\s*your[-_ ]?(database[-_ ]?)?password\s*\]?$/i.test(password)) throw new Error('DATABASE_URL still has the placeholder where the password goes. Put your database password there, without the square brackets.');
  if (/^\[.+\]$/.test(password)) { password = password.slice(1, -1); note = 'The password in DATABASE_URL has square brackets around it. They belong to the placeholder, so they were left out.'; }
  return { host, port: Number(at[2] || 5432), user, password, database: plain(name || 'postgres'), local, note };
}

/** What went wrong in plain words, and whether trying again by itself could help. Wrong passwords are never retried: Supabase blocks a server that keeps guessing. */
export function explain(error: unknown, t?: Target): { text: string; retry: boolean } {
  const chain: any[] = []; for (let e: any = error; e && chain.length < 6; e = e.cause ?? e.errors?.[0]) chain.push(e);
  const codes = chain.map((e) => String(e.code ?? '')), deep = chain.at(-1), said = chain.slice(-2).map((e) => String(e.message ?? e)).join(' '), is = (...c: string[]) => codes.some((x) => c.includes(x));
  const direct = /^db\..+\.supabase\.co$/i.test(t?.host ?? '');
  if (is('28P01', '28000') || /password authentication failed|SASL|SCRAM|wrong password/i.test(said)) return { retry: false, text: 'The database refused the password. Reset it in Supabase under Database settings, using only letters and numbers, put it in DATABASE_URL without brackets, and redeploy.' };
  if (/circuit breaker|too many authentication/i.test(said)) return { retry: false, text: 'Supabase paused sign-ins after several wrong passwords. Check the password in DATABASE_URL, wait a few minutes, and redeploy.' };
  if (/tenant|user not found|no tenant/i.test(said)) return { retry: false, text: 'Supabase does not know this user or project. Copy the Session pooler address again: the user looks like postgres.yourprojectid, and the region in the address has to match. A paused project also gives this answer.' };
  if (direct && is('ENETUNREACH', 'EHOSTUNREACH', 'ENOTFOUND', 'ETIMEDOUT', 'EAI_AGAIN')) return { retry: false, text: 'DATABASE_URL uses the Direct connection address, which this host cannot reach. Use the Session pooler address from Supabase instead.' };
  if (is('ENOTFOUND')) return { retry: false, text: 'The server name in DATABASE_URL does not exist. Copy the whole Session pooler address from Supabase again.' };
  if (is('3D000')) return { retry: false, text: 'The database name at the end of DATABASE_URL does not exist. On Supabase it is postgres.' };
  if (is('42501')) return { retry: false, text: 'The database user may not create tables. Use the postgres user from the Supabase Session pooler address.' };
  if (/certificate|self.signed/i.test(said) || codes.some((x) => /CERT|SELF_SIGNED|ERR_TLS|ERR_OSSL/.test(x))) return { retry: false, text: 'The certificate in DATABASE_CA does not match this database. Paste the one from Supabase again, or remove DATABASE_CA.' };
  if (is('ECONNREFUSED', 'ECONNRESET', 'ENETUNREACH', 'EHOSTUNREACH', 'ETIMEDOUT', 'EAI_AGAIN', '57P03', '53300') || /timeout|terminated|max clients/i.test(said)) return { retry: true, text: 'The database did not answer. The Supabase project may be paused or still starting, or this server may be listed under Network Bans in its Database settings.' };
  let text = String(deep?.message ?? error).split('\n')[0].slice(0, 300);
  for (const x of [t?.password, t?.password && encodeURIComponent(t.password), t?.host, t?.user]) if (x) text = text.replaceAll(x, '[hidden]');
  return { retry: false, text: `The database answered with an error: ${text.replace(/postgres(ql)?:\/\/\S+/gi, '[hidden]')}${deep?.code ? ` (${deep.code})` : ''}` };
}

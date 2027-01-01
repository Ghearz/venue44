import { describe, expect, it } from 'vitest';
import { explain, readAddress } from '../server/database';

const pooler = (pass: string) => `postgresql://postgres.abcd:${pass}@aws-0-us-east-1.pooler.supabase.com:5432/postgres`;
describe('the database address', () => {
  it('reads passwords with symbols, escaped or not', () => {
    for (const p of ['Simple123', 'a$b!c', 'p@ss#1/2?x', '100%sure', 'a:b', 'x&y=z+1']) { expect(readAddress(pooler(p))).toMatchObject({ password: p, user: 'postgres.abcd', host: 'aws-0-us-east-1.pooler.supabase.com', port: 5432, database: 'postgres', local: false }); expect(readAddress(pooler(encodeURIComponent(p))).password).toBe(p); }
  });
  it('forgives quotes, leftover brackets and options', () => {
    expect(readAddress(`"${pooler('[Ab$1!]')}"`)).toMatchObject({ password: 'Ab$1!', note: expect.stringContaining('brackets') });
    expect(readAddress(`DATABASE_URL=${pooler('abc')}?sslmode=require`)).toMatchObject({ password: 'abc', database: 'postgres', note: '' });
    expect(readAddress('postgres://me:x@localhost/v44')).toMatchObject({ local: true, port: 5432, database: 'v44' });
    expect(readAddress('postgres://postgres@127.0.0.1:5544/v44')).toMatchObject({ local: true, user: 'postgres', password: '' });
  });
  it('says what is wrong before connecting', () => {
    expect(() => readAddress(pooler('[YOUR-PASSWORD]'))).toThrow('placeholder'); expect(() => readAddress('https://abcd.supabase.co')).toThrow('not a full database address');
  });
  it('explains failures without giving secrets away, and never retries a wrong password', () => {
    const t = readAddress(pooler('Hunter22')), wrap = (code: string, message: string) => Object.assign(new Error('Failed query: CREATE SCHEMA'), { cause: Object.assign(new Error(message), { code }) });
    expect(explain(wrap('28P01', 'password authentication failed for user "postgres"'), t)).toMatchObject({ retry: false, text: expect.stringContaining('refused the password') });
    expect(explain(wrap('XX000', 'Tenant or user not found'), t).text).toContain('does not know this user');
    expect(explain(wrap('ENETUNREACH', 'connect'), readAddress('postgresql://postgres:x1@db.abcd.supabase.co:5432/postgres')).text).toContain('Direct connection');
    expect(explain(wrap('ECONNREFUSED', 'connect'), t).retry).toBe(true);
    const odd = explain(wrap('XX999', `odd Hunter22 at ${t.host} ${pooler('Hunter22')}`), t).text; expect(odd).not.toMatch(/Hunter22|supabase\.com|abcd/);
  });
});

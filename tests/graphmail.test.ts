import { afterEach, expect, it, vi } from 'vitest';
import { graphMail } from '../server/graphmail';

afterEach(() => vi.unstubAllGlobals());
it('gets a token once and sends as the one mailbox', async () => {
  const calls: { url: string; body: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body) });
    return url.includes('/token') ? new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 })) : new Response(null, { status: 202 });
  });
  const send = graphMail({ tenant: 't1', clientId: 'c1', secret: 's1', from: 'hello@venue44.test' });
  await send('a@x.test', 'Hi', 'Body'); await send('b@x.test', 'Hi', 'Body');
  expect(calls.filter((c) => c.url.includes('/token'))).toHaveLength(1);
  expect(calls[1].url).toBe('https://graph.microsoft.com/v1.0/users/hello%40venue44.test/sendMail');
  expect(JSON.parse(calls[1].body).message.toRecipients[0].emailAddress.address).toBe('a@x.test');
});
it('says plainly when Microsoft refuses', async () => {
  vi.stubGlobal('fetch', async (url: string) => (url.includes('/token') ? new Response(JSON.stringify({ access_token: 'tok' })) : new Response('{"error":{"code":"ErrorAccessDenied"}}', { status: 403 })));
  await expect(graphMail({ tenant: 't', clientId: 'c', secret: 's', from: 'h@x.test' })('a@x.test', 's', 't')).rejects.toThrow('403');
});

import type { ReactNode } from 'react';
import { useApi } from '../lib/api';
import type { TierId } from '../shared/catalog';
import { Btn, Empty, Loading, Page, Problem, Wrap } from './kit';
import type { Draft } from './profile';

export type Mine = Draft & { id: string; slug: string; city: string; status: 'live' | 'review' | 'waitlist' | 'suspended'; tier: TierId; connected: boolean; payoutsReady: boolean; hasSubscription: boolean; insuranceVerified: boolean; ridesVerified: boolean; leadCredits: number; checks: { kind: string; result: string; detail: string }[]; stats: { month: number; fresh: number; won: number; wonCents: number; limited: number; waiting: number; upcoming: number; monthCents: number; feeCents: number; grossCents: number } };
/** Loads the signed-in owner's business, and points everyone else the right way. */
export function WithBusiness({ children }: { children: (b: Mine, reload: () => Promise<void>) => ReactNode }) {
  const { data, error, reload } = useApi<Mine>('/business');
  if (error && !data) return <Page>{error.status === 404 ? <Wrap><Empty title="List your business first" text="It’s free, and takes about five minutes."><Btn to="/business/join">Get started</Btn></Empty></Wrap> : <Problem error={error} retry={reload} />}</Page>;
  return data ? <>{children(data, reload)}</> : <Page footer={false}><Loading tall /></Page>;
}

import { router, type Href } from 'expo-router';
import { web } from '../brand/theme';

/** On the web, the next page is painted in from the left (see global.css). Phones use their own screen transitions. */
export function go(href: string, how: 'push' | 'replace' = 'push') {
  const move = () => router[how](href as Href);
  const doc = web ? (document as Document & { startViewTransition?: (f: () => Promise<void>) => unknown }) : null;
  if (!doc?.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return move();
  doc.startViewTransition(() => new Promise<void>((done) => { move(); setTimeout(done, 50); }));
}
export const back = (fallback: string) => (router.canGoBack() ? router.back() : go(fallback, 'replace'));

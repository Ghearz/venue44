import { web } from '../brand/theme';
import { Legal as KitLegal } from '../exp/more';
import { Head, Page, T, Wrap } from './kit';
const Old = ({ title, parts }: { title: string; parts: [string, string[]][] }) => <Page><Head title={title} text="Draft of January 1, 2027. A Texas attorney should review this before launch." /><Wrap narrow style={{ gap: 14 }}>{parts.map(([h, ps]) => [<T key={h} v="h2" style={{ marginTop: 20 }}>{h}</T>, ...ps.map((p, i) => <T key={h + i}>{p}</T>)])}</Wrap></Page>;
export const Legal = (p: { title: string; parts: [string, string[]][] }) => (web ? <KitLegal {...p} /> : <Old {...p} />);

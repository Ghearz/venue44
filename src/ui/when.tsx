import { View } from 'react-native';
import type { When } from '../lib/cart';
import { addDays, todayCentral } from '../shared/rules';
import { Choose, DateField, TIMES } from './kit';

export function WhenFields({ value, onChange, dark }: { value: When | null; onChange: (w: When) => void; dark?: boolean }) {
  const w = value ?? { date: '', time: '10:00', endDate: '', endTime: '20:00' }, min = addDays(todayCentral(), 1);
  const set = (x: Partial<When>) => { const n = { ...w, ...x }; if (!n.date) n.date = n.endDate; if (!n.endDate || n.endDate < n.date) n.endDate = n.date; onChange(n); };
  const box = { flexGrow: 1, flexBasis: dark ? 130 : '40%' } as const;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 32, rowGap: 20 }}><DateField dark={dark} label="From" min={min} value={w.date} onChange={(date) => set({ date })} style={box} /><Choose dark={dark} label="Start time" value={w.time} options={TIMES} onChange={(time) => set({ time })} style={box} /><DateField dark={dark} label="Back by" min={w.date || min} value={w.endDate} onChange={(endDate) => set({ endDate })} style={box} /><Choose dark={dark} label="Return time" value={w.endTime} options={TIMES} onChange={(endTime) => set({ endTime })} style={box} /></View>;
}

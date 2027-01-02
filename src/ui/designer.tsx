import { Linking } from 'react-native';
import { Btn, Notice, T } from './kit';

export type DesignStatus = { valid: boolean; variantIds: number[] };
/** The phone apps: Printful's designer is a web page, so the host finishes it on venue44.com. */
export function Designer({ designId }: { designId: string; onSaved: () => void; onStatus: (s: DesignStatus) => void }) {
  return <Notice><T>Printful’s designer needs a bigger screen. Open this design on venue44.com on a computer or tablet.</T><Btn small kind="line" onPress={() => void Linking.openURL(`https://venue44.com/merch/design/${designId}`)}>Open on venue44.com</Btn></Notice>;
}

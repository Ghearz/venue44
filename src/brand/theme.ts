import { Platform } from 'react-native';

/** Straight from the Venue 44 brand guide. */
export const c = {
  navy: '#202940', blue: '#2F4A72', indigo: '#221E54', cream: '#F1DDB5', tan: '#DAAD83',
  white: '#FFFFFF', mist: '#F2F4F8', line: '#D3DAE6', soft: '#53617B', onNavy: '#C9D1E0', bad: '#9C2F2A', good: '#1E6A4B',
};
/** The brand's title font is Milleniapolis. Its licence is not confirmed, so Antonio stands in. Change it here only. */
export const font = { title: 'Antonio_600SemiBold', body: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold' };
export const MAX = 1240;
export const WIDE = 900;
export const web = Platform.OS === 'web';
export const arch = { borderTopLeftRadius: 999, borderTopRightRadius: 999 } as const;

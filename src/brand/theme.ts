import { Platform } from 'react-native';

/** Straight from the Venue 44 brand guide. One palette at three light levels: champagne and photos for hosts, white for shops, navy for drivers. */
export const c = {
  navy: '#202940', blue: '#2F4A72', cream: '#F1DDB5', tan: '#DAAD83',
  white: '#FFFFFF', mist: '#F3F5F9', line: '#DDE1EA', edge: '#7B86A0', soft: '#566079', onNavy: '#C3CADA', dusk: '#7D88A3', night: 'rgba(241,221,181,.24)', bad: '#9C2F2A', good: '#1E6A4B',
};
/** The brand's title font is Milleniapolis. Its licence is not confirmed, so Antonio stands in. Change it here only. */
export const font = { title: 'Antonio_600SemiBold', body: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold' };
/** The moving sequin background. Off for now: set to true to bring it back on all three sides. */
export const GLIMMER: boolean = false;
export const MAX = 1472;
export const WIDE = 900;
export const web = Platform.OS === 'web';

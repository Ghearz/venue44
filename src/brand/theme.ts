import { Platform } from 'react-native';

/** Straight from the Venue 44 brand guide, in the HQ route look: everything sits on navy, with sand and tan for accents. */
export const c = {
  navy: '#202940', blue: '#9DB8E6', cream: '#F1DDB5', tan: '#DAAD83',
  white: '#FFFFFF', mist: '#262F49', line: 'rgba(241,221,181,.14)', edge: '#9AA2B5', soft: '#B6BCCA', onNavy: '#C3CADA', dusk: '#7D88A3', night: 'rgba(241,221,181,.24)', bad: '#FF6B6B', good: '#6FD6A3',
  /* The HQ route look: navy everywhere, light ink, sand accents. */
  ink: '#ECEEF3', paper: '#202940', deep: '#151B2C', card: '#262F49', rule: 'rgba(241,221,181,.28)', onTan: '#202940',
};
/** The brand's title font is Milleniapolis, but only a demo copy (no commercial use) exists. Smooch Sans, free for websites (OFL), stands in, as in the HQ route design. Change it here only. */
export const font = { title: 'SmoochSans_900Black', body: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold' };
/** The moving sequin background. Off for now: set to true to bring it back on all three sides. */
export const GLIMMER: boolean = false;
export const MAX = 1472;
export const WIDE = 900;
export const web = Platform.OS === 'web';

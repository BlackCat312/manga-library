import { Platform } from 'react-native';

export const colors = {
  background: '#060607',
  surface: '#111214',
  card: '#141518',
  border: '#2B2C30',
  text: '#F1EBDE',
  muted: '#9A968C',
  dim: '#696660',
  red: '#FF4238',
  cyan: '#61D7E4',
  amber: '#E7D7A2',
  paper: '#F1EBDE',
  ink: '#0A0A0B',
};

export const fonts = {
  display: Platform.select({
    ios: 'AvenirNextCondensed-Bold',
    android: 'sans-serif-condensed',
    default: 'system-ui',
  }),
  body: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'system-ui',
  }),
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'monospace',
  }),
};

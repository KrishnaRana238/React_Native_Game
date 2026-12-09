import { ThemeId } from '../types/models';

export interface Palette {
  background: string;
  surface: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  x: string;
  o: string;
  success: string;
  xBg: string;
  oBg: string;
  draw: string;
}

export const GAMING_COLORS = {
  canvas: '#000000',
  crimson: '#FF2E4C',
  electricBlue: '#38BDF8',
  royalBlue: '#2563EB',
  xRed: '#FF3B5C',
  oBlue: '#38BDF8',
  glassBg: 'rgba(18, 20, 30, 0.84)',
  glassHighlight: 'rgba(255, 255, 255, 0.14)',
  glassBorder: 'rgba(255, 255, 255, 0.1)',
  gold: '#FBBF24',
  neonGreen: '#34D399',
  muted42: 'rgba(255, 255, 255, 0.42)',
};

export const PALETTES: Record<ThemeId, Palette> = {
  midnight: {
    background: '#000000',
    surface: 'rgba(18, 20, 32, 0.9)',
    card: '#161926',
    border: 'rgba(255,255,255,0.11)',
    text: '#FFFFFF',
    muted: 'rgba(255,255,255,0.62)',
    accent: '#2563EB',
    x: '#FF3B5C',
    o: '#38BDF8',
    success: '#22C55E',
    xBg: '#1C0A11',
    oBg: '#081526',
    draw: '#94A3B8',
  },
  ocean: {
    background: '#020B12',
    surface: 'rgba(10, 32, 46, 0.9)',
    card: '#133C52',
    border: 'rgba(180,230,245,0.16)',
    text: '#F2FBFF',
    muted: '#9EC5D4',
    accent: '#0EA5E9',
    x: '#FF5C77',
    o: '#38BDF8',
    success: '#10B981',
    xBg: '#1F101A',
    oBg: '#082032',
    draw: '#94A3B8',
  },
  orchid: {
    background: '#090410',
    surface: 'rgba(34, 18, 48, 0.9)',
    card: '#341D4A',
    border: 'rgba(255,225,255,0.15)',
    text: '#FFF8FF',
    muted: '#CEB4D8',
    accent: '#A855F7',
    x: '#FF477E',
    o: '#60A5FA',
    success: '#34D399',
    xBg: '#230C1C',
    oBg: '#101A36',
    draw: '#C4B5FD',
  },
};

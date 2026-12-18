import type { TimeOfDay } from '../types/wishlist';

export const ROOM_MODEL_CONFIG = {
  /**
   * Переключите в true, когда положите свою экспортированную модель в public/models/room.glb
   * Подробная инструкция находится в BLENDER_GUIDE.md
   */
  useCustomGlb: false,
  glbUrl: '/models/room.glb',
  nodes: {
    walls: ['Wall_0', 'Wall_1', 'Wall_2', 'Wall_3'] as const,
    desk: 'Desk_SantaLetter',
    window: 'Window_Interactive',
    windowSky: 'Window_Sky',
    door: 'Door_Exit',
    treeAnchor: 'Tree_Anchor',
    ornamentsAnchor: 'Tree_Ornaments',
    giftsAnchor: 'Gifts_Zone',
  },
};

export interface SkyPalette {
  sky: string;
  orb: string;
  background: string;
  keyColor: string;
  keyIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fillIntensity: number;
}

export const TIME_ORDER: TimeOfDay[] = ['Утро', 'День', 'Вечер', 'Ночь'];

export const SKY_PALETTES: Record<TimeOfDay, SkyPalette> = {
  Утро: {
    sky: '#e8b392',
    orb: '#ffe29c',
    background: '#484d59',
    keyColor: '#ffdcb3',
    keyIntensity: 0.46,
    hemiSky: '#ffe3c4',
    hemiGround: '#54463d',
    hemiIntensity: 0.40,
    fillIntensity: 0.19,
  },
  День: {
    sky: '#66a8dc',
    orb: '#fff0ad',
    background: '#464d5b',
    keyColor: '#ffe4be',
    keyIntensity: 0.50,
    hemiSky: '#ffebd0',
    hemiGround: '#574a42',
    hemiIntensity: 0.44,
    fillIntensity: 0.20,
  },
  Вечер: {
    sky: '#7a4d8f',
    orb: '#ffc97d',
    background: '#383d4f',
    keyColor: '#ffd29e',
    keyIntensity: 0.38,
    hemiSky: '#d9b59e',
    hemiGround: '#423836',
    hemiIntensity: 0.32,
    fillIntensity: 0.15,
  },
  Ночь: {
    sky: '#0e1a42',
    orb: '#e8edff',
    background: '#242a3b',
    keyColor: '#d9c8b4',
    keyIntensity: 0.28,
    hemiSky: '#8c8194',
    hemiGround: '#2f292c',
    hemiIntensity: 0.24,
    fillIntensity: 0.11,
  },
};

export const GIFT_PALETTES: Array<{ box: string; ribbon: string }> = [
  { box: '#c94052', ribbon: '#fff0cc' },
  { box: '#3d6196', ribbon: '#f4d37e' },
  { box: '#d99e3a', ribbon: '#fff5e0' },
  { box: '#6f4b94', ribbon: '#f5dec2' },
  { box: '#2f8260', ribbon: '#f0cc6e' },
  { box: '#b3593a', ribbon: '#fff2de' },
];

export function getAutoTimeOfDay(): TimeOfDay {
  const hr = new Date().getHours();
  if (hr < 5 || hr >= 22) return 'Ночь';
  if (hr < 11) return 'Утро';
  if (hr < 17) return 'День';
  return 'Вечер';
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export function isSmallMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const minDim = Math.min(window.innerWidth || 999, window.screen?.width || 999);
  return isTouchDevice() && minDim < 600;
}

export function getOptimalPixelRatio(isSoftwareGl: boolean): number {
  if (isSoftwareGl) return 1;
  const dpr = window.devicePixelRatio || 1;
  if (isSmallMobile()) return Math.min(dpr, 1.25);
  return isTouchDevice() ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
}

export function getOptimalShadowMapSize(): number {
  if (isSmallMobile()) return 512;
  return isTouchDevice() ? 1024 : 2048;
}

export function getOptimalPostScale(): number {
  if (isSmallMobile()) return 0.72;
  return isTouchDevice() ? 0.8 : 1.0;
}

export function getOptimalSnowCount(desktopCount: number): number {
  return isTouchDevice() ? Math.max(40, Math.round(desktopCount * 0.45)) : desktopCount;
}

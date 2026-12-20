export type RenderStyleId = 'normal' | 'pencil' | 'marker' | 'watercolor';

export type TimeOfDay = 'Утро' | 'День' | 'Вечер' | 'Ночь';

export interface RenderStyleMeta {
  id: RenderStyleId;
  index: number;
  label: string;
}

export const RENDER_STYLES: RenderStyleMeta[] = [
  { id: 'normal', index: 0, label: 'Обычный' },
  { id: 'pencil', index: 1, label: 'Карандаш' },
  { id: 'marker', index: 2, label: 'Фломастер' },
  { id: 'watercolor', index: 3, label: 'Акварель' },
];

export type MelodyId = 'jingle' | 'silent' | 'wewish' | 'carol';

export const MELODY_OPTIONS: Array<{ id: MelodyId; label: string }> = [
  { id: 'jingle', label: 'Колокольчики' },
  { id: 'silent', label: 'Тихая ночь' },
  { id: 'wewish', label: 'С Новым годом!' },
  { id: 'carol', label: 'Щедрик' },
];

export type GarlandMode = 'twinkle' | 'blink' | 'steady' | 'off';

export const GARLAND_MODE_OPTIONS: Array<{ id: GarlandMode; label: string }> = [
  { id: 'twinkle', label: 'Переливаться' },
  { id: 'blink', label: 'Мигать' },
  { id: 'steady', label: 'Включена' },
  { id: 'off', label: 'Выключена' },
];

export const REVEAL_ISO = '2027-01-01T00:00:00+03:00';
export const REVEAL_TIMESTAMP = new Date(REVEAL_ISO).getTime();

export const MAX_FAMILY_CODE_LENGTH = 32;
export const MIN_FAMILY_CODE_LENGTH = 3;
export const MAX_DISPLAY_NAME_LENGTH = 32;
export const MAX_WISH_BODY_LENGTH = 300;
export const FAMILY_CODE_PATTERN = /^[a-zA-Z0-9_-]+$/;

export interface FamilySession {
  familyId: string;
  displayName: string;
  uid: string;
}

export interface WishRecord {
  id: string;
  ownerUid: string;
  ownerName: string;
  body: string;
  isClaimed: boolean;
  colorIndex: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WishClaimRecord {
  wishId: string;
  wishOwnerUid: string;
  takerUid: string;
  takerName: string;
  claimedAtMs: number;
}

export interface EnrichedWish extends WishRecord {
  takerUid: string | null;
  takerName: string | null;
}

export type AppTab = 'tree' | 'santa' | 'town';

export const SANTA_MAX_SEATS = 12;

export const SANTA_SHIRT_PALETTE = [
  '#c93a4b',
  '#2f8f6b',
  '#3e6699',
  '#d18d36',
  '#7b4f96',
  '#b8543d',
];

export const SANTA_HAT_PALETTE = [
  '#d93848',
  '#267355',
  '#335580',
  '#d9a441',
  '#6a4282',
  '#2f3b52',
];

export interface SantaPlayerRecord {
  uid: string;
  displayName: string;
  seatIndex: number;
  shirtColor: string;
  hatColor: string;
  wishText: string;
  joinedAtMs: number;
  updatedAtMs: number;
}

export interface SantaStateRecord {
  status: 'lobby' | 'started';
  roundNumber: number;
  allowDuplicatesAndSelf: boolean;
  startedByUid: string;
  startedByName: string;
  updatedAtMs: number;
}

export interface SantaAssignmentRecord {
  takerUid: string;
  takerName: string;
  targetUid: string;
  targetName: string;
  wishText: string;
  roundNumber: number;
  allowDuplicatesAndSelf: boolean;
  assignedAtMs: number;
}

export type ActiveModal =
  | { type: 'none' }
  | { type: 'join_family' }
  | { type: 'write_letter'; editingWish?: EnrichedWish }
  | { type: 'wish_detail'; wishId: string }
  | { type: 'my_gifts' }
  | { type: 'door_exit' }
  | { type: 'santa_join'; preferredSeat?: number }
  | { type: 'santa_card' }
  | { type: 'santa_player_info'; playerUid: string }
  | { type: 'town_tasks'; initialTab?: 'story' | 'daily' | 'tasks' | 'quiz' }
  | { type: 'town_shop'; initialTab?: 'buildings' | 'decor' | 'cottage' | 'character' | 'ornaments' | 'gifts' }
  | { type: 'town_building'; buildingId: string }
  | { type: 'town_cottage'; ownerUid?: string }
  | { type: 'town_games'; initialGame?: 'menu' | 'catch' | 'memory' }
  | { type: 'admin_panel' };

export type TownBuildingId =
  | 'factory'
  | 'bakery'
  | 'post'
  | 'workshop'
  | 'observatory'
  | 'stable';

export type TownDecorId =
  | 'decorRink'
  | 'decorArch'
  | 'decorSnowmen'
  | 'decorLanterns'
  | 'decorTrain'
  | 'decorFireworks';

export interface TownStateRecord {
  factoryLv: number;
  bakeryLv: number;
  postLv: number;
  workshopLv: number;
  observatoryLv: number;
  stableLv: number;
  decorRink: boolean;
  decorArch: boolean;
  decorSnowmen: boolean;
  decorLanterns: boolean;
  decorTrain: boolean;
  decorFireworks: boolean;
  totalContributed: number;
  updatedByUid: string;
  updatedByName: string;
  updatedAtMs: number;
}

export interface TownProfileRecord {
  uid: string;
  displayName: string;
  candies: number;
  totalEarned: number;
  contributedCandies: number;
  cottageLv: number;
  cottageRoofColor: string;
  cottageWallColor: string;
  streakDays: number;
  lastDailyClaimDay: string;
  completedTaskIds: string[];
  answeredQuizIds: string[];
  unlockedItems: string[];
  equippedHat: string;
  equippedScarf: string;
  equippedShirt: string;
  equippedOrnamentShape: string;
  equippedOrnamentPattern: string;
  equippedGiftStyle: string;
  updatedAtMs: number;
}

export type CosmeticSlot =
  | 'hat'
  | 'scarf'
  | 'shirt'
  | 'ornamentShape'
  | 'ornamentPattern'
  | 'giftStyle';

export interface TownBuildingMeta {
  id: TownBuildingId;
  stateKey:
    | 'factoryLv'
    | 'bakeryLv'
    | 'postLv'
    | 'workshopLv'
    | 'observatoryLv'
    | 'stableLv';
  name: string;
  animalName: string;
  animalKind: 'santa' | 'bear' | 'fox' | 'bunny' | 'owl' | 'deer';
  description: string;
  unlockRequirement?: { buildingId: TownBuildingId; minLevel: number; label: string };
  levelCosts: [number, number, number];
  levelLabels: [string, string, string, string];
  position: [number, number];
  rotationY: number;
}

export interface TownDecorMeta {
  id: TownDecorId;
  name: string;
  description: string;
  cost: number;
}

export interface CosmeticItemMeta {
  id: string;
  slot: CosmeticSlot;
  name: string;
  price: number;
  swatch: string;
  accent?: string;
  defaultOwned?: boolean;
}

export interface FestiveTaskMeta {
  id: string;
  title: string;
  description: string;
  reward: number;
}

export interface QuizQuestionMeta {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  reward: number;
}

export interface TownStoryChapterMeta {
  id: string;
  chapterLabel: string;
  title: string;
  heroName: string;
  heroEmoji: string;
  story: string;
  goalLabel: string;
  reward: number;
}

export const BUILDING_LEVEL_KEYS: Record<
  TownBuildingId,
  'factoryLv' | 'bakeryLv' | 'postLv' | 'workshopLv' | 'observatoryLv' | 'stableLv'
> = {
  factory: 'factoryLv',
  bakery: 'bakeryLv',
  post: 'postLv',
  workshop: 'workshopLv',
  observatory: 'observatoryLv',
  stable: 'stableLv',
};

import type {
  CosmeticItemMeta,
  FestiveTaskMeta,
  QuizQuestionMeta,
  TownBuildingId,
  TownBuildingMeta,
  TownDecorMeta,
  TownProfileRecord,
  TownStateRecord,
  TownStoryChapterMeta,
} from '../types/town';

export const DEFAULT_TOWN_STATE: TownStateRecord = {
  factoryLv: 0,
  bakeryLv: 0,
  postLv: 0,
  workshopLv: 0,
  observatoryLv: 0,
  stableLv: 0,
  decorRink: false,
  decorArch: false,
  decorSnowmen: false,
  decorLanterns: false,
  decorTrain: false,
  decorFireworks: false,
  totalContributed: 0,
  updatedByUid: '',
  updatedByName: '',
  updatedAtMs: 0,
};

export function makeDefaultTownProfile(uid: string, displayName: string): TownProfileRecord {
  return {
    uid,
    displayName: displayName || 'Гость',
    candies: 60, // Warm welcome candy gift so new players can immediately upgrade or buy something fun!
    totalEarned: 60,
    contributedCandies: 0,
    cottageLv: 0,
    cottageRoofColor: '#b33d48',
    cottageWallColor: '#f2e4cc',
    streakDays: 0,
    lastDailyClaimDay: '',
    completedTaskIds: [],
    answeredQuizIds: [],
    unlockedItems: [
      'hat_santa',
      'scarf_cream',
      'shirt_crimson',
      'shape_sphere',
      'pattern_solid',
      'gift_classic',
    ],
    equippedHat: 'hat_santa',
    equippedScarf: 'scarf_cream',
    equippedShirt: 'shirt_crimson',
    equippedOrnamentShape: 'shape_sphere',
    equippedOrnamentPattern: 'pattern_solid',
    equippedGiftStyle: 'gift_classic',
    updatedAtMs: 0,
  };
}

export const TOWN_BUILDINGS: TownBuildingMeta[] = [
  {
    id: 'factory',
    stateKey: 'factoryLv',
    name: 'Фабрика подарков',
    animalName: 'Дед Мороз',
    animalKind: 'santa',
    description: 'Главное сердце города — здесь упаковывают все семейные подарки.',
    levelCosts: [45, 90, 150],
    levelLabels: [
      'Заснеженная мастерская',
      'Тёплая кирпичная фабрика',
      'Башня с часами и лентой',
      'Сияющий дворец подарков',
    ],
    position: [0, -6.2],
    rotationY: 0,
  },
  {
    id: 'bakery',
    stateKey: 'bakeryLv',
    name: 'Пекарня Мишки',
    animalName: 'Мишка Потап',
    animalKind: 'bear',
    description: 'Ароматные имбирные пряники, какао с зефирками и тёплый хлеб.',
    unlockRequirement: { buildingId: 'factory', minLevel: 1, label: 'Фабрика ур. 1' },
    levelCosts: [50, 95, 155],
    levelLabels: [
      'Закрытый ларёк',
      'Уютная деревянная пекарня',
      'Пряничная крыша и навес',
      'Сказочная кондитерская',
    ],
    position: [-6.1, -3.4],
    rotationY: 0.58,
  },
  {
    id: 'post',
    stateKey: 'postLv',
    name: 'Почта Лисы',
    animalName: 'Лиса Алиса',
    animalKind: 'fox',
    description: 'Сортирует письма Деду Морозу и отправляет открытки по всему лесу.',
    unlockRequirement: { buildingId: 'bakery', minLevel: 1, label: 'Пекарня ур. 1' },
    levelCosts: [55, 105, 165],
    levelLabels: [
      'Покосившийся ящик',
      'Домик почтальона',
      'Часовая башня и ящики',
      'Главный зимний почтамт',
    ],
    position: [6.1, -3.4],
    rotationY: -0.58,
  },
  {
    id: 'workshop',
    stateKey: 'workshopLv',
    name: 'Мастерская Зайца',
    animalName: 'Заяц Пушок',
    animalKind: 'bunny',
    description: 'Вытачивает деревянные игрушки, волчки и расписных щелкунчиков.',
    unlockRequirement: { buildingId: 'post', minLevel: 1, label: 'Почта ур. 1' },
    levelCosts: [60, 115, 180],
    levelLabels: [
      'Заметённый сарайчик',
      'Яркая столярная',
      'Флюгер-вертушка и чердак',
      'Большая фабрика игрушек',
    ],
    position: [-6.8, 2.7],
    rotationY: 1.15,
  },
  {
    id: 'observatory',
    stateKey: 'observatoryLv',
    name: 'Обсерватория Совы',
    animalName: 'Сова Мудра',
    animalKind: 'owl',
    description: 'Следит за новогодней звездой и предсказывает высоту сугробов.',
    unlockRequirement: { buildingId: 'workshop', minLevel: 1, label: 'Мастерская ур. 1' },
    levelCosts: [65, 125, 190],
    levelLabels: [
      'Старая каменная башня',
      'Башня с куполом',
      'Латунный телескоп и огни',
      'Звёздный шпиль с луной',
    ],
    position: [6.8, 2.7],
    rotationY: -1.15,
  },
  {
    id: 'stable',
    stateKey: 'stableLv',
    name: 'Терем Оленя',
    animalName: 'Олень Буран',
    animalKind: 'deer',
    description: 'Здесь отдыхают северные олени и стоят праздничные сани Деда Мороза.',
    unlockRequirement: { buildingId: 'observatory', minLevel: 1, label: 'Обсерватория ур. 1' },
    levelCosts: [75, 140, 220],
    levelLabels: [
      'Заснеженная ограда',
      'Тёплый деревянный хлев',
      'Навес для саней и венок',
      'Праздничная резиденция саней',
    ],
    position: [0, 6.9],
    rotationY: Math.PI,
  },
];

export const TOWN_DECORATIONS: TownDecorMeta[] = [
  {
    id: 'decorRink',
    name: 'Каток с ёлкой',
    description: 'Ледяная площадь в центре города с нарядной ёлкой и огоньками.',
    cost: 40,
  },
  {
    id: 'decorLanterns',
    name: 'Уличные фонари',
    description: 'Тёплые кованые фонари вдоль всех дорожек города зверей.',
    cost: 55,
  },
  {
    id: 'decorSnowmen',
    name: 'Аллея снеговиков',
    description: 'Весёлые снеговики в шарфиках встречают гостей на площади.',
    cost: 70,
  },
  {
    id: 'decorArch',
    name: 'Сияющая арка',
    description: 'Большая праздничная арка с гирляндами у фабрики подарков.',
    cost: 90,
  },
  {
    id: 'decorTrain',
    name: 'Новогодний паровозик',
    description: 'Игрушечный паровоз с вагончиками весело ездит вокруг площади!',
    cost: 125,
  },
  {
    id: 'decorFireworks',
    name: 'Праздничный салют',
    description: 'Запускает огненные залпы над всем городом при каждом визите.',
    cost: 140,
  },
];

export const COTTAGE_LEVEL_COSTS: [number, number, number] = [35, 75, 125];
export const COTTAGE_LEVEL_LABELS: [string, string, string, string] = [
  'Скромная избушка',
  'Уютный домик с трубой',
  'Двор с ёлочкой и забором',
  'Праздничный терем с гирляндой',
];

export const COTTAGE_ROOF_COLORS = [
  { hex: '#b33d48', label: 'Бордовый' },
  { hex: '#286e52', label: 'Хвойный' },
  { hex: '#345882', label: 'Зимний синий' },
  { hex: '#6f4b8c', label: 'Сливовый' },
  { hex: '#8f4f2f', label: 'Пряничный' },
  { hex: '#b88c32', label: 'Золотой' },
];

export const COTTAGE_WALL_COLORS = [
  { hex: '#f2e4cc', label: 'Крем' },
  { hex: '#d8e3ed', label: 'Иней' },
  { hex: '#e6d3bd', label: 'Дерево' },
  { hex: '#edd8dc', label: 'Зефир' },
  { hex: '#d7e3d3', label: 'Мята' },
  { hex: '#e8d8b7', label: 'Ваниль' },
];

export const COSMETIC_ITEMS: CosmeticItemMeta[] = [
  // HATS (synced to Secret Santa lounge!)
  { id: 'hat_santa', slot: 'hat', name: 'Колпак Санты', price: 0, swatch: '#d93848', defaultOwned: true },
  { id: 'hat_elf', slot: 'hat', name: 'Шапочка эльфа', price: 35, swatch: '#2a8f63' },
  { id: 'hat_blue', slot: 'hat', name: 'Зимняя бини', price: 35, swatch: '#335a8c' },
  { id: 'hat_crown', slot: 'hat', name: 'Золотая корона', price: 85, swatch: '#e8b93a' },
  { id: 'hat_plum', slot: 'hat', name: 'Бархатный колпак', price: 50, swatch: '#73448f' },
  { id: 'hat_frost', slot: 'hat', name: 'Снежный цилиндр', price: 65, swatch: '#4a5d73' },

  // SCARVES (synced to Secret Santa lounge!)
  { id: 'scarf_cream', slot: 'scarf', name: 'Кремовый шарф', price: 0, swatch: '#f4efe6', defaultOwned: true },
  { id: 'scarf_red', slot: 'scarf', name: 'Ягодный шарф', price: 25, swatch: '#d43f52' },
  { id: 'scarf_mint', slot: 'scarf', name: 'Хвойный шарф', price: 25, swatch: '#2e8b6a' },
  { id: 'scarf_gold', slot: 'scarf', name: 'Золотой шарф', price: 45, swatch: '#e6b23e' },
  { id: 'scarf_sky', slot: 'scarf', name: 'Морозный шарф', price: 35, swatch: '#5aa0d9' },

  // SWEATERS (synced to Secret Santa lounge!)
  { id: 'shirt_crimson', slot: 'shirt', name: 'Алый свитер', price: 0, swatch: '#c93a4b', defaultOwned: true },
  { id: 'shirt_pine', slot: 'shirt', name: 'Еловый свитер', price: 30, swatch: '#2f8f6b' },
  { id: 'shirt_navy', slot: 'shirt', name: 'Северный синий', price: 30, swatch: '#3e6699' },
  { id: 'shirt_amber', slot: 'shirt', name: 'Имбирный пряник', price: 40, swatch: '#d18d36' },
  { id: 'shirt_royal', slot: 'shirt', name: 'Сливовый бархат', price: 45, swatch: '#7b4f96' },

  // ORNAMENT SHAPES (synced to Wish Tree!)
  { id: 'shape_sphere', slot: 'ornamentShape', name: 'Классический шар', price: 0, swatch: '#d94557', defaultOwned: true },
  { id: 'shape_star', slot: 'ornamentShape', name: 'Вифлеемская звезда', price: 55, swatch: '#f0c441' },
  { id: 'shape_drop', slot: 'ornamentShape', name: 'Ледяная сосулька', price: 50, swatch: '#5ab4e0' },
  { id: 'shape_gem', slot: 'ornamentShape', name: 'Кристалл-фонарик', price: 70, swatch: '#9266d6' },

  // ORNAMENT PATTERNS (synced to Wish Tree!)
  { id: 'pattern_solid', slot: 'ornamentPattern', name: 'Гладкий глянец', price: 0, swatch: '#c94052', defaultOwned: true },
  { id: 'pattern_stripe', slot: 'ornamentPattern', name: 'Леденцовые полоски', price: 40, swatch: '#d93848', accent: '#fff4de' },
  { id: 'pattern_dots', slot: 'ornamentPattern', name: 'Золотой горошек', price: 45, swatch: '#2f6b99', accent: '#ffd766' },
  { id: 'pattern_snow', slot: 'ornamentPattern', name: 'Зимний узор', price: 55, swatch: '#267355', accent: '#eaf6ff' },

  // GIFT BOX STYLES
  { id: 'gift_classic', slot: 'giftStyle', name: 'Классический бант', price: 0, swatch: '#c94052', accent: '#fff0cc', defaultOwned: true },
  { id: 'gift_royal', slot: 'giftStyle', name: 'Королевский синий', price: 40, swatch: '#335a8c', accent: '#f5d273' },
  { id: 'gift_emerald', slot: 'giftStyle', name: 'Изумрудный бархат', price: 45, swatch: '#267355', accent: '#ffd766' },
  { id: 'gift_candy', slot: 'giftStyle', name: 'Сахарный леденец', price: 50, swatch: '#e66e85', accent: '#fff8ec' },
  { id: 'gift_gold', slot: 'giftStyle', name: 'Золотой сюрприз', price: 80, swatch: '#e0aa36', accent: '#fff7e0' },
];

export const DAILY_STREAK_REWARDS = [20, 30, 40, 55, 70, 90, 120];

export const FESTIVE_TASKS: FestiveTaskMeta[] = [
  {
    id: 'task_visit_town',
    title: 'Посетить город зверей',
    description: 'Загляните на заснеженную площадь впервые.',
    reward: 25,
  },
  {
    id: 'task_write_wish',
    title: 'Написать письмо Деду Морозу',
    description: 'Повесьте хотя бы один свой шарик на семейную ёлку.',
    reward: 40,
  },
  {
    id: 'task_claim_wish',
    title: 'Стать волшебником',
    description: 'Выберите желание другого участника под ёлкой.',
    reward: 50,
  },
  {
    id: 'task_join_santa',
    title: 'Сесть на диван у Санты',
    description: 'Присоединитесь к комнате «Тайный Санта».',
    reward: 35,
  },
  {
    id: 'task_switch_style',
    title: 'Попробовать стиль рисунка',
    description: 'Переключите стиль на Карандаш, Фломастер или Акварель.',
    reward: 20,
  },
  {
    id: 'task_garland_mode',
    title: 'Настроить гирлянду',
    description: 'Выберите любой режим свечения праздничной гирлянды.',
    reward: 20,
  },
  {
    id: 'task_upgrade_building',
    title: 'Помочь городу зверей',
    description: 'Улучшите фабрику подарков или любое здание на площади.',
    reward: 45,
  },
  {
    id: 'task_upgrade_cottage',
    title: 'Обустроить свой домик',
    description: 'Повысьте уровень личного домика в городе.',
    reward: 40,
  },
];

export const QUIZ_QUESTIONS: QuizQuestionMeta[] = [
  {
    id: 'q_tree',
    question: 'Какое дерево в России традиционно наряжают на Новый год?',
    options: ['Берёзу', 'Ёлку', 'Дуб', 'Клён'],
    correctIndex: 1,
    reward: 18,
  },
  {
    id: 'q_santa_city',
    question: 'В каком российском городе находится официальная резиденция Деда Мороза?',
    options: ['Великий Устюг', 'Кострома', 'Казань', 'Суздаль'],
    correctIndex: 0,
    reward: 22,
  },
  {
    id: 'q_snegurochka',
    question: 'Кто помогает Деду Морозу и считается его внучкой?',
    options: ['Баба Яга', 'Зимушка', 'Снегурочка', 'Метелица'],
    correctIndex: 2,
    reward: 18,
  },
  {
    id: 'q_rudolph',
    question: 'Какая особенность у самого знаменитого северного оленя Рудольфа?',
    options: ['Серебряные копыта', 'Светящийся красный нос', 'Крылья', 'Синяя грива'],
    correctIndex: 1,
    reward: 20,
  },
  {
    id: 'q_mandarin',
    question: 'Какой фрукт чаще всего ассоциируется с ароматом Нового года?',
    options: ['Банан', 'Мандарин', 'Ананас', 'Груша'],
    correctIndex: 1,
    reward: 18,
  },
  {
    id: 'q_clock',
    question: 'Сколько ударов отбивают кремлёвские куранты в новогоднюю полночь?',
    options: ['10', '11', '12', '24'],
    correctIndex: 2,
    reward: 18,
  },
  {
    id: 'q_riddle_snow',
    question: 'Загадка: Белая звёздочка с неба упала, мне на ладошку легла и пропала. Что это?',
    options: ['Снежинка', 'Капля', 'Искра', 'Пушинка'],
    correctIndex: 0,
    reward: 20,
  },
  {
    id: 'q_riddle_icicle',
    question: 'Загадка: Висит за окошком кулёк ледяной, он полон капели и пахнет весной.',
    options: ['Фонарь', 'Сосулька', 'Колокольчик', 'Шар'],
    correctIndex: 1,
    reward: 22,
  },
  {
    id: 'q_kostroma',
    question: 'Какой город называют родиной Снегурочки?',
    options: ['Тверь', 'Владимир', 'Кострома', 'Ярославль'],
    correctIndex: 2,
    reward: 25,
  },
  {
    id: 'q_snowman_nose',
    question: 'Из чего по традиции делают нос снеговику?',
    options: ['Из шишки', 'Из морковки', 'Из картошки', 'Из сосульки'],
    correctIndex: 1,
    reward: 18,
  },
];

export function getCosmeticById(id: string): CosmeticItemMeta | undefined {
  return COSMETIC_ITEMS.find((item) => item.id === id);
}

export function getBuildingLevel(state: TownStateRecord, id: TownBuildingId): number {
  const meta = TOWN_BUILDINGS.find((b) => b.id === id);
  if (!meta) return 0;
  return state[meta.stateKey];
}

export function isBuildingUnlocked(state: TownStateRecord, id: TownBuildingId): boolean {
  const meta = TOWN_BUILDINGS.find((b) => b.id === id);
  if (!meta || !meta.unlockRequirement) return true;
  return getBuildingLevel(state, meta.unlockRequirement.buildingId) >= meta.unlockRequirement.minLevel;
}

export function getTodayDayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayDayKey(now = new Date()): string {
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  return getTodayDayKey(prev);
}

export function getDailyRewardAmount(streakDaysAfterClaim: number): number {
  const idx = Math.max(0, Math.min(DAILY_STREAK_REWARDS.length - 1, streakDaysAfterClaim - 1));
  return DAILY_STREAK_REWARDS[idx];
}

export const TOWN_STORY_CHAPTERS: TownStoryChapterMeta[] = [
  {
    id: 'story_ch1',
    chapterLabel: 'Глава 1',
    title: 'Погасшая звезда',
    heroName: 'Дед Мороз',
    heroEmoji: '🎅',
    story:
      'Ночная метель засыпала Город зверей, и часы на Фабрике подарков остановились. Расчистите двор и зажгите первое окно — праздник спасём всей семьёй!',
    goalLabel: 'Восстановить «Фабрику подарков» до ур. 1',
    reward: 25,
  },
  {
    id: 'story_ch2',
    chapterLabel: 'Глава 2',
    title: 'Аромат корицы',
    heroName: 'Мишка Потап',
    heroEmoji: '🐻',
    story:
      'Шестерёнки на фабрике снова крутятся, но мастера продрогли на морозе. Пора затопить печь в пекарне — горячее какао и пряники согреют весь город!',
    goalLabel: 'Восстановить «Пекарню Мишки» до ур. 1',
    reward: 30,
  },
  {
    id: 'story_ch3',
    chapterLabel: 'Глава 3',
    title: 'Снежная почта',
    heroName: 'Лиса Алиса',
    heroEmoji: '🦊',
    story:
      'Пока бушевала буря, письма с желаниями разлетелись по сугробам. Помогите открыть почту, чтобы ни одно новогоднее желание не потерялось!',
    goalLabel: 'Восстановить «Почту Лисы» до ур. 1',
    reward: 35,
  },
  {
    id: 'story_ch4',
    chapterLabel: 'Глава 4',
    title: 'Фабрика игрушек',
    heroName: 'Заяц Пушок',
    heroEmoji: '🐰',
    story:
      'Все списки подарков уже у нас на руках! Откройте мастерскую Зайца — он уже точит деревянных лошадок, волчки и расписных щелкунчиков.',
    goalLabel: 'Восстановить «Мастерскую Зайца» до ур. 1',
    reward: 40,
  },
  {
    id: 'story_ch5',
    chapterLabel: 'Глава 5',
    title: 'Звёздный путь',
    heroName: 'Сова Мудра',
    heroEmoji: '🦉',
    story:
      'Над зимним лесом сгустились облака, и саням нужен яркий ориентир. Поднимите купол обсерватории, чтобы Сова зажгла путеводную звезду!',
    goalLabel: 'Восстановить «Обсерваторию Совы» до ур. 1',
    reward: 45,
  },
  {
    id: 'story_ch6',
    chapterLabel: 'Глава 6',
    title: 'Золотые бубенцы',
    heroName: 'Олень Буран',
    heroEmoji: '🦌',
    story:
      'Почти всё готово к дальнему полёту! Осталось утеплить Терем Оленя, чтобы северные олени отдохнули и запрягли праздничные сани.',
    goalLabel: 'Восстановить «Терем Оленя» до ур. 1',
    reward: 55,
  },
  {
    id: 'story_ch7',
    chapterLabel: 'Финал',
    title: 'Город снова сияет!',
    heroName: 'Все жители города',
    heroEmoji: '✨',
    story:
      'Все зверята снова вместе, а сани ждут полуночи! Улучшайте здания дальше и украшайте площадь — доведите общий уровень зданий до 12 или откройте 3 украшения.',
    goalLabel: 'Суммарный ур. зданий ≥ 12 или 3+ украшения площади',
    reward: 90,
  },
];

export function isStoryChapterComplete(chapterId: string, state: TownStateRecord): boolean {
  switch (chapterId) {
    case 'story_ch1':
      return state.factoryLv >= 1;
    case 'story_ch2':
      return state.bakeryLv >= 1;
    case 'story_ch3':
      return state.postLv >= 1;
    case 'story_ch4':
      return state.workshopLv >= 1;
    case 'story_ch5':
      return state.observatoryLv >= 1;
    case 'story_ch6':
      return state.stableLv >= 1;
    case 'story_ch7': {
      const allBuildingsRestored =
        state.factoryLv >= 1 &&
        state.bakeryLv >= 1 &&
        state.postLv >= 1 &&
        state.workshopLv >= 1 &&
        state.observatoryLv >= 1 &&
        state.stableLv >= 1;
      const totalLv =
        state.factoryLv +
        state.bakeryLv +
        state.postLv +
        state.workshopLv +
        state.observatoryLv +
        state.stableLv;
      const decorCount = [
        state.decorRink,
        state.decorArch,
        state.decorSnowmen,
        state.decorLanterns,
        state.decorTrain,
        state.decorFireworks,
      ].filter(Boolean).length;
      return allBuildingsRestored && (totalLv >= 12 || decorCount >= 3);
    }
    default:
      return false;
  }
}

export function getStoryProgressSummary(
  state: TownStateRecord,
  completedTaskIds: string[] = [],
): {
  activeChapter: TownStoryChapterMeta;
  completedCount: number;
  claimedCount: number;
  hasClaimableReward: boolean;
  allFinished: boolean;
} {
  let completedCount = 0;
  let claimedCount = 0;
  let hasClaimableReward = false;
  let activeChapter: TownStoryChapterMeta | null = null;

  for (const ch of TOWN_STORY_CHAPTERS) {
    const done = isStoryChapterComplete(ch.id, state);
    const claimed = completedTaskIds.includes(ch.id);
    if (done) completedCount += 1;
    if (claimed) claimedCount += 1;
    if (done && !claimed) hasClaimableReward = true;
    if (!activeChapter && (!done || !claimed)) {
      activeChapter = ch;
    }
  }

  return {
    activeChapter: activeChapter ?? TOWN_STORY_CHAPTERS[TOWN_STORY_CHAPTERS.length - 1],
    completedCount,
    claimedCount,
    hasClaimableReward,
    allFinished: claimedCount === TOWN_STORY_CHAPTERS.length,
  };
}

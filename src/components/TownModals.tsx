import { useEffect, useState } from 'react';
import {
  BookOpen,
  Candy,
  Check,
  Gift,
  HelpCircle,
  Home,
  Lock,
  Palette,
  Shirt,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  COSMETIC_ITEMS,
  COTTAGE_LEVEL_COSTS,
  COTTAGE_LEVEL_LABELS,
  COTTAGE_ROOF_COLORS,
  COTTAGE_WALL_COLORS,
  DAILY_STREAK_REWARDS,
  FESTIVE_TASKS,
  getBuildingLevel,
  getDailyRewardAmount,
  getStoryProgressSummary,
  getTodayDayKey,
  isBuildingUnlocked,
  isStoryChapterComplete,
  QUIZ_QUESTIONS,
  TOWN_BUILDINGS,
  TOWN_DECORATIONS,
  TOWN_STORY_CHAPTERS,
} from '../lib/townCatalog';
import type {
  TownBuildingId,
  TownDecorId,
  TownProfileRecord,
  TownStateRecord,
} from '../types/town';
import type { ActiveModal } from '../types/wishlist';
import { MemoryMatchGame } from './MemoryMatchGame';
import { SnowflakeCatchGame } from './SnowflakeCatchGame';

interface TownModalsProps {
  modal: ActiveModal;
  onClose: () => void;
  townState: TownStateRecord;
  myProfile: TownProfileRecord | null;
  allProfiles: TownProfileRecord[];
  taskEligibility: Record<string, boolean>;
  busy: boolean;
  error: string | null;
  onClaimDaily: () => void;
  onClaimTask: (taskId: string, reward: number) => void;
  onAnswerQuiz: (quizId: string, isCorrect: boolean, reward: number) => void;
  onUpgradeBuilding: (buildingId: TownBuildingId) => void;
  onBuyDecor: (decorId: TownDecorId) => void;
  onUpgradeCottage: () => void;
  onUpdateCottageColors: (roof: string, wall: string) => void;
  onBuyOrEquipCosmetic: (itemId: string) => void;
  onGrantMiniGameReward: (amount: number, gameLabel: string) => void;
}

export function TownModals({
  modal,
  onClose,
  townState,
  myProfile,
  allProfiles,
  taskEligibility,
  busy,
  error,
  onClaimDaily,
  onClaimTask,
  onAnswerQuiz,
  onUpgradeBuilding,
  onBuyDecor,
  onUpgradeCottage,
  onUpdateCottageColors,
  onBuyOrEquipCosmetic,
  onGrantMiniGameReward,
}: TownModalsProps) {
  const [tasksTab, setTasksTab] = useState<'story' | 'daily' | 'tasks' | 'quiz'>('story');
  const [shopTab, setShopTab] = useState<
    'buildings' | 'decor' | 'cottage' | 'character' | 'ornaments' | 'gifts'
  >('buildings');
  const [gameMode, setGameMode] = useState<'menu' | 'catch' | 'memory'>('menu');
  const [wrongQuizId, setWrongQuizId] = useState<string | null>(null);

  useEffect(() => {
    if (modal.type === 'town_tasks' && modal.initialTab) setTasksTab(modal.initialTab);
    if (modal.type === 'town_shop' && modal.initialTab) setShopTab(modal.initialTab);
    if (modal.type === 'town_games') setGameMode(modal.initialGame ?? 'menu');
    setWrongQuizId(null);
  }, [modal]);

  if (
    modal.type !== 'town_tasks' &&
    modal.type !== 'town_shop' &&
    modal.type !== 'town_building' &&
    modal.type !== 'town_cottage' &&
    modal.type !== 'town_games'
  ) {
    return null;
  }

  const candies = myProfile?.candies ?? 0;
  const todayKey = getTodayDayKey();
  const dailyClaimed = myProfile?.lastDailyClaimDay === todayKey;
  const nextStreakDay = dailyClaimed
    ? myProfile?.streakDays ?? 1
    : Math.min(7, (myProfile?.streakDays ?? 0) + 1);
  const nextDailyReward = getDailyRewardAmount(nextStreakDay);

  const renderCosmeticRow = (slot: 'hat' | 'scarf' | 'shirt' | 'ornamentShape' | 'ornamentPattern' | 'giftStyle', label: string) => {
    const list = COSMETIC_ITEMS.filter((i) => i.slot === slot);
    const equippedId =
      slot === 'hat'
        ? myProfile?.equippedHat
        : slot === 'scarf'
          ? myProfile?.equippedScarf
          : slot === 'shirt'
            ? myProfile?.equippedShirt
            : slot === 'ornamentShape'
              ? myProfile?.equippedOrnamentShape
              : slot === 'ornamentPattern'
                ? myProfile?.equippedOrnamentPattern
                : myProfile?.equippedGiftStyle;

    return (
      <div className="space-y-1.5">
        <div className="text-xs font-extrabold text-[#3c445c]">{label}</div>
        <div className="grid grid-cols-2 gap-2">
          {list.map((item) => {
            const owned = Boolean(
              item.defaultOwned || myProfile?.unlockedItems.includes(item.id),
            );
            const active = equippedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => onBuyOrEquipCosmetic(item.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border-2 px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#2f8f6b] bg-[#e6f6ef] text-[#1e684c]'
                    : 'border-[#dfd2bd] bg-white text-[#232a45] hover:border-[#b59f7e]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                    style={{
                      background: item.accent
                        ? `linear-gradient(135deg, ${item.swatch} 50%, ${item.accent} 50%)`
                        : item.swatch,
                    }}
                  />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="shrink-0 tabular-nums text-[11px] font-extrabold">
                  {active ? (
                    <Check className="h-3.5 w-3.5 text-[#2f8f6b]" />
                  ) : owned ? (
                    'Надеть'
                  ) : (
                    `🍬 ${item.price}`
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f141e]/68 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative max-h-[88dvh] w-full max-w-[560px] overflow-y-auto rounded-2xl border-2 border-[#d9cdb8] bg-[#fff8ec] p-5 text-[#232a45] shadow-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть окно"
          className="absolute right-3.5 top-3.5 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#606880] hover:bg-[#efe4d0] hover:text-[#232a45]"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Candy balance pill inside town modals */}
        {myProfile && (
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-xl bg-[#f5e6c8] px-3 py-1 text-xs font-extrabold text-[#7d4916] tabular-nums">
            <Candy className="h-4 w-4 text-[#d44455]" aria-hidden="true" />
            Ваши конфеты: {candies}
          </div>
        )}

        {/* 1. TASKS / DAILY / QUIZ */}
        {modal.type === 'town_tasks' && (
          <div className="space-y-4">
            <h2 className="font-display pr-8 text-3xl text-[#c73549]">Задания и награды</h2>
            <div className="flex flex-wrap gap-1 rounded-xl bg-[#f0e5d1] p-1">
              {[
                { id: 'story' as const, label: 'Сюжет' },
                { id: 'daily' as const, label: 'Каждый день' },
                { id: 'tasks' as const, label: 'Дела' },
                { id: 'quiz' as const, label: 'Викторина' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTasksTab(t.id)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-extrabold transition-colors whitespace-nowrap ${
                    tasksTab === t.id
                      ? 'bg-[#fff8ec] text-[#232a45] shadow-sm'
                      : 'text-[#5b6278] hover:text-[#232a45]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tasksTab === 'story' && (() => {
              const summary = getStoryProgressSummary(townState, myProfile?.completedTaskIds ?? []);
              const progressPct = Math.round(
                (summary.completedCount / TOWN_STORY_CHAPTERS.length) * 100,
              );
              return (
                <div className="space-y-3">
                  <div className="rounded-xl border border-[#dfd2bd] bg-[#fff3d9] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#6b3d12]">
                      <span className="inline-flex items-center gap-1.5">
                        <BookOpen className="h-4 w-4 text-[#c73549]" aria-hidden="true" />
                        История «Спасение Нового года»
                      </span>
                      <span className="tabular-nums">
                        {summary.completedCount}/{TOWN_STORY_CHAPTERS.length}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e6d5b8]">
                      <div
                        className="h-full rounded-full bg-[#2f8f6b] transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    {summary.allFinished && (
                      <div className="mt-2 text-xs font-extrabold text-[#247254]">
                        Поздравляем! Ваша семья полностью спасла праздник в Городе зверей!
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {TOWN_STORY_CHAPTERS.map((ch, idx) => {
                      const done = isStoryChapterComplete(ch.id, townState);
                      const claimed = Boolean(myProfile?.completedTaskIds.includes(ch.id));
                      const isCurrent = ch.id === summary.activeChapter.id && !claimed;
                      const allPrevDone = TOWN_STORY_CHAPTERS.slice(0, idx).every((prev) =>
                        isStoryChapterComplete(prev.id, townState),
                      );
                      const unlocked = allPrevDone;

                      return (
                        <div
                          key={ch.id}
                          className={`rounded-xl border-2 p-3 transition-colors ${
                            isCurrent
                              ? 'border-[#e4475b] bg-white shadow-sm'
                              : claimed
                                ? 'border-[#b9e0cf] bg-[#f2fbf7]'
                                : done
                                  ? 'border-[#ffd76a] bg-[#fffdf5]'
                                  : unlocked
                                    ? 'border-[#dfd2bd] bg-white'
                                    : 'border-[#e6dfd2] bg-[#f6f1e8] opacity-75'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-base leading-none" aria-hidden="true">
                                  {unlocked ? ch.heroEmoji : '🔒'}
                                </span>
                                <span className="text-xs font-extrabold text-[#232a45]">
                                  {ch.chapterLabel}: {ch.title}
                                </span>
                                <span className="text-[11px] font-bold text-[#7d4916]">
                                  · {ch.heroName}
                                </span>
                              </div>
                              {unlocked ? (
                                <>
                                  <p className="text-xs font-medium leading-relaxed text-[#464e66]">
                                    «{ch.story}»
                                  </p>
                                  <div className="text-[11px] font-extrabold text-[#2f8f6b]">
                                    Цель: {ch.goalLabel}
                                  </div>
                                </>
                              ) : (
                                <p className="text-[11px] font-medium text-[#6f7485]">
                                  Откроется после выполнения предыдущей главы.
                                </p>
                              )}
                            </div>
                            <div className="shrink-0">
                              {claimed ? (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-[#e6f6ef] px-2 py-1 text-[11px] font-extrabold text-[#247254]">
                                  <Check className="h-3.5 w-3.5" />
                                  Пройдено
                                </span>
                              ) : done ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => onClaimTask(ch.id, ch.reward)}
                                  className="rounded-lg bg-[#e4475b] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#c73549] disabled:opacity-50"
                                >
                                  Забрать +{ch.reward}
                                </button>
                              ) : (
                                <span className="inline-flex items-center rounded-lg bg-[#f3ead9] px-2 py-1 text-[11px] font-extrabold text-[#7d4916] tabular-nums">
                                  🍬 +{ch.reward}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {tasksTab === 'daily' && (
              <div className="space-y-3">
                <p className="text-xs font-semibold leading-relaxed text-[#4d556e]">
                  Заходите каждый день, чтобы растить серию входов и получать больше конфет!
                </p>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                  {DAILY_STREAK_REWARDS.map((amt, idx) => {
                    const dayNum = idx + 1;
                    const done = dailyClaimed
                      ? dayNum <= (myProfile?.streakDays ?? 0)
                      : dayNum <= (myProfile?.streakDays ?? 0);
                    const isNext = !dailyClaimed && dayNum === nextStreakDay;
                    return (
                      <div
                        key={dayNum}
                        className={`flex flex-col items-center rounded-xl border-2 p-2 text-center ${
                          isNext
                            ? 'border-[#e4475b] bg-[#ffeff1]'
                            : done
                              ? 'border-[#2f8f6b] bg-[#e6f6ef]'
                              : 'border-[#e0d4be] bg-white'
                        }`}
                      >
                        <span className="text-[10px] font-extrabold text-[#5a6278]">Д{dayNum}</span>
                        <span className="mt-1 text-xs font-extrabold text-[#232a45] tabular-nums">
                          +{amt}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={busy || dailyClaimed}
                  onClick={onClaimDaily}
                  className="w-full rounded-xl bg-[#2f8f6b] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#247254] disabled:opacity-55"
                >
                  {dailyClaimed
                    ? 'Сегодняшняя награда уже получена'
                    : `Забрать награду дня (+${nextDailyReward} конфет)`}
                </button>
              </div>
            )}

            {tasksTab === 'tasks' && (
              <div className="space-y-2">
                {FESTIVE_TASKS.map((task) => {
                  const completed = Boolean(myProfile?.completedTaskIds.includes(task.id));
                  const eligible = Boolean(taskEligibility[task.id]);
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#dfd2bd] bg-white px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#232a45]">{task.title}</div>
                        <div className="text-[11px] font-medium text-[#5c647a]">{task.description}</div>
                      </div>
                      {completed ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#e6f6ef] px-2.5 py-1 text-[11px] font-extrabold text-[#247254]">
                          <Check className="h-3.5 w-3.5" />
                          Готово
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || !eligible}
                          onClick={() => onClaimTask(task.id, task.reward)}
                          className="shrink-0 rounded-lg bg-[#e4475b] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#c73549] disabled:bg-[#d8d0c4] disabled:text-[#6e6a63]"
                        >
                          {eligible ? `Забрать +${task.reward}` : `🍬 +${task.reward}`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tasksTab === 'quiz' && (
              <div className="space-y-3">
                {QUIZ_QUESTIONS.map((q) => {
                  const answered = Boolean(myProfile?.answeredQuizIds.includes(q.id));
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-[#dfd2bd] bg-white p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 text-xs font-extrabold text-[#232a45]">
                          <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#c73549]" />
                          <span>{q.question}</span>
                        </div>
                        <span className="shrink-0 text-[11px] font-extrabold text-[#2f8f6b] tabular-nums">
                          {answered ? '✓' : `+${q.reward}`}
                        </span>
                      </div>
                      {!answered ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          {q.options.map((opt, idx) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                if (idx === q.correctIndex) {
                                  setWrongQuizId(null);
                                  onAnswerQuiz(q.id, true, q.reward);
                                } else {
                                  setWrongQuizId(q.id);
                                  onAnswerQuiz(q.id, false, 0);
                                }
                              }}
                              className="rounded-lg border border-[#dfd2bd] bg-[#fffaf2] px-2.5 py-1.5 text-left text-xs font-bold text-[#232a45] hover:border-[#2f8f6b] hover:bg-[#edf8f3]"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] font-bold text-[#2f8f6b]">
                          Верный ответ: {q.options[q.correctIndex]}
                        </div>
                      )}
                      {wrongQuizId === q.id && !answered && (
                        <div className="text-[11px] font-bold text-[#c73549]">
                          Почти! Попробуйте другой вариант.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 2. SHOP & CUSTOMIZATION */}
        {modal.type === 'town_shop' && (
          <div className="space-y-4">
            <h2 className="font-display pr-8 text-3xl text-[#c73549]">Магазин и стиль</h2>
            <div className="flex flex-wrap gap-1 rounded-xl bg-[#f0e5d1] p-1">
              {[
                { id: 'buildings' as const, label: 'Здания', icon: Store },
                { id: 'decor' as const, label: 'Декор', icon: Sparkles },
                { id: 'cottage' as const, label: 'Домик', icon: Home },
                { id: 'character' as const, label: 'Наряд', icon: Shirt },
                { id: 'ornaments' as const, label: 'Шарики', icon: Palette },
                { id: 'gifts' as const, label: 'Подарки', icon: Gift },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setShopTab(t.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-extrabold transition-colors ${
                      shopTab === t.id
                        ? 'bg-[#fff8ec] text-[#232a45] shadow-sm'
                        : 'text-[#5b6278] hover:text-[#232a45]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {shopTab === 'buildings' && (
              <div className="space-y-2.5">
                {TOWN_BUILDINGS.map((b) => {
                  const lv = getBuildingLevel(townState, b.id);
                  const unlocked = isBuildingUnlocked(townState, b.id);
                  const nextCost = lv < 3 ? b.levelCosts[lv] : 0;
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-[#dfd2bd] bg-white p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold text-[#232a45]">
                            {b.name} · <span className="text-[#2f8f6b]">Ур. {lv}/3</span>
                          </div>
                          <div className="text-[11px] font-medium text-[#5c647a]">
                            Житель: {b.animalName} — {b.levelLabels[lv]}
                          </div>
                        </div>
                        {lv >= 3 ? (
                          <span className="rounded-lg bg-[#e6f6ef] px-2.5 py-1 text-[11px] font-extrabold text-[#247254]">
                            Максимум
                          </span>
                        ) : !unlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#edf0f5] px-2.5 py-1 text-[11px] font-bold text-[#606a80]">
                            <Lock className="h-3 w-3" />
                            {b.unlockRequirement?.label}
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || candies < nextCost}
                            onClick={() => onUpgradeBuilding(b.id)}
                            className="shrink-0 rounded-lg bg-[#e4475b] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#c73549] disabled:opacity-45"
                          >
                            Улучшить 🍬 {nextCost}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {shopTab === 'decor' && (
              <div className="space-y-2">
                {TOWN_DECORATIONS.map((d) => {
                  const owned = townState[d.id];
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#dfd2bd] bg-white p-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#232a45]">{d.name}</div>
                        <div className="text-[11px] font-medium text-[#5c647a]">{d.description}</div>
                      </div>
                      {owned ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#e6f6ef] px-2.5 py-1 text-[11px] font-extrabold text-[#247254]">
                          <Check className="h-3.5 w-3.5" />
                          Открыто
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || candies < d.cost}
                          onClick={() => onBuyDecor(d.id)}
                          className="shrink-0 rounded-lg bg-[#2f8f6b] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#247254] disabled:opacity-45"
                        >
                          🍬 {d.cost}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {shopTab === 'cottage' && myProfile && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#dfd2bd] bg-white p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-extrabold text-[#232a45]">
                      Личный домик · Ур. {myProfile.cottageLv}/3
                    </div>
                    <div className="text-xs text-[#5c647a]">
                      {COTTAGE_LEVEL_LABELS[myProfile.cottageLv]}
                    </div>
                  </div>
                  {myProfile.cottageLv < 3 ? (
                    <button
                      type="button"
                      disabled={busy || candies < COTTAGE_LEVEL_COSTS[myProfile.cottageLv]}
                      onClick={onUpgradeCottage}
                      className="rounded-xl bg-[#e4475b] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#c73549] disabled:opacity-45"
                    >
                      Улучшить 🍬 {COTTAGE_LEVEL_COSTS[myProfile.cottageLv]}
                    </button>
                  ) : (
                    <span className="rounded-lg bg-[#e6f6ef] px-2.5 py-1 text-xs font-extrabold text-[#247254]">
                      Максимум
                    </span>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-extrabold text-[#3c445c]">Цвет крыши</div>
                  <div className="flex flex-wrap gap-2">
                    {COTTAGE_ROOF_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateCottageColors(c.hex, myProfile.cottageWallColor)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-bold ${
                          myProfile.cottageRoofColor === c.hex
                            ? 'border-[#232a45] bg-white'
                            : 'border-transparent bg-[#f2e8d6]'
                        }`}
                      >
                        <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: c.hex }} />
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-extrabold text-[#3c445c]">Цвет стен</div>
                  <div className="flex flex-wrap gap-2">
                    {COTTAGE_WALL_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        disabled={busy}
                        onClick={() => onUpdateCottageColors(myProfile.cottageRoofColor, c.hex)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-bold ${
                          myProfile.cottageWallColor === c.hex
                            ? 'border-[#232a45] bg-white'
                            : 'border-transparent bg-[#f2e8d6]'
                        }`}
                      >
                        <span className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ backgroundColor: c.hex }} />
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {shopTab === 'character' && (
              <div className="space-y-4">
                <p className="text-[11px] font-semibold text-[#5c647a]">
                  Выбранная шапочка, шарф и свитер автоматически отображаются на вашем персонаже в «Тайном Санте»!
                </p>
                {renderCosmeticRow('hat', 'Шапочки')}
                {renderCosmeticRow('scarf', 'Шарфы')}
                {renderCosmeticRow('shirt', 'Свитера')}
              </div>
            )}

            {shopTab === 'ornaments' && (
              <div className="space-y-4">
                <p className="text-[11px] font-semibold text-[#5c647a]">
                  Ваш стиль шариков запоминается для новогодней ёлки желаний!
                </p>
                {renderCosmeticRow('ornamentShape', 'Формы шариков')}
                {renderCosmeticRow('ornamentPattern', 'Узоры')}
              </div>
            )}

            {shopTab === 'gifts' && (
              <div className="space-y-4">
                <p className="text-[11px] font-semibold text-[#5c647a]">
                  Выберите праздничную упаковку, ленту и бантик для своих подарков!
                </p>
                {renderCosmeticRow('giftStyle', 'Упаковка и банты')}
              </div>
            )}
          </div>
        )}

        {/* 3. DIRECT BUILDING MODAL */}
        {modal.type === 'town_building' && (() => {
          const b = TOWN_BUILDINGS.find((x) => x.id === modal.buildingId);
          if (!b) return null;
          const lv = getBuildingLevel(townState, b.id);
          const unlocked = isBuildingUnlocked(townState, b.id);
          const nextCost = lv < 3 ? b.levelCosts[lv] : 0;
          return (
            <div className="space-y-3">
              <h2 className="font-display pr-8 text-3xl text-[#c73549]">{b.name}</h2>
              <p className="text-sm font-semibold text-[#4d556e]">{b.description}</p>
              <div className="rounded-xl border border-[#dfd2bd] bg-white p-3.5 text-xs space-y-1">
                <div className="font-extrabold text-[#232a45]">Житель: {b.animalName}</div>
                <div className="font-bold text-[#2f8f6b]">Текущий уровень: {lv} из 3 — {b.levelLabels[lv]}</div>
                {lv < 3 && (
                  <div className="text-[#5c647a]">Следующий этап: {b.levelLabels[lv + 1]}</div>
                )}
              </div>
              {lv >= 3 ? (
                <div className="rounded-xl bg-[#e6f6ef] px-4 py-2.5 text-center text-sm font-extrabold text-[#247254]">
                  Здание полностью восстановлено и сияет!
                </div>
              ) : !unlocked ? (
                <div className="rounded-xl bg-[#edf0f5] px-4 py-2.5 text-center text-sm font-bold text-[#5c647a]">
                  Сначала улучшите: {b.unlockRequirement?.label}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy || candies < nextCost}
                  onClick={() => onUpgradeBuilding(b.id)}
                  className="w-full rounded-xl bg-[#e4475b] px-4 py-3 text-sm font-extrabold text-white hover:bg-[#c73549] disabled:opacity-45"
                >
                  Восстановить до ур. {lv + 1} · 🍬 {nextCost}
                </button>
              )}
            </div>
          );
        })()}

        {/* 4. DIRECT COTTAGE MODAL */}
        {modal.type === 'town_cottage' && (() => {
          const target = allProfiles.find((p) => p.uid === modal.ownerUid) ?? myProfile;
          const isMine = Boolean(target && myProfile && target.uid === myProfile.uid);
          if (!target) return null;
          return (
            <div className="space-y-4">
              <h2 className="font-display pr-8 text-3xl text-[#c73549]">
                {isMine ? 'Ваш личный домик' : `Домик: ${target.displayName}`}
              </h2>
              <div className="rounded-xl border border-[#dfd2bd] bg-white p-3.5 text-xs space-y-1">
                <div className="font-extrabold text-[#2f8f6b]">
                  Уровень {target.cottageLv}/3 — {COTTAGE_LEVEL_LABELS[target.cottageLv]}
                </div>
                <div className="text-[#5c647a]">
                  Вложено в общий город: 🍬 {target.contributedCandies}
                </div>
              </div>
              {isMine && myProfile && (
                <div className="space-y-3">
                  {myProfile.cottageLv < 3 && (
                    <button
                      type="button"
                      disabled={busy || candies < COTTAGE_LEVEL_COSTS[myProfile.cottageLv]}
                      onClick={onUpgradeCottage}
                      className="w-full rounded-xl bg-[#e4475b] px-4 py-2.5 text-sm font-extrabold text-white hover:bg-[#c73549] disabled:opacity-45"
                    >
                      Улучшить домик · 🍬 {COTTAGE_LEVEL_COSTS[myProfile.cottageLv]}
                    </button>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {COTTAGE_ROOF_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => onUpdateCottageColors(c.hex, myProfile.cottageWallColor)}
                        className={`h-7 w-7 rounded-full border-2 ${
                          myProfile.cottageRoofColor === c.hex ? 'border-[#232a45] scale-110' : 'border-white'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={`Крыша: ${c.label}`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COTTAGE_WALL_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => onUpdateCottageColors(myProfile.cottageRoofColor, c.hex)}
                        className={`h-7 w-7 rounded-full border-2 ${
                          myProfile.cottageWallColor === c.hex ? 'border-[#232a45] scale-110' : 'border-[#d4cbb8]'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        title={`Стены: ${c.label}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 5. MINI-GAMES */}
        {modal.type === 'town_games' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pr-8">
              <h2 className="font-display text-3xl text-[#c73549]">
                {gameMode === 'catch'
                  ? 'Ловля снежинок'
                  : gameMode === 'memory'
                    ? 'Найди пару'
                    : 'Мини-игры'}
              </h2>
              {gameMode !== 'menu' && (
                <button
                  type="button"
                  onClick={() => setGameMode('menu')}
                  className="rounded-lg bg-[#efe4d0] px-2.5 py-1 text-xs font-bold text-[#3c445c]"
                >
                  К списку
                </button>
              )}
            </div>

            {gameMode === 'menu' && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setGameMode('catch')}
                  className="rounded-2xl border-2 border-[#dfd2bd] bg-white p-4 text-left transition-colors hover:border-[#2f8f6b]"
                >
                  <div className="text-2xl">❄️</div>
                  <div className="mt-1 text-sm font-extrabold text-[#232a45]">Ловля снежинок</div>
                  <div className="mt-0.5 text-xs text-[#5c647a]">
                    25 секунд: ловите снежинки и конфеты! До +45 🍬
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setGameMode('memory')}
                  className="rounded-2xl border-2 border-[#dfd2bd] bg-white p-4 text-left transition-colors hover:border-[#e4475b]"
                >
                  <div className="text-2xl">🎁</div>
                  <div className="mt-1 text-sm font-extrabold text-[#232a45]">Найди пару</div>
                  <div className="mt-0.5 text-xs text-[#5c647a]">
                    Открывайте новогодние карточки и зарабатывайте до +38 🍬
                  </div>
                </button>
              </div>
            )}

            {gameMode === 'catch' && (
              <SnowflakeCatchGame
                busy={busy}
                onFinishReward={(amt) => onGrantMiniGameReward(amt, 'Ловля снежинок')}
              />
            )}

            {gameMode === 'memory' && (
              <MemoryMatchGame
                busy={busy}
                onFinishReward={(amt) => onGrantMiniGameReward(amt, 'Найди пару')}
              />
            )}
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl border border-[#e4475b]/40 bg-[#ffeff1] px-3 py-2 text-xs font-bold text-[#a62235]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  Candy,
  Check,
  ChevronDown,
  ChevronUp,
  Feather,
  Gamepad2,
  Gift,
  Lightbulb,
  ListChecks,
  LogIn,
  Music,
  RotateCcw,
  RotateCw,
  Shuffle,
  Snowflake,
  Sofa,
  Sparkles,
  Store,
  UserPen,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GARLAND_MODE_OPTIONS,
  MELODY_OPTIONS,
  RENDER_STYLES,
  type AppTab,
  type GarlandMode,
  type MelodyId,
  type RenderStyleId,
} from '../types/wishlist';

interface BottomDockProps {
  activeTab: AppTab;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  isInFamily: boolean;
  claimedByMeCount: number;
  styleId: RenderStyleId;
  onSelectStyle: (id: RenderStyleId) => void;
  soundOn: boolean;
  melodyId: MelodyId;
  onToggleSound: () => void;
  onSelectMelody: (id: MelodyId) => void;
  garlandMode: GarlandMode;
  onSelectGarlandMode: (mode: GarlandMode) => void;
  onOpenAuth: () => void;
  onWriteLetter: () => void;
  onOpenMyGifts: () => void;
  onTriggerBlizzard: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  // Secret Santa lounge controls
  isSeatedInSanta: boolean;
  hasSantaCard: boolean;
  santaPlayerCount: number;
  santaRoundNumber: number;
  santaBusy: boolean;
  onOpenSantaJoin: () => void;
  onOpenSantaCard: () => void;
  onStartSantaDraw: () => void;
  // Town controls
  candies: number;
  dailyReady: boolean;
  onOpenTownTasks: () => void;
  onOpenTownShop: () => void;
  onOpenTownGames: () => void;
}

export function BottomDock({
  activeTab,
  collapsed,
  onToggleCollapsed,
  isInFamily,
  claimedByMeCount,
  styleId,
  onSelectStyle,
  soundOn,
  melodyId,
  onToggleSound,
  onSelectMelody,
  garlandMode,
  onSelectGarlandMode,
  onOpenAuth,
  onWriteLetter,
  onOpenMyGifts,
  onTriggerBlizzard,
  onRotateLeft,
  onRotateRight,
  isSeatedInSanta,
  hasSantaCard,
  santaPlayerCount,
  santaRoundNumber,
  santaBusy,
  onOpenSantaJoin,
  onOpenSantaCard,
  onStartSantaDraw,
  candies,
  dailyReady,
  onOpenTownTasks,
  onOpenTownShop,
  onOpenTownGames,
}: BottomDockProps) {
  const [openMenu, setOpenMenu] = useState<'none' | 'music' | 'garland'>('none');
  const menusRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab === 'town' && openMenu === 'garland') {
      setOpenMenu('none');
    }
  }, [activeTab, openMenu]);

  useEffect(() => {
    if (openMenu === 'none') return;
    const onPointerDown = (e: MouseEvent) => {
      if (menusRef.current && !menusRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu('none');
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const activeGarlandLabel =
    GARLAND_MODE_OPTIONS.find((g) => g.id === garlandMode)?.label ?? 'Гирлянда';

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-2 pb-2 transition-transform duration-300 ease-out sm:px-3 sm:pb-4 ${
        collapsed ? 'translate-y-[calc(100%-30px)] sm:translate-y-[calc(100%-36px)]' : 'translate-y-0'
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setOpenMenu('none');
          onToggleCollapsed();
        }}
        className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-t-xl border border-b-0 border-white/15 bg-[#1d2430]/95 px-2.5 py-0.5 text-[11px] font-bold text-[#e7edf8] shadow-sm transition-colors hover:bg-[#273040] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:mb-1.5 sm:gap-1.5 sm:px-3.5 sm:py-1 sm:text-xs"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            Панель
          </>
        ) : (
          <>
            <ChevronDown className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            Скрыть
          </>
        )}
      </button>

      <div
        ref={menusRef}
        className="pointer-events-auto relative flex max-w-[min(1060px,97vw)] flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#1d2430]/95 px-2 py-1.5 shadow-2xl sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-2.5"
      >
        {/* Primary Family Action */}
        {!isInFamily ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#e4475b] px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#c73549] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm"
          >
            <LogIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            Войти в семью
          </button>
        ) : activeTab === 'tree' ? (
          <>
            <button
              type="button"
              onClick={onWriteLetter}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#e4475b] px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#c73549] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm"
            >
              <Feather className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>Письмо</span>
              <span className="hidden sm:inline">Деду Морозу</span>
            </button>
            <button
              type="button"
              onClick={onOpenMyGifts}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#2f8f6b] px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#247254] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-sm"
            >
              <Gift className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Мои подарки</span>
              <span className="tabular-nums opacity-95">({claimedByMeCount})</span>
            </button>
          </>
        ) : activeTab === 'santa' ? (
          <>
            {!isSeatedInSanta ? (
              <button
                type="button"
                onClick={onOpenSantaJoin}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#e4475b] px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#c73549] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-2 sm:rounded-xl sm:px-4 sm:py-2 sm:text-sm"
              >
                <Sofa className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                Сесть на диван
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenSantaCard}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#e4475b] px-2.5 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#c73549] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-sm"
                >
                  <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  {hasSantaCard ? 'Карточка' : 'Карточки'}
                </button>
                <button
                  type="button"
                  onClick={onStartSantaDraw}
                  disabled={santaBusy || santaPlayerCount === 0}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#2f8f6b] px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#247254] disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-sm"
                >
                  <Shuffle className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  {santaRoundNumber > 0 ? 'Перемешать' : 'Начать'}
                </button>
                <button
                  type="button"
                  onClick={onOpenSantaJoin}
                  title="Изменить желание, место или наряд"
                  aria-label="Моё место и желание"
                  className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-white/10 text-[#eef3ff] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] shrink-0 sm:h-[40px] sm:w-[40px] sm:rounded-xl"
                >
                  <UserPen className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <span
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#ffd76a]/35 bg-[#ffd76a]/15 px-2.5 py-1 text-xs font-extrabold text-[#ffe699] tabular-nums whitespace-nowrap shrink-0 sm:min-h-[40px] sm:rounded-xl sm:px-3"
              title="Ваши конфеты"
            >
              <Candy className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              {candies}
            </span>
            <button
              type="button"
              onClick={onOpenTownTasks}
              className="relative inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#e4475b] px-2.5 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#c73549] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:rounded-xl sm:px-3.5 sm:text-sm"
            >
              <ListChecks className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>Задания</span>
              {dailyReady && (
                <span className="ml-0.5 rounded bg-[#ffd76a] px-1 text-[10px] font-black text-[#232a45]">
                  !
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenTownShop}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#2f8f6b] px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#247254] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:rounded-xl sm:px-3.5 sm:text-sm"
            >
              <Store className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>Магазин</span>
            </button>
            <button
              type="button"
              onClick={onOpenTownGames}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#426699] px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#32517d] whitespace-nowrap shrink-0 sm:min-h-[40px] sm:gap-1.5 sm:rounded-xl sm:px-3.5 sm:text-sm"
            >
              <Gamepad2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span>Игры</span>
            </button>
          </>
        )}

        <span className="hidden h-6 w-px bg-white/15 sm:inline-block" aria-hidden="true" />

        {/* Drawing Style Segmented Control */}
        <div
          role="group"
          aria-label="Стиль отрисовки"
          className="flex items-center gap-0.5 rounded-lg bg-black/25 p-0.5 sm:gap-1 sm:rounded-xl sm:p-1"
        >
          {RENDER_STYLES.map((st) => {
            const active = st.id === styleId;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStyle(st.id)}
                className={`min-h-[28px] rounded-md px-2 py-1 text-[11px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[34px] sm:rounded-lg sm:px-2.5 sm:text-xs ${
                  active
                    ? 'bg-[#fff8ec] text-[#232a45] shadow-sm'
                    : 'text-[#d8e0ef] hover:bg-white/10 hover:text-white'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        <span className="hidden h-6 w-px bg-white/15 sm:inline-block" aria-hidden="true" />

        {/* Room Environment & Utility Controls */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          {activeTab !== 'town' && (
            <>
              {/* Garland mode picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((m) => (m === 'garland' ? 'none' : 'garland'))}
                  title={`Гирлянда: ${activeGarlandLabel}`}
                  aria-expanded={openMenu === 'garland'}
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[38px] sm:gap-1.5 sm:rounded-xl sm:px-2.5 sm:py-1.5 ${
                    garlandMode !== 'off'
                      ? 'bg-[#d9a441]/25 text-[#ffe699] hover:bg-[#d9a441]/35'
                      : 'bg-white/10 text-[#c9d2e3] hover:bg-white/20'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  <span className="hidden md:inline">Гирлянда</span>
                </button>

                {openMenu === 'garland' && (
                  <div
                    role="menu"
                    aria-label="Режим гирлянды"
                    className="absolute bottom-[calc(100%+10px)] right-0 z-30 min-w-[172px] rounded-xl border border-white/15 bg-[#1d2430] p-1.5 shadow-2xl"
                  >
                    <div className="px-2.5 py-1 text-[11px] font-extrabold text-[#9fb0cc]">
                      Режим гирлянды
                    </div>
                    {GARLAND_MODE_OPTIONS.map((opt) => {
                      const active = opt.id === garlandMode;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            onSelectGarlandMode(opt.id);
                            setOpenMenu('none');
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                            active
                              ? 'bg-[#fff8ec] text-[#232a45]'
                              : 'text-[#e3eaf6] hover:bg-white/10'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onTriggerBlizzard}
                title="Метель за окном"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-bold text-[#eef3ff] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] whitespace-nowrap shrink-0 sm:min-h-[38px] sm:gap-1.5 sm:rounded-xl sm:px-2.5 sm:py-1.5"
              >
                <Snowflake className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                <span className="hidden md:inline">Метель</span>
              </button>
            </>
          )}

          {/* Sound toggle + Melody picker popover */}
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundOn ? 'Выключить музыку' : 'Включить мелодию'}
              aria-label={soundOn ? 'Выключить звук' : 'Включить звук'}
              className={`inline-flex h-[32px] w-[32px] items-center justify-center rounded-l-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] shrink-0 sm:h-[38px] sm:w-[38px] sm:rounded-l-xl ${
                soundOn
                  ? 'bg-[#2f8f6b] text-white hover:bg-[#247254]'
                  : 'bg-white/10 text-[#eef3ff] hover:bg-white/20'
              }`}
            >
              {soundOn ? (
                <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'music' ? 'none' : 'music'))}
              title="Выбрать новогоднюю мелодию"
              aria-label="Выбрать мелодию"
              aria-expanded={openMenu === 'music'}
              className={`inline-flex h-[32px] w-[22px] items-center justify-center rounded-r-lg border-l border-black/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] shrink-0 sm:h-[38px] sm:w-[26px] sm:rounded-r-xl ${
                soundOn
                  ? 'bg-[#2f8f6b] text-white hover:bg-[#247254]'
                  : 'bg-white/10 text-[#eef3ff] hover:bg-white/20'
              }`}
            >
              <Music className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            </button>

            {openMenu === 'music' && (
              <div
                role="menu"
                aria-label="Новогодние мелодии"
                className="absolute bottom-[calc(100%+10px)] right-0 z-30 min-w-[196px] rounded-xl border border-white/15 bg-[#1d2430] p-1.5 shadow-2xl"
              >
                <div className="px-2.5 py-1 text-[11px] font-extrabold text-[#9fb0cc]">
                  Новогодняя мелодия
                </div>
                {MELODY_OPTIONS.map((opt) => {
                  const active = opt.id === melodyId;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active && soundOn}
                      onClick={() => {
                        onSelectMelody(opt.id);
                        setOpenMenu('none');
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#fff8ec] text-[#232a45]'
                          : 'text-[#e3eaf6] hover:bg-white/10'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && (
                        <Check
                          className={`h-3.5 w-3.5 ${soundOn ? 'opacity-100' : 'opacity-45'}`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onRotateLeft}
            title="Повернуть комнату влево"
            aria-label="Повернуть влево"
            className="inline-flex h-[32px] w-[30px] items-center justify-center rounded-lg bg-white/10 text-[#eef3ff] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] shrink-0 sm:h-[38px] sm:w-[36px] sm:rounded-xl"
          >
            <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onRotateRight}
            title="Повернуть комнату вправо"
            aria-label="Повернуть вправо"
            className="inline-flex h-[32px] w-[30px] items-center justify-center rounded-lg bg-white/10 text-[#eef3ff] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd76a] shrink-0 sm:h-[38px] sm:w-[36px] sm:rounded-xl"
          >
            <RotateCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

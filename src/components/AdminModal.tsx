import { useEffect, useState } from 'react';
import {
  Building2,
  Candy,
  Download,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TreePine,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import {
  adminAddBotSantaPlayer,
  adminAddWish,
  adminAdjustCandies,
  adminClearAllWishes,
  adminCompleteAllTasksAndStory,
  adminDeleteWish,
  adminExportFamilyData,
  adminListAllClaims,
  adminListFamilies,
  adminListMembers,
  adminMaxTown,
  adminReleaseClaim,
  adminRemoveMember,
  adminRemoveSantaPlayer,
  adminResetSanta,
  adminResetTown,
  adminResetUserDaily,
  adminResetUserTasksAndQuiz,
  adminSetBuildingLevel,
  adminSetCandies,
  adminSetDecor,
  adminSetTotalContributed,
  adminSetUserCottage,
  adminUnlockAllCosmetics,
  type AdminMemberRecord,
} from '../lib/adminService';
import { formatReadableError } from '../lib/firebase';
import { TOWN_BUILDINGS, TOWN_DECORATIONS } from '../lib/townCatalog';
import { GIFT_PALETTES } from '../three/roomConfig';
import type { TownProfileRecord, TownStateRecord } from '../types/town';
import type { SantaPlayerRecord, WishClaimRecord, WishRecord } from '../types/wishlist';

type AdminTab = 'wishes' | 'town' | 'users' | 'tools';

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  familyId: string | null;
  wishes: WishRecord[];
  townState: TownStateRecord;
  townProfiles: TownProfileRecord[];
  santaPlayers: SantaPlayerRecord[];
  onSwitchFamily: (code: string) => void;
  onTriggerFx: (kind: 'fireworks' | 'santa' | 'sleigh' | 'blizzard') => void;
  onToast: (msg: string) => void;
}

export function AdminModal({
  open,
  onClose,
  familyId,
  wishes,
  townState,
  townProfiles,
  santaPlayers,
  onSwitchFamily,
  onTriggerFx,
  onToast,
}: AdminModalProps) {
  const [tab, setTab] = useState<AdminTab>('wishes');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Wishes tab state
  const [newWishName, setNewWishName] = useState('Дед Мороз');
  const [newWishBody, setNewWishBody] = useState('');
  const [newWishColor, setNewWishColor] = useState(0);
  const [revealClaims, setRevealClaims] = useState(false);
  const [claims, setClaims] = useState<WishClaimRecord[]>([]);
  const [confirmClearWishes, setConfirmClearWishes] = useState(false);

  // Town tab state
  const [contribInput, setContribInput] = useState('');
  const [confirmResetTown, setConfirmResetTown] = useState(false);

  // Users tab state
  const [candyInputs, setCandyInputs] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<AdminMemberRecord[]>([]);

  // Tools tab state
  const [families, setFamilies] = useState<string[]>([]);
  const [switchCode, setSwitchCode] = useState('');
  const [botName, setBotName] = useState('Гость');
  const [botWish, setBotWish] = useState('Новогодний сюрприз!');

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmClearWishes(false);
    setConfirmResetTown(false);
    setRevealClaims(false);
    setClaims([]);
    setContribInput(String(townState.totalContributed));
  }, [open, townState.totalContributed]);

  useEffect(() => {
    if (!open || !familyId) return;
    if (tab === 'users') {
      adminListMembers(familyId)
        .then(setMembers)
        .catch(() => {});
    }
    if (tab === 'tools') {
      adminListFamilies()
        .then(setFamilies)
        .catch(() => {});
    }
  }, [open, tab, familyId]);

  if (!open) return null;

  const run = async (fn: () => Promise<unknown>, successMsg?: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (successMsg) onToast(successMsg);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleClaims = async () => {
    if (!familyId) return;
    if (revealClaims) {
      setRevealClaims(false);
      return;
    }
    await run(async () => {
      const list = await adminListAllClaims(familyId);
      setClaims(list);
      setRevealClaims(true);
    });
  };

  const claimByWishId = new Map(claims.map((c) => [c.wishId, c]));

  const handleExport = async () => {
    if (!familyId) return;
    await run(async () => {
      const data = await adminExportFamilyData(familyId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wish-tree-${familyId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }, 'JSON-снимок семьи скачан.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f141e]/70 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative flex max-h-[90dvh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border-2 border-[#d9a441] bg-[#fff8ec] text-[#232a45] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e3d7c3] bg-[#faf0dc] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#b8861e]" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display truncate text-2xl leading-tight text-[#232a45]">
                Панель администратора
              </h2>
              <p className="truncate text-[11px] font-bold text-[#606880]">
                {familyId ? `Семья: ${familyId}` : 'Семья не выбрана'} · Консоль F12: wishAdmin.help()
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть админ-панель"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#606880] hover:bg-[#efe4d0] hover:text-[#232a45]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[#e3d7c3] bg-[#fffdf8] px-4 py-2">
          {(
            [
              { id: 'wishes', label: `Ёлка (${wishes.length})`, icon: TreePine },
              { id: 'town', label: 'Город', icon: Building2 },
              { id: 'users', label: `Участники (${townProfiles.length})`, icon: Users },
              { id: 'tools', label: 'Санта и прочее', icon: Sparkles },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                tab === id
                  ? 'bg-[#232a45] text-[#ffd76a]'
                  : 'text-[#4d556e] hover:bg-[#f2e8d6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!familyId && tab !== 'tools' && (
            <p className="rounded-xl border border-[#e3d7c3] bg-white p-4 text-sm font-bold text-[#4d556e]">
              Сначала войдите в семью или переключитесь на нужный код во вкладке «Санта и прочее».
            </p>
          )}

          {/* TAB: WISHES */}
          {tab === 'wishes' && familyId && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await adminAddWish(familyId, newWishName, newWishBody, newWishColor);
                    setNewWishBody('');
                    onTriggerFx('santa');
                  }, 'Желание добавлено на ёлку!');
                }}
                className="space-y-2.5 rounded-xl border border-[#e3d7c3] bg-white p-3.5"
              >
                <div className="text-xs font-extrabold text-[#232a45]">
                  Добавить желание от любого имени
                </div>
                <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
                  <input
                    type="text"
                    value={newWishName}
                    onChange={(e) => setNewWishName(e.target.value)}
                    placeholder="Имя автора"
                    maxLength={32}
                    className="rounded-lg border border-[#d9cdb8] px-3 py-1.5 text-xs font-bold outline-none focus:border-[#2f8f6b]"
                  />
                  <input
                    type="text"
                    value={newWishBody}
                    onChange={(e) => setNewWishBody(e.target.value)}
                    placeholder="Текст желания…"
                    maxLength={300}
                    className="rounded-lg border border-[#d9cdb8] px-3 py-1.5 text-xs outline-none focus:border-[#2f8f6b]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {GIFT_PALETTES.slice(0, 8).map((pal, idx) => (
                      <button
                        key={pal.box}
                        type="button"
                        onClick={() => setNewWishColor(idx)}
                        style={{ backgroundColor: pal.box }}
                        aria-label={`Цвет ${idx + 1}`}
                        className={`h-5 w-5 rounded border-2 ${
                          newWishColor === idx ? 'border-[#232a45] scale-110' : 'border-white'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !newWishBody.trim()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2f8f6b] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#247254] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Добавить
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleToggleClaims}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d9cdb8] bg-white px-3 py-1.5 text-xs font-bold text-[#3c445c] hover:bg-[#f2e8d6]"
                >
                  {revealClaims ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      Скрыть дарителей
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Показать кто взял (спойлер!)
                    </>
                  )}
                </button>

                {wishes.length > 0 && (
                  confirmClearWishes ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const count = await adminClearAllWishes(familyId);
                            setConfirmClearWishes(false);
                            onToast(`Удалено желаний: ${count}`);
                          })
                        }
                        className="rounded-lg bg-[#c73549] px-3 py-1.5 text-xs font-extrabold text-white"
                      >
                        Подтвердить очистку
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearWishes(false)}
                        className="rounded-lg border border-[#d9cdb8] bg-white px-2.5 py-1.5 text-xs font-bold"
                      >
                        Отмена
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearWishes(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e7bcc2] bg-[#fcecef] px-3 py-1.5 text-xs font-bold text-[#b3172f] hover:bg-[#f7d8de]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Удалить все
                    </button>
                  )
                )}
              </div>

              <div className="space-y-2">
                {wishes.length === 0 ? (
                  <p className="text-center text-xs font-bold text-[#747c94] py-4">
                    На ёлке пока нет желаний.
                  </p>
                ) : (
                  wishes.map((w) => {
                    const cl = revealClaims ? claimByWishId.get(w.id) : undefined;
                    return (
                      <div
                        key={w.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#e3d7c3] bg-white p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold text-[#232a45]">
                              {w.ownerName}
                            </span>
                            {w.isClaimed && (
                              <span className="rounded bg-[#eef6f1] px-1.5 py-0.5 text-[10px] font-extrabold text-[#247254]">
                                {cl ? `Исполняет: ${cl.takerName}` : 'Забронировано'}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 break-words text-xs text-[#4d556e]">{w.body}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {w.isClaimed && (
                            <button
                              type="button"
                              disabled={busy}
                              title="Освободить бронь"
                              onClick={() =>
                                run(
                                  () => adminReleaseClaim(familyId, w.id),
                                  'Бронь с желания снята.',
                                )
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d9cdb8] bg-[#fff8ec] text-[#3c445c] hover:bg-[#efe4d0]"
                            >
                              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            title="Удалить желание"
                            onClick={() =>
                              run(() => adminDeleteWish(familyId, w.id), 'Желание удалено.')
                            }
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e7bcc2] bg-[#fcecef] text-[#b3172f] hover:bg-[#f7d8de]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB: TOWN */}
          {tab === 'town' && familyId && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await adminMaxTown(familyId, townState);
                      onTriggerFx('fireworks');
                    }, 'Весь город построен на максимум!')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2f8f6b] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#247254] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Максимум (ур. 3 + весь декор)
                </button>
                {confirmResetTown ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await adminResetTown(familyId);
                          setConfirmResetTown(false);
                        }, 'Город сброшен до уровня 0.')
                      }
                      className="rounded-xl bg-[#c73549] px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      Точно сбросить
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetTown(false)}
                      className="rounded-xl border border-[#d9cdb8] bg-white px-3 py-2 text-xs font-bold"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetTown(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#e7bcc2] bg-[#fcecef] px-3.5 py-2 text-xs font-extrabold text-[#b3172f] hover:bg-[#f7d8de]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Сбросить город (ур. 0)
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#3c445c]">Уровни зданий</div>
                {TOWN_BUILDINGS.map((b) => {
                  const cur = townState[b.stateKey];
                  return (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e3d7c3] bg-white px-3.5 py-2"
                    >
                      <span className="text-xs font-extrabold text-[#232a45]">{b.name}</span>
                      <div className="flex gap-1">
                        {[0, 1, 2, 3].map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              run(
                                () => adminSetBuildingLevel(familyId, townState, b.id, lv),
                                `${b.name}: ур. ${lv}`,
                              )
                            }
                            className={`h-7 w-8 rounded-lg text-xs font-extrabold transition-colors ${
                              cur === lv
                                ? 'bg-[#2f8f6b] text-white'
                                : 'border border-[#d9cdb8] bg-[#fff8ec] text-[#4d556e] hover:bg-[#efe4d0]'
                            }`}
                          >
                            {lv}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#3c445c]">Украшения площади</div>
                <div className="grid grid-cols-2 gap-2">
                  {TOWN_DECORATIONS.map((d) => {
                    const active = townState[d.id];
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () => adminSetDecor(familyId, townState, d.id, !active),
                            `${d.name}: ${!active ? 'вкл' : 'выкл'}`,
                          )
                        }
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors ${
                          active
                            ? 'border-[#2f8f6b] bg-[#eef6f1] text-[#1f5f46]'
                            : 'border-[#e3d7c3] bg-white text-[#5a627a]'
                        }`}
                      >
                        <span className="truncate">{d.name}</span>
                        <span className="ml-2 shrink-0 text-[10px] font-black uppercase">
                          {active ? 'ВКЛ' : 'ВЫКЛ'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Number(contribInput);
                  if (!Number.isFinite(val)) return;
                  run(
                    () => adminSetTotalContributed(familyId, townState, val),
                    `Счётчик вложенных конфет: ${Math.max(0, Math.floor(val))}`,
                  );
                }}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e3d7c3] bg-white p-3"
              >
                <label htmlFor="admin-total-contrib" className="text-xs font-extrabold text-[#3c445c]">
                  Всего вложено конфет:
                </label>
                <input
                  id="admin-total-contrib"
                  type="number"
                  min={0}
                  max={9999999}
                  value={contribInput}
                  onChange={(e) => setContribInput(e.target.value)}
                  className="w-28 rounded-lg border border-[#d9cdb8] px-2.5 py-1 text-xs font-bold"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#232a45] px-3 py-1 text-xs font-bold text-[#ffd76a]"
                >
                  Сохранить
                </button>
              </form>
            </div>
          )}

          {/* TAB: USERS & CANDIES */}
          {tab === 'users' && familyId && (
            <div className="space-y-3">
              {townProfiles.length === 0 ? (
                <p className="py-4 text-center text-xs font-bold text-[#747c94]">
                  Пока нет профилей участников в городе.
                </p>
              ) : (
                townProfiles.map((p) => {
                  const customVal = candyInputs[p.uid] ?? String(p.candies);
                  return (
                    <div
                      key={p.uid}
                      className="space-y-2.5 rounded-xl border border-[#e3d7c3] bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold text-[#232a45]">
                            {p.displayName}
                          </div>
                          <div className="text-[11px] font-bold text-[#606880]">
                            Домик ур. {p.cottageLv} · Серия: {p.streakDays} дн. · Вложено: {p.contributedCandies}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#fff3cf] px-2.5 py-1 text-xs font-black text-[#8f6510] tabular-nums">
                          <Candy className="h-3.5 w-3.5" aria-hidden="true" />
                          {p.candies}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {[-100, -50, 50, 100, 500].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                const next = await adminAdjustCandies(familyId, p, delta);
                                onToast(`${p.displayName}: ${next} конфет`);
                              })
                            }
                            className={`rounded-lg px-2 py-1 text-[11px] font-extrabold ${
                              delta > 0
                                ? 'bg-[#eef6f1] text-[#1f5f46] hover:bg-[#dceee3]'
                                : 'bg-[#fcecef] text-[#b3172f] hover:bg-[#f7d8de]'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                        <div className="ml-auto flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={999999}
                            value={customVal}
                            onChange={(e) =>
                              setCandyInputs((prev) => ({ ...prev, [p.uid]: e.target.value }))
                            }
                            aria-label={`Конфеты для ${p.displayName}`}
                            className="w-20 rounded-lg border border-[#d9cdb8] px-2 py-1 text-xs font-bold tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              const n = Number(customVal);
                              if (!Number.isFinite(n)) return;
                              run(async () => {
                                const next = await adminSetCandies(familyId, p, n);
                                onToast(`${p.displayName}: установлено ${next} конфет`);
                              });
                            }}
                            className="rounded-lg bg-[#232a45] px-2.5 py-1 text-[11px] font-bold text-[#ffd76a]"
                          >
                            Задать
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] font-bold text-[#606880]">Домик:</span>
                        {[0, 1, 2, 3].map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              run(
                                () => adminSetUserCottage(familyId, p, lv),
                                `${p.displayName}: домик ур. ${lv}`,
                              )
                            }
                            className={`h-6 w-7 rounded text-[11px] font-extrabold ${
                              p.cottageLv === lv
                                ? 'bg-[#2f8f6b] text-white'
                                : 'border border-[#d9cdb8] bg-[#fff8ec] text-[#4d556e]'
                            }`}
                          >
                            {lv}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () => adminResetUserDaily(familyId, p),
                              `${p.displayName}: дневная награда сброшена.`,
                            )
                          }
                          className="rounded-lg border border-[#d9cdb8] bg-[#fff8ec] px-2 py-1 text-[10px] font-bold text-[#3c445c] hover:bg-[#efe4d0]"
                        >
                          Сбросить день
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () => adminUnlockAllCosmetics(familyId, p),
                              `${p.displayName}: вся косметика открыта!`,
                            )
                          }
                          className="rounded-lg border border-[#d9cdb8] bg-[#fff8ec] px-2 py-1 text-[10px] font-bold text-[#3c445c] hover:bg-[#efe4d0]"
                        >
                          Вся косметика
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () => adminCompleteAllTasksAndStory(familyId, p),
                              `${p.displayName}: задания и сюжет завершены.`,
                            )
                          }
                          className="rounded-lg border border-[#d9cdb8] bg-[#fff8ec] px-2 py-1 text-[10px] font-bold text-[#3c445c] hover:bg-[#efe4d0]"
                        >
                          Закрыть сюжет
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () => adminResetUserTasksAndQuiz(familyId, p),
                              `${p.displayName}: задания и квиз сброшены.`,
                            )
                          }
                          className="rounded-lg border border-[#e7bcc2] bg-[#fcecef] px-2 py-1 text-[10px] font-bold text-[#b3172f]"
                        >
                          Сбросить квесты
                        </button>
                      </div>
                    </div>
                  );
                })
              )}

              {members.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-[#e3d7c3] bg-[#faf2e3] p-3">
                  <div className="text-xs font-extrabold text-[#3c445c]">
                    Участники комнаты ({members.length})
                  </div>
                  <div className="space-y-1">
                    {members.map((m) => (
                      <div
                        key={m.uid}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate font-bold text-[#232a45]">
                          {m.displayName}{' '}
                          <span className="font-normal text-[#8b92a6]">({m.uid.slice(0, 8)}…)</span>
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await adminRemoveMember(familyId, m.uid);
                              setMembers((prev) => prev.filter((item) => item.uid !== m.uid));
                            }, `${m.displayName} удалён из комнаты.`)
                          }
                          className="rounded bg-[#fcecef] px-2 py-0.5 text-[10px] font-bold text-[#b3172f]"
                        >
                          Убрать
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: SANTA & TOOLS */}
          {tab === 'tools' && (
            <div className="space-y-4">
              {/* Switch Family */}
              <div className="space-y-2 rounded-xl border border-[#e3d7c3] bg-white p-3.5">
                <div className="text-xs font-extrabold text-[#232a45]">
                  Переключить управляемую семью
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const code = switchCode.trim().toUpperCase();
                    if (!code) return;
                    onSwitchFamily(code);
                    setSwitchCode('');
                    onToast(`Переключено на семью ${code}`);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={switchCode}
                    onChange={(e) => setSwitchCode(e.target.value)}
                    placeholder="Код семьи (напр. IVANOVY-2027)"
                    className="flex-1 rounded-lg border border-[#d9cdb8] px-3 py-1.5 text-xs font-bold"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#232a45] px-3 py-1.5 text-xs font-bold text-[#ffd76a]"
                  >
                    Открыть
                  </button>
                </form>
                {families.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {families.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          onSwitchFamily(code);
                          onToast(`Переключено на семью ${code}`);
                        }}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                          code === familyId
                            ? 'bg-[#2f8f6b] text-white'
                            : 'border border-[#d9cdb8] bg-[#fff8ec] text-[#3c445c]'
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Secret Santa Controls */}
              {familyId && (
                <div className="space-y-2.5 rounded-xl border border-[#e3d7c3] bg-white p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#232a45]">
                      Тайный Санта ({santaPlayers.length} на диванах)
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const removed = await adminResetSanta(familyId);
                          onToast(`Раунд сброшен, удалено карточек: ${removed}`);
                        })
                      }
                      className="rounded-lg border border-[#e7bcc2] bg-[#fcecef] px-2.5 py-1 text-[11px] font-bold text-[#b3172f]"
                    >
                      Сбросить раунд
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      run(
                        () => adminAddBotSantaPlayer(familyId, botName, botWish, santaPlayers),
                        'Персонаж добавлен на диван.',
                      );
                    }}
                    className="flex flex-wrap gap-1.5"
                  >
                    <input
                      type="text"
                      value={botName}
                      onChange={(e) => setBotName(e.target.value)}
                      placeholder="Имя"
                      className="w-28 rounded-lg border border-[#d9cdb8] px-2 py-1 text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={botWish}
                      onChange={(e) => setBotWish(e.target.value)}
                      placeholder="Желание"
                      className="flex-1 rounded-lg border border-[#d9cdb8] px-2 py-1 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-[#2f8f6b] px-2.5 py-1 text-xs font-bold text-white"
                    >
                      Посадить
                    </button>
                  </form>

                  {santaPlayers.length > 0 && (
                    <div className="space-y-1">
                      {santaPlayers.map((sp) => (
                        <div
                          key={sp.uid}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#fff8ec] px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate font-bold text-[#232a45]">
                            №{sp.seatIndex + 1} {sp.displayName}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              run(
                                () => adminRemoveSantaPlayer(familyId, sp.uid),
                                `${sp.displayName} убран с дивана.`,
                              )
                            }
                            className="rounded bg-[#fcecef] px-2 py-0.5 text-[10px] font-bold text-[#b3172f]"
                          >
                            Убрать
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Live 3D FX & Export */}
              <div className="space-y-2.5 rounded-xl border border-[#e3d7c3] bg-white p-3.5">
                <div className="text-xs font-extrabold text-[#232a45]">
                  3D-эффекты и выгрузка данных
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['fireworks', 'Салют'],
                      ['santa', 'Санта в двери'],
                      ['sleigh', 'Сани за окном'],
                      ['blizzard', 'Метель'],
                    ] as const
                  ).map(([fx, label]) => (
                    <button
                      key={fx}
                      type="button"
                      onClick={() => {
                        onTriggerFx(fx);
                        onToast(`Запущен эффект: ${label}`);
                      }}
                      className="rounded-lg border border-[#d9cdb8] bg-[#fff8ec] px-3 py-1.5 text-xs font-bold text-[#232a45] hover:bg-[#efe4d0]"
                    >
                      {label}
                    </button>
                  ))}
                  {familyId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleExport}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#232a45] px-3 py-1.5 text-xs font-bold text-[#ffd76a]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Скачать JSON
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-[#fcecef] px-3 py-2 text-xs font-bold text-[#b3172f]">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { Gift, LogOut, Shuffle, Sofa, Sparkles, Trash2, X } from 'lucide-react';
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_FAMILY_CODE_LENGTH,
  MAX_WISH_BODY_LENGTH,
  SANTA_HAT_PALETTE,
  SANTA_MAX_SEATS,
  SANTA_SHIRT_PALETTE,
  type ActiveModal,
  type EnrichedWish,
  type FamilySession,
  type SantaAssignmentRecord,
  type SantaPlayerRecord,
  type SantaStateRecord,
} from '../types/wishlist';
import { findFirstFreeSeat } from '../lib/santaService';
import { GIFT_PALETTES } from '../three/roomConfig';

interface RoomModalsProps {
  modal: ActiveModal;
  onClose: () => void;
  user: User | null;
  session: FamilySession | null;
  wishes: EnrichedWish[];
  revealed: boolean;
  busy: boolean;
  error: string | null;
  onClearError: () => void;
  onGoogleSignIn: () => void;
  onJoinFamily: (code: string, displayName: string) => void;
  onSubmitWish: (body: string, colorIndex: number, editingWishId?: string) => void;
  onDeleteWish: (wish: EnrichedWish) => void;
  onClaimWish: (wish: EnrichedWish) => void;
  onReleaseWish: (wish: EnrichedWish) => void;
  onOpenWriteEdit: (wish: EnrichedWish) => void;
  onOpenWishDetail: (wishId: string) => void;
  onSwitchFamily: () => void;
  onSignOut: () => void;
  // Secret Santa lounge props
  santaPlayers: SantaPlayerRecord[];
  santaState: SantaStateRecord | null;
  mySantaAssignment: SantaAssignmentRecord | null;
  allowDuplicatesAndSelf: boolean;
  onToggleAllowDuplicatesAndSelf: (value: boolean) => void;
  onSaveSantaSeat: (data: {
    displayName: string;
    seatIndex: number;
    shirtColor: string;
    hatColor: string;
    wishText: string;
  }) => void;
  onLeaveSantaSeat: () => void;
  onStartSantaDraw: () => void;
  onOpenSantaJoin: (preferredSeat?: number) => void;
}

export function RoomModals({
  modal,
  onClose,
  user,
  session,
  wishes,
  revealed,
  busy,
  error,
  onClearError,
  onGoogleSignIn,
  onJoinFamily,
  onSubmitWish,
  onDeleteWish,
  onClaimWish,
  onReleaseWish,
  onOpenWriteEdit,
  onOpenWishDetail,
  onSwitchFamily,
  onSignOut,
  santaPlayers,
  santaState,
  mySantaAssignment,
  allowDuplicatesAndSelf,
  onToggleAllowDuplicatesAndSelf,
  onSaveSantaSeat,
  onLeaveSantaSeat,
  onStartSantaDraw,
  onOpenSantaJoin,
}: RoomModalsProps) {
  const [familyCode, setFamilyCode] = useState(session?.familyId ?? '');
  const [displayName, setDisplayName] = useState(
    session?.displayName ?? user?.displayName?.split(' ')[0] ?? '',
  );
  const [wishText, setWishText] = useState('');
  const [colorIndex, setColorIndex] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Secret Santa join/edit local state
  const [santaName, setSantaName] = useState('');
  const [santaWish, setSantaWish] = useState('');
  const [santaSeat, setSantaSeat] = useState(0);
  const [shirtColor, setShirtColor] = useState(SANTA_SHIRT_PALETTE[0]);
  const [hatColor, setHatColor] = useState(SANTA_HAT_PALETTE[0]);
  const [confirmLeaveSanta, setConfirmLeaveSanta] = useState(false);

  const mySantaPlayer = session
    ? santaPlayers.find((p) => p.uid === session.uid) ?? null
    : null;

  useEffect(() => {
    if (modal.type === 'join_family') {
      setFamilyCode(session?.familyId ?? '');
      setDisplayName(session?.displayName ?? user?.displayName?.split(' ')[0] ?? '');
    } else if (modal.type === 'write_letter') {
      setWishText(modal.editingWish?.body ?? '');
      setColorIndex(
        modal.editingWish?.colorIndex ?? Math.floor(Math.random() * GIFT_PALETTES.length),
      );
    } else if (modal.type === 'santa_join') {
      const existingWish = session
        ? wishes.find((w) => w.ownerUid === session.uid)?.body ?? ''
        : '';
      setSantaName(mySantaPlayer?.displayName ?? session?.displayName ?? '');
      setSantaWish(mySantaPlayer?.wishText ?? existingWish);
      const preferred =
        modal.preferredSeat !== undefined &&
        !santaPlayers.some((p) => p.seatIndex === modal.preferredSeat && p.uid !== session?.uid)
          ? modal.preferredSeat
          : mySantaPlayer?.seatIndex ?? findFirstFreeSeat(santaPlayers, session?.uid);
      setSantaSeat(preferred);
      setShirtColor(
        mySantaPlayer?.shirtColor ??
          SANTA_SHIRT_PALETTE[santaPlayers.length % SANTA_SHIRT_PALETTE.length],
      );
      setHatColor(
        mySantaPlayer?.hatColor ??
          SANTA_HAT_PALETTE[santaPlayers.length % SANTA_HAT_PALETTE.length],
      );
      setConfirmLeaveSanta(false);
    }
    setConfirmDeleteId(null);
    onClearError();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);

  if (modal.type === 'none') return null;

  const activeWish =
    modal.type === 'wish_detail' ? wishes.find((w) => w.id === modal.wishId) ?? null : null;
  const myGifts = session ? wishes.filter((w) => w.takerUid === session.uid) : [];
  const clickedPlayer =
    modal.type === 'santa_player_info'
      ? santaPlayers.find((p) => p.uid === modal.playerUid) ?? null
      : null;

  const takenSeats = new Set(
    santaPlayers.filter((p) => p.uid !== session?.uid).map((p) => p.seatIndex),
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0f141e]/65 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative max-h-[86dvh] w-full max-w-[440px] overflow-y-auto rounded-2xl border-2 border-[#d9cdb8] bg-[#fff8ec] p-6 text-[#232a45] shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть окно"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#606880] transition-colors hover:bg-[#efe4d0] hover:text-[#232a45]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* JOIN / SIGN IN MODAL */}
        {modal.type === 'join_family' && (
          <div>
            <h2 className="font-display mb-2 pr-8 text-3xl text-[#c73549]">
              Вход в семью
            </h2>
            {!user ? (
              <div>
                <p className="mb-5 text-sm leading-relaxed text-[#4d556e]">
                  Войдите через Google, чтобы безопасно сохранять письма в облаке и скрывать имя
                  дарителя до полуночи 1 января 2027 года.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onGoogleSignIn}
                  className="w-full rounded-xl bg-[#e4475b] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#c73549] disabled:opacity-60"
                >
                  {busy ? 'Входим…' : 'Войти через Google'}
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onJoinFamily(familyCode, displayName);
                }}
                className="space-y-4"
              >
                <p className="text-sm leading-relaxed text-[#4d556e]">
                  Введите общий код семьи (если такого кода ещё нет — создастся новая комната) и
                  укажите имя, которое появится на ёлочных шариках.
                </p>
                <div>
                  <label htmlFor="family-code" className="mb-1 block text-xs font-extrabold text-[#3c445c]">
                    Код семьи (латиница, цифры, дефис)
                  </label>
                  <input
                    id="family-code"
                    type="text"
                    autoFocus
                    maxLength={MAX_FAMILY_CODE_LENGTH}
                    value={familyCode}
                    onChange={(e) => setFamilyCode(e.target.value)}
                    placeholder="Например: IVANOVY-2027"
                    className="w-full rounded-xl border-2 border-[#d9cdb8] bg-white px-3.5 py-2.5 text-sm font-bold text-[#232a45] outline-none transition-colors focus:border-[#2f8f6b]"
                  />
                </div>
                <div>
                  <label htmlFor="display-name" className="mb-1 block text-xs font-extrabold text-[#3c445c]">
                    Ваше имя
                  </label>
                  <input
                    id="display-name"
                    type="text"
                    maxLength={MAX_DISPLAY_NAME_LENGTH}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Например: Мама или Саша"
                    className="w-full rounded-xl border-2 border-[#d9cdb8] bg-white px-3.5 py-2.5 text-sm font-bold text-[#232a45] outline-none transition-colors focus:border-[#2f8f6b]"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 rounded-xl bg-[#2f8f6b] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#247254] disabled:opacity-60"
                  >
                    {busy ? 'Открываем…' : 'Открыть комнату'}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="rounded-xl border border-[#d9cdb8] bg-white px-3.5 py-2.5 text-sm font-bold text-[#4d556e] transition-colors hover:bg-[#f2e8d6]"
                  >
                    Выйти
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* WRITE / EDIT LETTER MODAL */}
        {modal.type === 'write_letter' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitWish(wishText, colorIndex, modal.editingWish?.id);
            }}
            className="space-y-4"
          >
            <h2 className="font-display pr-8 text-3xl text-[#c73549]">
              {modal.editingWish ? 'Изменить письмо' : 'Дорогой Дед Мороз…'}
            </h2>
            <p className="text-xs font-bold text-[#606880]">
              После отправки на ёлке появится золотой шарик с именем «{session?.displayName}».
            </p>
            <div>
              <textarea
                rows={4}
                autoFocus
                maxLength={MAX_WISH_BODY_LENGTH}
                value={wishText}
                onChange={(e) => setWishText(e.target.value)}
                placeholder="Напиши, о чём мечтаешь в новом году…"
                className="w-full resize-none rounded-xl border-2 border-[#d9cdb8] bg-[#fffdf8] px-3.5 py-3 text-sm leading-relaxed text-[#232a45] outline-none transition-colors focus:border-[#e4475b]"
              />
              <div className="mt-1 text-right text-xs font-bold tabular-nums text-[#747c94]">
                {wishText.length} / {MAX_WISH_BODY_LENGTH}
              </div>
            </div>
            <div>
              <div className="mb-2 text-xs font-extrabold text-[#3c445c]">
                Цвет коробки подарка (когда желание выберут)
              </div>
              <div className="flex flex-wrap gap-2">
                {GIFT_PALETTES.map((pal, idx) => (
                  <button
                    key={pal.box}
                    type="button"
                    aria-label={`Цвет упаковки ${idx + 1}`}
                    onClick={() => setColorIndex(idx)}
                    style={{ backgroundColor: pal.box }}
                    className={`h-8 w-8 rounded-lg border-2 transition-transform ${
                      colorIndex === idx
                        ? 'scale-110 border-[#232a45] shadow-md'
                        : 'border-white/70 hover:scale-105'
                    }`}
                  />
                ))}
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#e4475b] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#c73549] disabled:opacity-60"
            >
              {busy
                ? 'Сохраняем…'
                : modal.editingWish
                  ? 'Сохранить письмо'
                  : 'Повесить шарик на ёлку'}
            </button>
          </form>
        )}

        {/* WISH / GIFT DETAIL MODAL */}
        {modal.type === 'wish_detail' && activeWish && (
          <div className="space-y-4">
            <h2 className="font-display pr-8 text-3xl text-[#232a45]">
              {activeWish.ownerName}
            </h2>
            <div className="whitespace-pre-wrap break-words rounded-xl border border-[#e3d7c3] bg-white p-4 text-sm leading-relaxed text-[#232a45]">
              {activeWish.body}
            </div>

            <div className="text-xs font-bold text-[#5a627a]">
              {!activeWish.isClaimed && 'Шарик пока свободен — никто ещё не выбрал это желание.'}
              {activeWish.isClaimed &&
                activeWish.ownerUid === session?.uid &&
                !revealed &&
                'Подарок уже под ёлкой! Кто исполнит — секрет до 1 января 2027 (МСК).'}
              {activeWish.isClaimed &&
                activeWish.ownerUid === session?.uid &&
                revealed &&
                (activeWish.takerName
                  ? `Твой Дед Мороз: ${activeWish.takerName}`
                  : 'Подарок исполнен (загружаем имя…)')}
              {activeWish.isClaimed &&
                activeWish.ownerUid !== session?.uid &&
                (activeWish.takerUid === session?.uid
                  ? 'Ты исполняешь это желание — подарок уже ждёт под ёлкой.'
                  : activeWish.takerName
                    ? `Уже исполняет: ${activeWish.takerName}`
                    : 'Кто-то из семьи уже взял это желание.')}
            </div>

            {activeWish.ownerUid === session?.uid ? (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenWriteEdit(activeWish)}
                  className="rounded-xl bg-[#2f8f6b] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#247254]"
                >
                  Изменить
                </button>
                {confirmDeleteId === activeWish.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDeleteWish(activeWish)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#c73549] px-4 py-2 text-sm font-bold text-white hover:bg-[#a62637] disabled:opacity-60"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Точно убрать
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-xl border border-[#d9cdb8] bg-white px-3 py-2 text-sm font-bold text-[#4d556e]"
                    >
                      Отмена
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeWish.id)}
                    className="rounded-xl border border-[#d9cdb8] bg-white px-4 py-2 text-sm font-bold text-[#b3172f] transition-colors hover:bg-[#fcecef]"
                  >
                    Убрать
                  </button>
                )}
              </div>
            ) : !activeWish.isClaimed ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onClaimWish(activeWish)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#e4475b] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#c73549] disabled:opacity-60"
              >
                <Gift className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Оформляем подарок…' : 'Я исполню!'}
              </button>
            ) : activeWish.takerUid === session?.uid ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onReleaseWish(activeWish)}
                className="w-full rounded-xl border-2 border-[#d9cdb8] bg-white px-4 py-2.5 text-sm font-bold text-[#4d556e] transition-colors hover:bg-[#f2e8d6] disabled:opacity-60"
              >
                {busy ? 'Снимаем бронь…' : 'Передумать и освободить'}
              </button>
            ) : null}
          </div>
        )}

        {/* MY GIFTS MODAL */}
        {modal.type === 'my_gifts' && (
          <div className="space-y-4">
            <h2 className="font-display pr-8 text-3xl text-[#2f8f6b]">
              Я исполняю
            </h2>
            {myGifts.length === 0 ? (
              <p className="text-sm leading-relaxed text-[#5a627a]">
                Здесь пока пусто. Нажмите на любой красный шарик на ёлке, чтобы выбрать желание
                близкого — шарик сменит цвет, а под ёлкой появится подарок.
              </p>
            ) : (
              <div className="divide-y divide-dashed divide-[#d9cdb8]">
                {myGifts.map((w) => (
                  <div key={w.id} className="py-3 first:pt-0">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#232a45]">{w.ownerName}</span>
                      <button
                        type="button"
                        onClick={() => onOpenWishDetail(w.id)}
                        className="text-xs font-bold text-[#2f8f6b] underline-offset-2 hover:underline"
                      >
                        Открыть
                      </button>
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-[#4a526a]">
                      {w.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECRET SANTA: JOIN / EDIT SEAT & WISH CARD */}
        {modal.type === 'santa_join' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveSantaSeat({
                displayName: santaName,
                seatIndex: santaSeat,
                shirtColor,
                hatColor,
                wishText: santaWish,
              });
            }}
            className="space-y-4"
          >
            <h2 className="font-display pr-8 text-3xl text-[#c73549]">
              {mySantaPlayer ? 'Моё место на диване' : 'Сесть в гостиную'}
            </h2>
            <p className="text-xs font-bold text-[#606880]">
              Ваш человечек появится на выбранном месте с именем сверху. Напишите желание для своей
              карточки в игре «Тайный Санта».
            </p>
            <div>
              <label htmlFor="santa-name" className="mb-1 block text-xs font-extrabold text-[#3c445c]">
                Имя над персонажем
              </label>
              <input
                id="santa-name"
                type="text"
                maxLength={MAX_DISPLAY_NAME_LENGTH}
                value={santaName}
                onChange={(e) => setSantaName(e.target.value)}
                placeholder="Например: Анна"
                className="w-full rounded-xl border-2 border-[#d9cdb8] bg-white px-3.5 py-2 text-sm font-bold text-[#232a45] outline-none focus:border-[#2f8f6b]"
              />
            </div>
            <div>
              <label htmlFor="santa-wish" className="mb-1 block text-xs font-extrabold text-[#3c445c]">
                Ваша карточка желания
              </label>
              <textarea
                id="santa-wish"
                rows={3}
                autoFocus
                maxLength={MAX_WISH_BODY_LENGTH}
                value={santaWish}
                onChange={(e) => setSantaWish(e.target.value)}
                placeholder="Что хотите получить в Тайном Санте?"
                className="w-full resize-none rounded-xl border-2 border-[#d9cdb8] bg-[#fffdf8] px-3.5 py-2.5 text-sm leading-relaxed text-[#232a45] outline-none focus:border-[#e4475b]"
              />
              <div className="mt-0.5 text-right text-xs font-bold tabular-nums text-[#747c94]">
                {santaWish.length} / {MAX_WISH_BODY_LENGTH}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-extrabold text-[#3c445c]">Место на диване</div>
              <div className="grid grid-cols-6 gap-1.5">
                {Array.from({ length: SANTA_MAX_SEATS }, (_, idx) => {
                  const occupied = takenSeats.has(idx);
                  const selected = santaSeat === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={occupied}
                      onClick={() => setSantaSeat(idx)}
                      className={`rounded-lg py-1.5 text-xs font-extrabold transition-colors ${
                        selected
                          ? 'bg-[#2f8f6b] text-white'
                          : occupied
                            ? 'cursor-not-allowed bg-[#e8decb] text-[#9b9384] line-through'
                            : 'border border-[#d9cdb8] bg-white text-[#232a45] hover:bg-[#f2e8d6]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1.5 text-xs font-extrabold text-[#3c445c]">Цвет свитера</div>
                <div className="flex flex-wrap gap-1.5">
                  {SANTA_SHIRT_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Свитер ${hex}`}
                      onClick={() => setShirtColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`h-6 w-6 rounded-md border-2 ${
                        shirtColor === hex ? 'scale-110 border-[#232a45]' : 'border-white'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 text-xs font-extrabold text-[#3c445c]">Цвет шапочки</div>
                <div className="flex flex-wrap gap-1.5">
                  {SANTA_HAT_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Шапочка ${hex}`}
                      onClick={() => setHatColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`h-6 w-6 rounded-md border-2 ${
                        hatColor === hex ? 'scale-110 border-[#232a45]' : 'border-white'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#e4475b] px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-[#c73549] disabled:opacity-60"
              >
                <Sofa className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Сохраняем…' : mySantaPlayer ? 'Сохранить' : 'Сесть на диван'}
              </button>
              {mySantaPlayer && (
                confirmLeaveSanta ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onLeaveSantaSeat}
                    className="rounded-xl bg-[#c73549] px-3.5 py-2.5 text-xs font-extrabold text-white hover:bg-[#a62637] disabled:opacity-60"
                  >
                    Точно встать
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeaveSanta(true)}
                    className="rounded-xl border border-[#d9cdb8] bg-white px-3.5 py-2.5 text-xs font-bold text-[#b3172f] hover:bg-[#fcecef]"
                  >
                    Встать
                  </button>
                )
              )}
            </div>
          </form>
        )}

        {/* SECRET SANTA: RANDOMIZER & MY DRAWN CARD */}
        {modal.type === 'santa_card' && (
          <div className="space-y-4">
            <h2 className="font-display pr-8 text-3xl text-[#c73549]">
              Тайный Санта
            </h2>

            {mySantaAssignment ? (
              <div className="space-y-3 rounded-2xl border-2 border-[#d43f53]/35 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#c73549]">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Ваша карточка (раунд #{mySantaAssignment.roundNumber})
                  </span>
                </div>
                <div className="text-lg font-extrabold text-[#232a45]">
                  {mySantaAssignment.targetName}
                  {mySantaAssignment.targetUid === session?.uid && (
                    <span className="ml-2 text-xs font-bold text-[#c73549]">
                      (выпала ваша же!)
                    </span>
                  )}
                </div>
                <div className="whitespace-pre-wrap break-words rounded-xl bg-[#fff8ec] p-3 text-sm leading-relaxed text-[#232a45]">
                  {mySantaAssignment.wishText}
                </div>
                <p className="text-xs font-semibold text-[#606880]">
                  Эту карточку видите только вы.{' '}
                  {mySantaAssignment.allowDuplicatesAndSelf
                    ? 'В этом раунде разрешены повторы и выпадение своей карточки.'
                    : 'В этом раунде у каждого уникальная чужая карточка.'}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#e3d7c3] bg-white p-4 text-sm text-[#4d556e]">
                {santaState?.status === 'started'
                  ? 'Вы сели позже последнего запуска жеребьёвки — перемешайте карточки, чтобы получить свою.'
                  : 'Пока все рассаживаются по диванам. Нажмите кнопку ниже, чтобы раздать карточки случайным образом.'}
              </div>
            )}

            <div className="rounded-xl border border-[#e3d7c3] bg-[#faf2e3] p-3 text-xs font-bold text-[#3c445c]">
              <div className="mb-2 flex items-center justify-between">
                <span>Участников на диванах:</span>
                <span className="tabular-nums text-[#232a45]">{santaPlayers.length} / {SANTA_MAX_SEATS}</span>
              </div>
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={allowDuplicatesAndSelf}
                  onChange={(e) => onToggleAllowDuplicatesAndSelf(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#2f8f6b]"
                />
                <span className="leading-snug text-[#4d556e]">
                  Разрешить повторы одной карточки и выпадение своей же карточки
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={busy || santaPlayers.length === 0}
              onClick={onStartSantaDraw}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2f8f6b] px-5 py-3 text-sm font-extrabold text-white transition-colors hover:bg-[#247254] disabled:opacity-60"
            >
              <Shuffle className="h-4 w-4" aria-hidden="true" />
              {busy
                ? 'Раздаём карточки…'
                : santaState?.roundNumber
                  ? 'Перемешать и раздать заново'
                  : 'Запустить жеребьёвку'}
            </button>
          </div>
        )}

        {/* SECRET SANTA: CLICKED PLAYER INFO */}
        {modal.type === 'santa_player_info' && clickedPlayer && (
          <div className="space-y-4">
            <h2 className="font-display pr-8 text-3xl text-[#232a45]">
              {clickedPlayer.displayName}
            </h2>
            <p className="text-sm text-[#4d556e]">
              Сидит на месте <strong>№{clickedPlayer.seatIndex + 1}</strong> и ждёт свою карточку в
              игре «Тайный Санта».
            </p>
            {clickedPlayer.uid === session?.uid ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOpenSantaJoin(clickedPlayer.seatIndex)}
                  className="flex-1 rounded-xl bg-[#2f8f6b] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#247254]"
                >
                  Изменить желание / место
                </button>
              </div>
            ) : (
              <p className="text-xs font-bold text-[#606880]">
                Желание этого участника откроется только тому, кому выпадет его карточка при
                жеребьёвке.
              </p>
            )}
          </div>
        )}

        {/* DOOR EXIT MODAL */}
        {modal.type === 'door_exit' && (
          <div className="space-y-4">
            <h2 className="font-display pr-8 text-3xl text-[#232a45]">
              Уже уходишь?
            </h2>
            {session ? (
              <p className="text-sm text-[#4d556e]">
                Вы в комнате семьи <strong>{session.familyId}</strong> как{' '}
                <strong>{session.displayName}</strong>.
              </p>
            ) : (
              <p className="text-sm text-[#4d556e]">
                Войдите в семейную комнату, чтобы вешать желания и выбирать подарки.
              </p>
            )}
            <div className="flex flex-col gap-2">
              {user && (
                <button
                  type="button"
                  onClick={onSwitchFamily}
                  className="w-full rounded-xl bg-[#2f8f6b] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#247254]"
                >
                  Сменить семью или имя
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#d9cdb8] bg-white px-4 py-2.5 text-sm font-bold text-[#c73549] transition-colors hover:bg-[#fcecef]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Выйти из аккаунта
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl border border-[#d9cdb8] bg-transparent px-4 py-2.5 text-sm font-bold text-[#4d556e] transition-colors hover:bg-[#efe4d0]"
              >
                Остаться у ёлки
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-[#fcecef] px-3 py-2 text-xs font-bold text-[#b3172f]">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

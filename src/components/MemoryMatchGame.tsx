import { useState } from 'react';
import { Candy, RotateCcw } from 'lucide-react';

interface Card {
  id: number;
  icon: string;
  flipped: boolean;
  matched: boolean;
}

const ICONS = ['🎄', '🎁', '🦌', '⛄', '🔔', '⭐'];

function makeDeck(): Card[] {
  const pool = [...ICONS, ...ICONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.map((icon, idx) => ({ id: idx, icon, flipped: false, matched: false }));
}

interface MemoryMatchGameProps {
  onFinishReward: (candiesEarned: number) => void;
  busy: boolean;
}

export function MemoryMatchGame({ onFinishReward, busy }: MemoryMatchGameProps) {
  const [cards, setCards] = useState<Card[]>(() => makeDeck());
  const [openIds, setOpenIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [claimed, setClaimed] = useState(false);

  const allMatched = cards.every((c) => c.matched);
  const reward = Math.max(15, 38 - Math.max(0, moves - 8) * 2);

  const reset = () => {
    setCards(makeDeck());
    setOpenIds([]);
    setMoves(0);
    setLocked(false);
    setClaimed(false);
  };

  const handleFlip = (id: number) => {
    if (locked || allMatched) return;
    const card = cards.find((c) => c.id === id);
    if (!card || card.flipped || card.matched) return;

    const nextOpen = [...openIds, id];
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, flipped: true } : c)));
    setOpenIds(nextOpen);

    if (nextOpen.length === 2) {
      setMoves((m) => m + 1);
      const [aId, bId] = nextOpen;
      const a = cards.find((c) => c.id === aId)!;
      const b = card;
      if (a.icon === b.icon) {
        setCards((prev) =>
          prev.map((c) => (c.id === aId || c.id === bId ? { ...c, matched: true, flipped: true } : c)),
        );
        setOpenIds([]);
      } else {
        setLocked(true);
        window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) => (c.id === aId || c.id === bId ? { ...c, flipped: false } : c)),
          );
          setOpenIds([]);
          setLocked(false);
        }, 680);
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-extrabold text-[#4a526a]">
        <span>Ходов: <span className="text-[#232a45] tabular-nums">{moves}</span></span>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1 rounded-lg bg-[#efe4d0] px-2.5 py-1 text-xs font-bold text-[#3c445c] hover:bg-[#e5d5bc]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Заново
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => handleFlip(c.id)}
            aria-label={c.flipped || c.matched ? c.icon : 'Закрытая карточка'}
            className={`flex h-16 items-center justify-center rounded-xl border-2 text-2xl transition-colors ${
              c.matched
                ? 'border-[#2f8f6b] bg-[#e2f5ed]'
                : c.flipped
                  ? 'border-[#d9a441] bg-white'
                  : 'border-[#c83e4e] bg-[#e4475b] text-white hover:bg-[#c73549]'
            }`}
          >
            {c.flipped || c.matched ? c.icon : '✦'}
          </button>
        ))}
      </div>

      {allMatched && (
        <div className="rounded-xl border border-[#2f8f6b]/30 bg-[#e9f7f1] p-3 text-center">
          <p className="mb-2 text-sm font-extrabold text-[#1e684c]">
            Все пары найдены за {moves} ходов! Награда: +{reward} конфет
          </p>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              disabled={busy || claimed}
              onClick={() => {
                setClaimed(true);
                onFinishReward(reward);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2f8f6b] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#247254] disabled:opacity-55"
            >
              <Candy className="h-4 w-4" aria-hidden="true" />
              Забрать +{reward}
            </button>
            <button
              type="button"
              onClick={reset}
              className="rounded-xl border border-[#d9cdb8] bg-white px-4 py-2 text-xs font-bold text-[#3c445c] hover:bg-[#f2e8d6]"
            >
              Сыграть ещё
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Candy, Play, RotateCcw, Snowflake } from 'lucide-react';

interface FallingItem {
  id: number;
  x: number; // 0..100 %
  y: number; // 0..100 %
  speed: number;
  kind: 'flake' | 'candy' | 'icicle';
}

interface SnowflakeCatchGameProps {
  onFinishReward: (candiesEarned: number) => void;
  busy: boolean;
}

const ROUND_SECONDS = 25;

export function SnowflakeCatchGame({ onFinishReward, busy }: SnowflakeCatchGameProps) {
  const areaRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [basketX, setBasketX] = useState(50);
  const basketRef = useRef(50);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const [items, setItems] = useState<FallingItem[]>([]);
  const itemsRef = useRef<FallingItem[]>([]);
  const nextIdRef = useRef(1);
  const rewardClaimedRef = useRef(false);

  const startGame = () => {
    itemsRef.current = [];
    setItems([]);
    scoreRef.current = 0;
    setScore(0);
    setTimeLeft(ROUND_SECONDS);
    basketRef.current = 50;
    setBasketX(50);
    rewardClaimedRef.current = false;
    setPhase('playing');
  };

  useEffect(() => {
    if (phase !== 'playing') return;

    const timerId = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setPhase('done');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    let last = performance.now();
    let spawnAcc = 0;
    let raf = 0;

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.08);
      last = now;
      spawnAcc += dt;

      if (spawnAcc > 0.44) {
        spawnAcc = 0;
        const r = Math.random();
        const kind: FallingItem['kind'] = r < 0.56 ? 'flake' : r < 0.8 ? 'candy' : 'icicle';
        itemsRef.current.push({
          id: nextIdRef.current++,
          x: 8 + Math.random() * 84,
          y: -6,
          speed: kind === 'candy' ? 32 : kind === 'icicle' ? 38 : 26 + Math.random() * 10,
          kind,
        });
      }

      const bx = basketRef.current;
      let deltaScore = 0;
      const kept: FallingItem[] = [];
      for (const it of itemsRef.current) {
        const ny = it.y + it.speed * dt;
        const hitY = ny >= 78 && ny <= 93;
        const hitX = Math.abs(it.x - bx) < 12;
        if (hitY && hitX) {
          if (it.kind === 'flake') deltaScore += 2;
          else if (it.kind === 'candy') deltaScore += 5;
          else deltaScore = Math.max(-scoreRef.current, deltaScore - 4);
          continue;
        }
        if (ny < 104) kept.push({ ...it, y: ny });
      }
      if (deltaScore !== 0) {
        scoreRef.current = Math.max(0, scoreRef.current + deltaScore);
        setScore(scoreRef.current);
      }
      itemsRef.current = kept;
      setItems(kept);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      window.clearInterval(timerId);
      cancelAnimationFrame(raf);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        basketRef.current = Math.max(10, basketRef.current - 7);
        setBasketX(basketRef.current);
      } else if (e.key === 'ArrowRight') {
        basketRef.current = Math.min(90, basketRef.current + 7);
        setBasketX(basketRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const handleMove = (clientX: number) => {
    if (phase !== 'playing' || !areaRef.current) return;
    const rect = areaRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const clamped = Math.max(10, Math.min(90, pct));
    basketRef.current = clamped;
    setBasketX(clamped);
  };

  const earned = Math.min(45, Math.max(6, Math.round(score * 0.65)));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs font-extrabold text-[#4a526a]">
        <span>Очки: <span className="text-[#c73549] tabular-nums">{score}</span></span>
        <span>Осталось: <span className="text-[#2f8f6b] tabular-nums">{timeLeft} сек.</span></span>
      </div>

      <div
        ref={areaRef}
        onPointerMove={(e) => handleMove(e.clientX)}
        onPointerDown={(e) => handleMove(e.clientX)}
        className="relative h-[260px] w-full overflow-hidden rounded-2xl border-2 border-[#c8d4e6] bg-[#202d45] select-none touch-none"
      >
        {phase === 'idle' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-[#f4f7ff]">
            <Snowflake className="h-9 w-9 text-[#8fd2ff]" aria-hidden="true" />
            <p className="text-sm font-bold leading-snug">
              Ловите снежинки (+2) и золотые конфеты (+5),<br />уворачивайтесь от сосулек (-4)!
            </p>
            <button
              type="button"
              onClick={startGame}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2f8f6b] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#247254]"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Начать игру
            </button>
          </div>
        )}

        {phase === 'playing' && (
          <>
            {items.map((it) => (
              <div
                key={it.id}
                style={{ left: `${it.x}%`, top: `${it.y}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-xl"
              >
                {it.kind === 'flake' ? '❄️' : it.kind === 'candy' ? '🍬' : '🧊'}
              </div>
            ))}
            <div
              style={{ left: `${basketX}%` }}
              className="pointer-events-none absolute bottom-3 -translate-x-1/2 rounded-xl border-2 border-[#ffd76a] bg-[#b83242] px-4 py-1.5 text-xs font-extrabold text-white shadow-lg"
            >
              🧺 Корзинка
            </div>
          </>
        )}

        {phase === 'done' && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-[#f4f7ff]">
            <p className="font-display text-3xl text-[#ffd76a]">Отличный улов!</p>
            <p className="text-sm font-bold">
              Вы набрали <span className="text-[#ffd76a] tabular-nums">{score}</span> очков и получаете{' '}
              <span className="text-[#72e6aa] tabular-nums">+{earned}</span> конфет!
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={busy || rewardClaimedRef.current}
                onClick={() => {
                  if (rewardClaimedRef.current) return;
                  rewardClaimedRef.current = true;
                  onFinishReward(earned);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#e4475b] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#c73549] disabled:opacity-55"
              >
                <Candy className="h-4 w-4" aria-hidden="true" />
                Забрать +{earned}
              </button>
              <button
                type="button"
                onClick={startGame}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-sm font-bold text-white hover:bg-white/25"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Ещё раз
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

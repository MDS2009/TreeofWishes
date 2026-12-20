import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { BookOpen, Building2, Gift, ShieldCheck, TreePine } from 'lucide-react';
import { AdminModal } from './components/AdminModal';
import { BottomDock } from './components/BottomDock';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RoomModals } from './components/RoomModals';
import { TownModals } from './components/TownModals';
import { attachAdminConsole, detachAdminConsole } from './lib/adminService';
import { festiveAudio } from './lib/audio';
import {
  auth,
  formatReadableError,
  googleProvider,
  isAdminUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  joinOrUpdateSantaSeat,
  leaveSantaSeat,
  startSantaDraw,
  subscribeMySantaAssignment,
  subscribeSantaPlayers,
  subscribeSantaState,
} from './lib/santaService';
import {
  DEFAULT_TOWN_STATE,
  getCosmeticById,
  getStoryProgressSummary,
  getTodayDayKey,
  makeDefaultTownProfile,
} from './lib/townCatalog';
import {
  buyOrEquipCosmetic,
  buyTownDecoration,
  claimDailyCandyReward,
  grantCandies,
  subscribeTownProfiles,
  subscribeTownState,
  updateCottageColors,
  upgradePersonalCottage,
  upgradeTownBuilding,
} from './lib/townService';
import {
  claimWish,
  createWish,
  deleteWish,
  joinOrCreateFamily,
  releaseWishClaim,
  subscribeClaims,
  subscribeWishes,
  updateWishBody,
} from './lib/wishService';
import type { InteractiveTarget } from './three/buildRoom';
import { disposeSharedGpu } from './three/gpuCache';
import { SantaLoungeEngine } from './three/SantaLoungeEngine';
import { TownEngine } from './three/TownEngine';
import { WishRoomEngine } from './three/WishRoomEngine';
import type {
  TownBuildingId,
  TownDecorId,
  TownProfileRecord,
  TownStateRecord,
} from './types/town';
import {
  GARLAND_MODE_OPTIONS,
  MELODY_OPTIONS,
  RENDER_STYLES,
  REVEAL_TIMESTAMP,
  type ActiveModal,
  type AppTab,
  type EnrichedWish,
  type FamilySession,
  type GarlandMode,
  type MelodyId,
  type RenderStyleId,
  type SantaAssignmentRecord,
  type SantaPlayerRecord,
  type SantaStateRecord,
  type WishClaimRecord,
  type WishRecord,
} from './types/wishlist';

const STYLE_STORAGE_KEY = 'wish_tree_style_v1';
const MELODY_STORAGE_KEY = 'wish_tree_melody_v1';
const GARLAND_STORAGE_KEY = 'wish_tree_garland_v1';
const SESSION_STORAGE_PREFIX = 'wish_tree_family_v1_';

function loadSavedMelody(): MelodyId {
  try {
    const val = localStorage.getItem(MELODY_STORAGE_KEY);
    if (val && MELODY_OPTIONS.some((m) => m.id === val)) return val as MelodyId;
  } catch {
    // ignore storage errors
  }
  return 'jingle';
}

function loadSavedGarlandMode(): GarlandMode {
  try {
    const val = localStorage.getItem(GARLAND_STORAGE_KEY);
    if (val && GARLAND_MODE_OPTIONS.some((g) => g.id === val)) return val as GarlandMode;
  } catch {
    // ignore storage errors
  }
  return 'twinkle';
}

function loadSavedStyle(): RenderStyleId {
  try {
    const val = localStorage.getItem(STYLE_STORAGE_KEY);
    if (val && RENDER_STYLES.some((s) => s.id === val)) return val as RenderStyleId;
  } catch {
    // ignore storage errors
  }
  return 'normal';
}

function loadSavedFamily(uid: string): FamilySession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FamilySession>;
    if (parsed.familyId && parsed.displayName && parsed.uid === uid) {
      return {
        familyId: parsed.familyId,
        displayName: parsed.displayName,
        uid,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveFamily(session: FamilySession | null, uid: string): void {
  try {
    if (session) {
      localStorage.setItem(`${SESSION_STORAGE_PREFIX}${uid}`, JSON.stringify(session));
    } else {
      localStorage.removeItem(`${SESSION_STORAGE_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage errors
  }
}

function formatCountdown(nowMs: number): string {
  const diff = REVEAL_TIMESTAMP - nowMs;
  if (diff <= 0) return 'С Новым годом! Нажимайте на подарки под ёлкой';
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  if (days >= 1) {
    return `До Нового года (МСК): ${days} дн. ${hours} ч.`;
  }
  return `До открытия подарков: ${hours} ч. ${mins} мин.`;
}

function WishTreeApp() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const wishEngineRef = useRef<WishRoomEngine | null>(null);
  const santaEngineRef = useRef<SantaLoungeEngine | null>(null);
  const townEngineRef = useRef<TownEngine | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('tree');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<FamilySession | null>(null);
  const [wishesRaw, setWishesRaw] = useState<WishRecord[]>([]);
  const [claimsMap, setClaimsMap] = useState<Record<string, WishClaimRecord>>({});

  // Secret Santa lounge state
  const [santaPlayers, setSantaPlayers] = useState<SantaPlayerRecord[]>([]);
  const [santaState, setSantaState] = useState<SantaStateRecord | null>(null);
  const [mySantaAssignment, setMySantaAssignment] = useState<SantaAssignmentRecord | null>(null);
  // Default TRUE to strictly honor user's request allowing duplicates & self-draw
  const [allowDuplicatesAndSelf, setAllowDuplicatesAndSelf] = useState(true);
  const lastSeenRoundRef = useRef<number | null>(null);

  // Animal Town & Gift Factory state
  const [townState, setTownState] = useState<TownStateRecord>(DEFAULT_TOWN_STATE);
  const [townProfiles, setTownProfiles] = useState<TownProfileRecord[]>([]);
  const [visitedTown, setVisitedTown] = useState(false);
  const [switchedStyle, setSwitchedStyle] = useState(false);
  const [changedGarland, setChangedGarland] = useState(false);

  const [styleId, setStyleId] = useState<RenderStyleId>(loadSavedStyle);
  const [melodyId, setMelodyId] = useState<MelodyId>(loadSavedMelody);
  const [garlandMode, setGarlandMode] = useState<GarlandMode>(loadSavedGarlandMode);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);

  const [modal, setModal] = useState<ActiveModal>({ type: 'none' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const revealed = nowMs >= REVEAL_TIMESTAMP;
  const wasRevealedRef = useRef(revealed);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!wasRevealedRef.current && revealed) {
      wasRevealedRef.current = true;
      wishEngineRef.current?.triggerFireworks();
      festiveAudio.playWishChime();
      showToast('С Новым годом! Подарки под ёлкой открыты.');
    }
  }, [revealed, showToast]);

  const [emailVerified, setEmailVerified] = useState(false);

  // Firestore startup check + Auth listener
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (nextUser) {
        const saved = loadSavedFamily(nextUser.uid);
        setSession(saved);
      } else {
        setSession(null);
        setWishesRaw([]);
        setClaimsMap({});
        setSantaPlayers([]);
        setSantaState(null);
        setMySantaAssignment(null);
      }
    });
    return () => unsub();
  }, []);

  const isEmailVerified = emailVerified;
  const isAdmin = isAdminUser(user) || (emailVerified && isAdminUser(auth.currentUser));

  // Live Firestore subscriptions for active family (require verified email)
  const activeFamilyId = session?.familyId ?? null;
  const activeUid = session?.uid ?? null;
  useEffect(() => {
    if (!authReady || !isEmailVerified || !activeFamilyId || !activeUid) {
      setWishesRaw([]);
      setClaimsMap({});
      setSantaPlayers([]);
      setSantaState(null);
      setMySantaAssignment(null);
      lastSeenRoundRef.current = null;
      return;
    }

    const unsubWishes = subscribeWishes(
      activeFamilyId,
      (items) => setWishesRaw(items),
      (err) => showToast(formatReadableError(err)),
    );

    const unsubClaims = subscribeClaims(
      activeFamilyId,
      activeUid,
      revealed,
      (map) => setClaimsMap(map),
      (err) => console.warn('Claims subscription notice:', err),
    );

    const unsubSantaPlayers = subscribeSantaPlayers(
      activeFamilyId,
      (players) => setSantaPlayers(players),
      (err) => showToast(formatReadableError(err)),
    );

    const unsubSantaState = subscribeSantaState(
      activeFamilyId,
      (state) => {
        setSantaState(state);
        if (state) {
          setAllowDuplicatesAndSelf(state.allowDuplicatesAndSelf);
          if (
            lastSeenRoundRef.current !== null &&
            state.roundNumber > lastSeenRoundRef.current
          ) {
            santaEngineRef.current?.triggerFireworks();
            festiveAudio.playWishChime();
            showToast(`Раунд #${state.roundNumber}: карточки Тайного Санты розданы!`);
          }
          lastSeenRoundRef.current = state.roundNumber;
        } else {
          lastSeenRoundRef.current = 0;
        }
      },
      (err) => console.warn('Santa state notice:', err),
    );

    const unsubMyAssignment = subscribeMySantaAssignment(
      activeFamilyId,
      activeUid,
      (assignment) => setMySantaAssignment(assignment),
      (err) => console.warn('Santa assignment notice:', err),
    );

    const unsubTownState = subscribeTownState(
      activeFamilyId,
      (st) => setTownState(st),
      (err) => console.warn('Town state notice:', err),
    );

    const unsubTownProfiles = subscribeTownProfiles(
      activeFamilyId,
      (profs) => setTownProfiles(profs),
      (err) => console.warn('Town profiles notice:', err),
    );

    return () => {
      unsubWishes();
      unsubClaims();
      unsubSantaPlayers();
      unsubSantaState();
      unsubMyAssignment();
      unsubTownState();
      unsubTownProfiles();
    };
  }, [authReady, isEmailVerified, activeFamilyId, activeUid, revealed, showToast]);

  const enrichedWishes = useMemo<EnrichedWish[]>(() => {
    return wishesRaw.map((w) => {
      const claim = claimsMap[w.id];
      const canSeeTaker = Boolean(claim && (w.ownerUid !== session?.uid || revealed));
      return {
        ...w,
        takerUid: canSeeTaker ? claim.takerUid : null,
        takerName: canSeeTaker ? claim.takerName : null,
      };
    });
  }, [wishesRaw, claimsMap, session?.uid, revealed]);

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const styleIdRef = useRef(styleId);
  styleIdRef.current = styleId;
  const garlandModeRef = useRef(garlandMode);
  garlandModeRef.current = garlandMode;

  const handleRoomInteract = useCallback((target: InteractiveTarget) => {
    if (target.kind === 'desk') {
      festiveAudio.playPaperWrite();
      if (!sessionRef.current) {
        setModal({ type: 'join_family' });
        showToastRef.current('Войдите в семью, чтобы написать письмо Деду Морозу.');
        return;
      }
      setModal({ type: 'write_letter' });
      return;
    }
    if (target.kind === 'door') {
      festiveAudio.playDoorCreak();
      setModal({ type: 'door_exit' });
      return;
    }
    if (target.kind === 'window') return;
    if (target.kind === 'lamp') {
      const turnedOn = target.label.includes('включён');
      festiveAudio.playLampSwitch(turnedOn);
      showToastRef.current(target.label);
      return;
    }
    if ((target.kind === 'wish' || target.kind === 'gift') && target.wishId) {
      if (!sessionRef.current) {
        setModal({ type: 'join_family' });
        return;
      }
      setModal({ type: 'wish_detail', wishId: target.wishId });
    }
  }, []);

  // Live refs so deferred engine mount always receives up-to-date data immediately
  const enrichedWishesRef = useRef(enrichedWishes);
  enrichedWishesRef.current = enrichedWishes;
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;
  const santaPlayersRef = useRef(santaPlayers);
  santaPlayersRef.current = santaPlayers;
  const santaStateRef = useRef(santaState);
  santaStateRef.current = santaState;
  const townStateRef = useRef(townState);
  townStateRef.current = townState;
  const townProfilesRef = useRef(townProfiles);
  townProfilesRef.current = townProfiles;

  // Lazily create & cache each 3D scene on a single shared WebGL context for instant tab switches
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setHoverLabel(null);
    setContextLost(false);

    // Pause inactive scenes immediately (keeps their geometry & compiled shaders warm in GPU cache)
    if (activeTab !== 'tree') wishEngineRef.current?.setActive(false);
    if (activeTab !== 'santa') santaEngineRef.current?.setActive(false);
    if (activeTab !== 'town') townEngineRef.current?.setActive(false);

    const styleIndex = RENDER_STYLES.find((s) => s.id === styleIdRef.current)?.index ?? 0;

    const activateCachedOrBuild = (): boolean => {
      if (activeTab === 'tree') {
        const existing = wishEngineRef.current;
        if (existing) {
          existing.setStyleIndex(styleIndex);
          existing.setGarlandMode(garlandModeRef.current);
          existing.syncWishes(
            enrichedWishesRef.current,
            sessionRef.current?.uid ?? null,
            revealedRef.current,
          );
          existing.setActive(true);
          return true;
        }
        return false;
      }
      if (activeTab === 'town') {
        setVisitedTown(true);
        const existing = townEngineRef.current;
        if (existing) {
          const sess = sessionRef.current;
          const profs = townProfilesRef.current;
          const effectiveProfs =
            sess && !profs.some((p) => p.uid === sess.uid)
              ? [makeDefaultTownProfile(sess.uid, sess.displayName), ...profs]
              : profs;
          existing.setStyleIndex(styleIndex);
          existing.setGarlandMode(garlandModeRef.current);
          existing.syncTown(townStateRef.current, effectiveProfs, sess?.uid ?? null);
          existing.setActive(true);
          return true;
        }
        return false;
      }
      const existing = santaEngineRef.current;
      if (existing) {
        existing.setStyleIndex(styleIndex);
        existing.setGarlandMode(garlandModeRef.current);
        existing.syncPlayers(
          santaPlayersRef.current,
          sessionRef.current?.uid ?? null,
          santaStateRef.current?.status === 'started',
        );
        existing.setActive(true);
        return true;
      }
      return false;
    };

    // Instant resume when the tab was already opened once
    if (activateCachedOrBuild()) {
      setSceneReady(true);
      return;
    }

    // First visit to this tab: defer initial build by 1 rAF so tab UI paints immediately
    setSceneReady(false);
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled || !mountRef.current) return;
      const latestStyleIdx = RENDER_STYLES.find((s) => s.id === styleIdRef.current)?.index ?? 0;

      if (activeTab === 'tree') {
        const engine = new WishRoomEngine(container, {
          onInteract: handleRoomInteract,
          onHoverChange: (label) => setHoverLabel(label),
          onTimeOfDayChange: (part) => showToastRef.current(`За окном: ${part}`),
          onWebGLContextLost: () => setContextLost(true),
          onWebGLContextRestored: () => setContextLost(false),
        });
        engine.setStyleIndex(latestStyleIdx);
        engine.setGarlandMode(garlandModeRef.current);
        engine.syncWishes(
          enrichedWishesRef.current,
          sessionRef.current?.uid ?? null,
          revealedRef.current,
        );
        wishEngineRef.current = engine;
      } else if (activeTab === 'town') {
        const engine = new TownEngine(container, {
          onInteract: (target) => {
            if (!sessionRef.current) {
              setModal({ type: 'join_family' });
              showToastRef.current('Войдите в семью, чтобы улучшать город зверей.');
              return;
            }
            if (target.kind === 'building') {
              setModal({ type: 'town_building', buildingId: target.id });
            } else {
              setModal({ type: 'town_cottage', ownerUid: target.id });
            }
          },
          onHoverChange: (label) => setHoverLabel(label),
          onWebGLContextLost: () => setContextLost(true),
          onWebGLContextRestored: () => setContextLost(false),
        });
        engine.setStyleIndex(latestStyleIdx);
        engine.setGarlandMode(garlandModeRef.current);
        const sess = sessionRef.current;
        const profs = townProfilesRef.current;
        const effectiveProfs =
          sess && !profs.some((p) => p.uid === sess.uid)
            ? [makeDefaultTownProfile(sess.uid, sess.displayName), ...profs]
            : profs;
        engine.syncTown(townStateRef.current, effectiveProfs, sess?.uid ?? null);
        townEngineRef.current = engine;
      } else {
        const engine = new SantaLoungeEngine(container, {
          onClickSeat: (seatIndex) => {
            if (!sessionRef.current) {
              setModal({ type: 'join_family' });
              showToastRef.current('Войдите в семью, чтобы сесть на диван.');
              return;
            }
            festiveAudio.playPaperWrite();
            setModal({ type: 'santa_join', preferredSeat: seatIndex });
          },
          onClickPlayer: (playerUid) => {
            if (!sessionRef.current) {
              setModal({ type: 'join_family' });
              return;
            }
            setModal({ type: 'santa_player_info', playerUid });
          },
          onClickDeck: () => {
            if (!sessionRef.current) {
              setModal({ type: 'join_family' });
              showToastRef.current('Войдите в семью, чтобы играть в Тайного Санту.');
              return;
            }
            festiveAudio.playPaperWrite();
            setModal({ type: 'santa_card' });
          },
          onToggleLamp: (isOn) => {
            festiveAudio.playLampSwitch(isOn);
            showToastRef.current(isOn ? 'Торшер включён' : 'Торшер выключен');
          },
          onHoverChange: (label) => setHoverLabel(label),
          onTimeOfDayChange: (part) => showToastRef.current(`За окном: ${part}`),
          onWebGLContextLost: () => setContextLost(true),
          onWebGLContextRestored: () => setContextLost(false),
        });
        engine.setStyleIndex(latestStyleIdx);
        engine.setGarlandMode(garlandModeRef.current);
        engine.syncPlayers(
          santaPlayersRef.current,
          sessionRef.current?.uid ?? null,
          santaStateRef.current?.status === 'started',
        );
        santaEngineRef.current = engine;
      }

      setSceneReady(true);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [activeTab, handleRoomInteract]);

  const triggerAdminFx = useCallback((kind: 'fireworks' | 'santa' | 'sleigh' | 'blizzard') => {
    if (kind === 'fireworks') {
      wishEngineRef.current?.triggerFireworks();
      santaEngineRef.current?.triggerFireworks();
      townEngineRef.current?.triggerFireworks();
    } else if (kind === 'santa') {
      wishEngineRef.current?.triggerSantaPeek();
    } else if (kind === 'sleigh') {
      wishEngineRef.current?.triggerSleighFlyby();
    } else if (kind === 'blizzard') {
      wishEngineRef.current?.triggerBlizzard();
      santaEngineRef.current?.triggerBlizzard();
      townEngineRef.current?.triggerBlizzard();
    }
  }, []);

  const handleAdminSwitchFamily = useCallback(
    (code: string) => {
      if (!user || !isAdminUser(user)) return;
      const clean = code.trim().toUpperCase();
      if (!clean) return;
      const nextSession: FamilySession = {
        familyId: clean,
        displayName: sessionRef.current?.displayName || user.displayName?.split(' ')[0] || 'Админ',
        uid: user.uid,
      };
      saveFamily(nextSession, user.uid);
      setSession(nextSession);
    },
    [user],
  );

  // Attach F12 browser console API (window.wishAdmin) ONLY for verified admin mart73413@gmail.com
  useEffect(() => {
    if (!isAdmin) {
      detachAdminConsole();
      return;
    }
    attachAdminConsole({
      getFamilyId: () => sessionRef.current?.familyId ?? null,
      getWishes: () => enrichedWishesRef.current,
      getTownState: () => townStateRef.current,
      getTownProfiles: () => townProfilesRef.current,
      getSantaPlayers: () => santaPlayersRef.current,
      openPanel: () => setModal({ type: 'admin_panel' }),
      triggerFx: triggerAdminFx,
      switchFamily: handleAdminSwitchFamily,
    });
    return () => {
      detachAdminConsole();
    };
  }, [isAdmin, triggerAdminFx, handleAdminSwitchFamily]);

  // Global keyboard shortcuts, audio & shared GPU cleanup on full app unmount
  const isAdminRef = useRef(isAdmin);
  isAdminRef.current = isAdmin;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isAdminRef.current && (e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a' || e.key === 'Ф' || e.key === 'ф')) {
        e.preventDefault();
        setModal((prev) => (prev.type === 'admin_panel' ? { type: 'none' } : { type: 'admin_panel' }));
        return;
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      detachAdminConsole();
      wishEngineRef.current?.dispose();
      wishEngineRef.current = null;
      santaEngineRef.current?.dispose();
      santaEngineRef.current = null;
      townEngineRef.current?.dispose();
      townEngineRef.current = null;
      disposeSharedGpu();
      festiveAudio.dispose();
    };
  }, []);

  // Sync style changes to whichever engine is active
  useEffect(() => {
    const idx = RENDER_STYLES.find((s) => s.id === styleId)?.index ?? 0;
    wishEngineRef.current?.setStyleIndex(idx);
    santaEngineRef.current?.setStyleIndex(idx);
    townEngineRef.current?.setStyleIndex(idx);
    if (styleId !== 'normal') setSwitchedStyle(true);
    try {
      localStorage.setItem(STYLE_STORAGE_KEY, styleId);
    } catch {
      // ignore storage errors
    }
  }, [styleId]);

  // Sync garland mode to whichever engine is active
  useEffect(() => {
    wishEngineRef.current?.setGarlandMode(garlandMode);
    santaEngineRef.current?.setGarlandMode(garlandMode);
    townEngineRef.current?.setGarlandMode(garlandMode);
    try {
      localStorage.setItem(GARLAND_STORAGE_KEY, garlandMode);
    } catch {
      // ignore storage errors
    }
  }, [garlandMode]);

  // Keep selected melody synchronized with audio engine
  useEffect(() => {
    festiveAudio.setMelody(melodyId, false);
    try {
      localStorage.setItem(MELODY_STORAGE_KEY, melodyId);
    } catch {
      // ignore storage errors
    }
  }, [melodyId]);

  // Sync wishes to Wish Tree engine
  useEffect(() => {
    wishEngineRef.current?.syncWishes(enrichedWishes, session?.uid ?? null, revealed);
  }, [enrichedWishes, session?.uid, revealed, activeTab]);

  // Sync players & game state to Secret Santa lounge engine
  useEffect(() => {
    santaEngineRef.current?.syncPlayers(
      santaPlayers,
      session?.uid ?? null,
      santaState?.status === 'started',
    );
  }, [santaPlayers, session?.uid, santaState?.status, activeTab]);

  // Sync town state & player cottages to 3D TownEngine
  const myTownProfile = useMemo<TownProfileRecord | null>(() => {
    if (!session) return null;
    return (
      townProfiles.find((p) => p.uid === session.uid) ??
      makeDefaultTownProfile(session.uid, session.displayName)
    );
  }, [session, townProfiles]);

  const effectiveTownProfiles = useMemo<TownProfileRecord[]>(() => {
    if (!session || !myTownProfile) return townProfiles;
    if (townProfiles.some((p) => p.uid === session.uid)) return townProfiles;
    return [myTownProfile, ...townProfiles];
  }, [session, myTownProfile, townProfiles]);

  useEffect(() => {
    townEngineRef.current?.syncTown(townState, effectiveTownProfiles, session?.uid ?? null);
  }, [townState, effectiveTownProfiles, session?.uid, activeTab]);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setBusy(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignUp = async (email: string, password: string) => {
    setBusy(true);
    setError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(cred.user).catch(() => {});
      showToast('Аккаунт создан! Подтвердите почту по ссылке из письма.');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (email: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email);
      return true;
    } catch (err) {
      setError(formatReadableError(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      showToast('Письмо с подтверждением отправлено повторно.');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    setError(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      setEmailVerified(Boolean(refreshed?.emailVerified));
      if (refreshed?.emailVerified) {
        showToast('Почта подтверждена! Теперь введите код семьи.');
      } else {
        setError('Почта пока не подтверждена. Откройте письмо (или папку «Спам») и перейдите по ссылке.');
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleJoinFamily = async (code: string, name: string) => {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const result = await joinOrCreateFamily(code, name, user.uid);
      const nextSession: FamilySession = { ...result, uid: user.uid };
      saveFamily(nextSession, user.uid);
      setSession(nextSession);
      setModal({ type: 'none' });
      showToast(`Добро пожаловать в семью ${result.familyId}!`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitWish = async (body: string, colorIndex: number, editingWishId?: string) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      if (editingWishId) {
        await updateWishBody(session.familyId, editingWishId, session.displayName, body, colorIndex);
        setModal({ type: 'none' });
        showToast('Письмо обновлено.');
      } else {
        await createWish(session.familyId, session.uid, session.displayName, body, colorIndex);
        setModal({ type: 'none' });
        wishEngineRef.current?.triggerFireworks();
        wishEngineRef.current?.triggerSantaPeek();
        festiveAudio.playDoorCreak();
        festiveAudio.playWishChime();
        showToast('Дед Мороз выглянул в дверь — шарик на ёлке!');
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWish = async (wish: EnrichedWish) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      await deleteWish(session.familyId, wish.id, wish.isClaimed);
      setModal({ type: 'none' });
      showToast('Желание убрано с ёлки.');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleClaimWish = async (wish: EnrichedWish) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      await claimWish(session.familyId, wish, session.uid, session.displayName);
      wishEngineRef.current?.triggerFireworks();
      wishEngineRef.current?.triggerSleighFlyby();
      festiveAudio.playSleighBells();
      festiveAudio.playWishChime();
      showToast('В окне пролетают сани — подарок появился под ёлкой!');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseWish = async (wish: EnrichedWish) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      await releaseWishClaim(session.familyId, wish.id);
      showToast('Желание снова свободно на ёлке.');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSantaSeat = async (data: {
    displayName: string;
    seatIndex: number;
    shirtColor: string;
    hatColor: string;
    wishText: string;
  }) => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const exists = santaPlayers.some((p) => p.uid === session.uid);
      await joinOrUpdateSantaSeat({
        familyId: session.familyId,
        uid: session.uid,
        ...data,
        exists,
      });
      setModal({ type: 'none' });
      festiveAudio.playWishChime();
      showToast(exists ? 'Место и желание обновлены!' : 'Вы заняли место на диване!');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveSantaSeat = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      await leaveSantaSeat(session.familyId, session.uid, Boolean(mySantaAssignment));
      setModal({ type: 'none' });
      showToast('Вы встали с дивана.');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStartSantaDraw = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const nextRound = await startSantaDraw({
        familyId: session.familyId,
        players: santaPlayers,
        currentRound: santaState?.roundNumber ?? 0,
        allowDuplicatesAndSelf,
        starterUid: session.uid,
        starterName: session.displayName,
      });
      lastSeenRoundRef.current = nextRound;
      santaEngineRef.current?.triggerFireworks();
      festiveAudio.playWishChime();
      setModal({ type: 'santa_card' });
      showToast(`Раунд #${nextRound}: карточки розданы!`);
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (user) saveFamily(null, user.uid);
    await signOut(auth).catch(() => {});
    setSession(null);
    setModal({ type: 'none' });
    showToast('Вы вышли из аккаунта.');
  };

  // Town action handlers
  const handleClaimDaily = async () => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      const { reward, nextStreak } = await claimDailyCandyReward(
        session.familyId,
        myTownProfile,
        session.displayName,
      );
      festiveAudio.playWishChime();
      showToast(`День ${nextStreak}: вы получили +${reward} конфет!`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleClaimTask = async (taskId: string, reward: number) => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      await grantCandies(session.familyId, myTownProfile, session.displayName, reward, {
        completeTaskId: taskId,
      });
      festiveAudio.playWishChime();
      showToast(`Задание выполнено: +${reward} конфет!`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAnswerQuiz = async (quizId: string, isCorrect: boolean, reward: number) => {
    if (!isCorrect) return;
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      await grantCandies(session.familyId, myTownProfile, session.displayName, reward, {
        answerQuizId: quizId,
      });
      festiveAudio.playWishChime();
      showToast(`Верно! Вы получили +${reward} конфет.`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeBuilding = async (buildingId: TownBuildingId) => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      const res = await upgradeTownBuilding({
        familyId: session.familyId,
        state: townState,
        profile: myTownProfile,
        displayName: session.displayName,
        buildingId,
      });
      townEngineRef.current?.triggerFireworks();
      festiveAudio.playSleighBells();
      showToast(`Здание улучшено до уровня ${res.nextLevel}!`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBuyDecor = async (decorId: TownDecorId) => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      await buyTownDecoration({
        familyId: session.familyId,
        state: townState,
        profile: myTownProfile,
        displayName: session.displayName,
        decorId,
      });
      townEngineRef.current?.triggerFireworks();
      festiveAudio.playWishChime();
      showToast('Новое украшение появилось на площади города!');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeCottage = async () => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      const nextLv = await upgradePersonalCottage(
        session.familyId,
        myTownProfile,
        session.displayName,
      );
      townEngineRef.current?.triggerFireworks();
      festiveAudio.playWishChime();
      showToast(`Ваш домик улучшен до уровня ${nextLv}!`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateCottageColors = async (roof: string, wall: string) => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      await updateCottageColors(session.familyId, myTownProfile, session.displayName, roof, wall);
      showToast('Домик перекрашен!');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBuyOrEquipCosmetic = async (itemId: string) => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      const action = await buyOrEquipCosmetic(
        session.familyId,
        myTownProfile,
        session.displayName,
        itemId,
      );
      const item = getCosmeticById(itemId);
      // Cross-room cosmetic sync: automatically update Secret Santa seated character colors!
      if (item && (item.slot === 'hat' || item.slot === 'shirt')) {
        const mySeat = santaPlayers.find((p) => p.uid === session.uid);
        if (mySeat) {
          await joinOrUpdateSantaSeat({
            familyId: session.familyId,
            uid: session.uid,
            displayName: mySeat.displayName,
            seatIndex: mySeat.seatIndex,
            shirtColor: item.slot === 'shirt' ? item.swatch : mySeat.shirtColor,
            hatColor: item.slot === 'hat' ? item.swatch : mySeat.hatColor,
            wishText: mySeat.wishText,
            exists: true,
          }).catch(() => {});
        }
      }
      festiveAudio.playWishChime();
      showToast(action === 'bought' ? `Куплено и надето: ${item?.name ?? ''}!` : `Выбрано: ${item?.name ?? ''}`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGrantMiniGameReward = async (amount: number, gameLabel: string) => {
    if (!session || !myTownProfile) return;
    setBusy(true);
    setError(null);
    try {
      await grantCandies(session.familyId, myTownProfile, session.displayName, amount);
      festiveAudio.playWishChime();
      showToast(`${gameLabel}: вы получили +${amount} конфет!`);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setBusy(false);
    }
  };

  const claimedByMeCount = useMemo(
    () => (session ? enrichedWishes.filter((w) => w.takerUid === session.uid).length : 0),
    [enrichedWishes, session],
  );
  const isSeatedInSanta = Boolean(session && santaPlayers.some((p) => p.uid === session.uid));
  const dailyReady = Boolean(
    myTownProfile && myTownProfile.lastDailyClaimDay !== getTodayDayKey(),
  );
  const storySummary = useMemo(
    () => getStoryProgressSummary(townState, myTownProfile?.completedTaskIds ?? []),
    [townState, myTownProfile?.completedTaskIds],
  );
  const taskEligibility = useMemo<Record<string, boolean>>(() => {
    const wroteWish = Boolean(session && wishesRaw.some((w) => w.ownerUid === session.uid));
    const hasClaim = claimedByMeCount > 0;
    const anyBuilt =
      townState.factoryLv +
        townState.bakeryLv +
        townState.postLv +
        townState.workshopLv +
        townState.observatoryLv +
        townState.stableLv >
      0;
    return {
      task_visit_town: visitedTown,
      task_write_wish: wroteWish,
      task_claim_wish: hasClaim,
      task_join_santa: isSeatedInSanta,
      task_switch_style: switchedStyle,
      task_garland_mode: changedGarland,
      task_upgrade_building: anyBuilt,
      task_upgrade_cottage: Boolean(myTownProfile && myTownProfile.cottageLv > 0),
    };
  }, [
    session,
    wishesRaw,
    claimedByMeCount,
    isSeatedInSanta,
    visitedTown,
    switchedStyle,
    changedGarland,
    townState,
    myTownProfile,
  ]);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#464d5b] select-none">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div
        ref={mountRef}
        className={`absolute inset-0 h-full w-full transition-opacity duration-200 ${
          sceneReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#2c3340]/90 p-6 text-center">
          <p className="max-w-sm rounded-2xl border border-white/20 bg-[#1d2430] p-5 text-sm font-bold text-[#f4f7ff]">
            Контекст 3D-графики временно прерван. Подождите секунду или обновите страницу.
          </p>
        </div>
      )}

      {/* Compact Top Header + Tab Switcher */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-10 flex flex-col items-center px-4 pt-2.5 text-center">
        <h1 className="font-display text-[clamp(1.5rem,3.3vw,2.35rem)] leading-tight text-[#ffd76a] drop-shadow-[0_2px_6px_rgba(0,0,0,0.48)]">
          Семейная ёлка желаний
        </h1>
        <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-2 text-xs font-bold tabular-nums text-[#f2f5fc] drop-shadow-[0_1px_4px_rgba(0,0,0,0.68)] sm:text-[13px]">
          <span>
            {activeTab === 'tree'
              ? formatCountdown(nowMs)
              : activeTab === 'santa'
                ? `Гостиная Тайного Санты · На диванах: ${santaPlayers.length}`
                : `Город зверей · Вложено конфет: ${townState.totalContributed}`}
          </span>
          {session && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Семья {session.familyId} / {session.displayName}
              </span>
            </>
          )}
        </div>

        {/* Clean 3-tab switcher */}
        <div
          role="tablist"
          aria-label="Разделы"
          className="pointer-events-auto mt-2 inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#1d2430]/92 p-1 shadow-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tree'}
            onClick={() => setActiveTab('tree')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3 sm:text-xs ${
              activeTab === 'tree'
                ? 'bg-[#fff8ec] text-[#232a45] shadow-sm'
                : 'text-[#d8e0ef] hover:bg-white/10 hover:text-white'
            }`}
          >
            <TreePine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ёлка</span>
            <span className="hidden sm:inline">желаний</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'santa'}
            onClick={() => setActiveTab('santa')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3 sm:text-xs ${
              activeTab === 'santa'
                ? 'bg-[#fff8ec] text-[#232a45] shadow-sm'
                : 'text-[#d8e0ef] hover:bg-white/10 hover:text-white'
            }`}
          >
            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
            Тайный Санта
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'town'}
            onClick={() => setActiveTab('town')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3 sm:text-xs ${
              activeTab === 'town'
                ? 'bg-[#fff8ec] text-[#232a45] shadow-sm'
                : 'text-[#d8e0ef] hover:bg-white/10 hover:text-white'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Город
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setModal({ type: 'admin_panel' })}
              title="Панель администратора (Ctrl+Shift+A)"
              className="inline-flex items-center gap-1 rounded-lg border border-[#ffd76a]/45 bg-[#3b2e19]/90 px-2.5 py-1 text-[11px] font-extrabold text-[#ffe699] transition-colors hover:bg-[#4f3d20] whitespace-nowrap shrink-0 sm:text-xs"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Админ</span>
            </button>
          )}
        </div>

        {/* Compact clickable storyline chip on the Town tab */}
        {activeTab === 'town' && (
          <button
            type="button"
            onClick={() => setModal({ type: 'town_tasks', initialTab: 'story' })}
            className={`pointer-events-auto mt-1.5 inline-flex max-w-[94vw] items-center gap-1.5 rounded-xl border px-3 py-1 text-[11px] font-extrabold shadow-md transition-colors sm:text-xs ${
              storySummary.hasClaimableReward
                ? 'border-[#ffd76a] bg-[#3b2e19]/95 text-[#ffe699] hover:bg-[#4d3c20]'
                : 'border-white/15 bg-[#1d2430]/92 text-[#eef3ff] hover:bg-[#2a3344]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#ffd76a]" aria-hidden="true" />
            <span className="truncate">
              {storySummary.allFinished
                ? 'Сюжет пройден: Город снова сияет!'
                : storySummary.hasClaimableReward
                  ? `Награда: ${storySummary.activeChapter.chapterLabel} «${storySummary.activeChapter.title}»!`
                  : `${storySummary.activeChapter.heroEmoji} ${storySummary.activeChapter.chapterLabel}: ${storySummary.activeChapter.title}`}
            </span>
            {storySummary.hasClaimableReward && (
              <span className="shrink-0 rounded bg-[#ffd76a] px-1 text-[10px] font-black text-[#232a45]">
                +{storySummary.activeChapter.reward}
              </span>
            )}
          </button>
        )}
      </header>

      {/* Subtle Hover Hint or Toast above Bottom Dock */}
      {(toast || hoverLabel) && modal.type === 'none' && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4 transition-all duration-200 ${
            dockCollapsed ? 'bottom-12' : 'bottom-[96px]'
          }`}
        >
          <div className="rounded-xl border border-white/15 bg-[#1d2430]/92 px-3.5 py-1.5 text-center text-xs font-bold text-[#f5f8ff] shadow-lg">
            {toast ?? hoverLabel}
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <BottomDock
        activeTab={activeTab}
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsed((c) => !c)}
        isInFamily={Boolean(session)}
        claimedByMeCount={claimedByMeCount}
        styleId={styleId}
        onSelectStyle={setStyleId}
        soundOn={soundOn}
        melodyId={melodyId}
        onToggleSound={() => {
          festiveAudio.setMelody(melodyId, false);
          setSoundOn(festiveAudio.toggleMusic());
        }}
        onSelectMelody={(id) => {
          setMelodyId(id);
          const playing = festiveAudio.setMelody(id, true);
          setSoundOn(playing);
          const label = MELODY_OPTIONS.find((m) => m.id === id)?.label ?? id;
          showToast(`Мелодия: ${label}`);
        }}
        garlandMode={garlandMode}
        onSelectGarlandMode={(mode) => {
          setGarlandMode(mode);
          setChangedGarland(true);
          const label = GARLAND_MODE_OPTIONS.find((g) => g.id === mode)?.label ?? mode;
          showToast(`Гирлянда: ${label}`);
        }}
        onOpenAuth={() => setModal({ type: 'join_family' })}
        onWriteLetter={() => {
          festiveAudio.playPaperWrite();
          setModal({ type: 'write_letter' });
        }}
        onOpenMyGifts={() => setModal({ type: 'my_gifts' })}
        onTriggerBlizzard={() => {
          wishEngineRef.current?.triggerBlizzard();
          santaEngineRef.current?.triggerBlizzard();
          townEngineRef.current?.triggerBlizzard();
          showToast('Метель усилилась!');
        }}
        onRotateLeft={() => {
          wishEngineRef.current?.rotateByStep(Math.PI / 2);
          santaEngineRef.current?.rotateByStep(Math.PI / 2);
          townEngineRef.current?.rotateByStep(Math.PI / 2);
        }}
        onRotateRight={() => {
          wishEngineRef.current?.rotateByStep(-Math.PI / 2);
          santaEngineRef.current?.rotateByStep(-Math.PI / 2);
          townEngineRef.current?.rotateByStep(-Math.PI / 2);
        }}
        isSeatedInSanta={isSeatedInSanta}
        hasSantaCard={Boolean(mySantaAssignment)}
        santaPlayerCount={santaPlayers.length}
        santaRoundNumber={santaState?.roundNumber ?? 0}
        santaBusy={busy}
        onOpenSantaJoin={() => setModal({ type: 'santa_join' })}
        onOpenSantaCard={() => setModal({ type: 'santa_card' })}
        onStartSantaDraw={handleStartSantaDraw}
        candies={myTownProfile?.candies ?? 0}
        dailyReady={dailyReady || storySummary.hasClaimableReward}
        onOpenTownTasks={() =>
          setModal({
            type: 'town_tasks',
            initialTab: storySummary.hasClaimableReward
              ? 'story'
              : dailyReady
                ? 'daily'
                : 'story',
          })
        }
        onOpenTownShop={() => setModal({ type: 'town_shop', initialTab: 'buildings' })}
        onOpenTownGames={() => setModal({ type: 'town_games', initialGame: 'menu' })}
      />

      {/* Focused Parchment Dialogs */}
      <RoomModals
        modal={modal}
        onClose={() => {
          setError(null);
          setModal({ type: 'none' });
        }}
        user={user}
        emailVerified={isEmailVerified}
        session={session}
        wishes={enrichedWishes}
        revealed={revealed}
        busy={busy}
        error={error}
        onClearError={() => setError(null)}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onPasswordReset={handlePasswordReset}
        onResendVerification={handleResendVerification}
        onCheckVerification={handleCheckVerification}
        onJoinFamily={handleJoinFamily}
        onSubmitWish={handleSubmitWish}
        onDeleteWish={handleDeleteWish}
        onClaimWish={handleClaimWish}
        onReleaseWish={handleReleaseWish}
        onOpenWriteEdit={(w) => setModal({ type: 'write_letter', editingWish: w })}
        onOpenWishDetail={(id) => setModal({ type: 'wish_detail', wishId: id })}
        onSwitchFamily={() => setModal({ type: 'join_family' })}
        onSignOut={handleSignOut}
        santaPlayers={santaPlayers}
        santaState={santaState}
        mySantaAssignment={mySantaAssignment}
        allowDuplicatesAndSelf={allowDuplicatesAndSelf}
        onToggleAllowDuplicatesAndSelf={setAllowDuplicatesAndSelf}
        onSaveSantaSeat={handleSaveSantaSeat}
        onLeaveSantaSeat={handleLeaveSantaSeat}
        onStartSantaDraw={handleStartSantaDraw}
        onOpenSantaJoin={(seat) => setModal({ type: 'santa_join', preferredSeat: seat })}
      />

      {/* Town Modals (Tasks, Shop, Buildings, Cottage, Mini-Games) */}
      <TownModals
        modal={modal}
        onClose={() => {
          setError(null);
          setModal({ type: 'none' });
        }}
        townState={townState}
        myProfile={myTownProfile}
        allProfiles={effectiveTownProfiles}
        taskEligibility={taskEligibility}
        busy={busy}
        error={error}
        onClaimDaily={handleClaimDaily}
        onClaimTask={handleClaimTask}
        onAnswerQuiz={handleAnswerQuiz}
        onUpgradeBuilding={handleUpgradeBuilding}
        onBuyDecor={handleBuyDecor}
        onUpgradeCottage={handleUpgradeCottage}
        onUpdateCottageColors={handleUpdateCottageColors}
        onBuyOrEquipCosmetic={handleBuyOrEquipCosmetic}
        onGrantMiniGameReward={handleGrantMiniGameReward}
      />

      {/* Admin Control Panel (strictly gated to verified mart73413@gmail.com) */}
      {isAdmin && (
        <AdminModal
          open={modal.type === 'admin_panel'}
          onClose={() => setModal({ type: 'none' })}
          familyId={session?.familyId ?? null}
          wishes={wishesRaw}
          townState={townState}
          townProfiles={townProfiles}
          santaPlayers={santaPlayers}
          onSwitchFamily={handleAdminSwitchFamily}
          onTriggerFx={triggerAdminFx}
          onToast={showToast}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WishTreeApp />
    </ErrorBoundary>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Globe,
  Settings,
  Volume2,
  VolumeX,
  Swords,
  Zap,
  Users,
  Trophy,
  Target,
  UserCircle,
  ShoppingBag,
  Shield,
  MapPin,
  Sliders,
  Coins,
  Check,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import {
  PlayersPanel,
  ProfilePanel,
  SettingsPanel,
  ShopPanel,
  StadiumsPanel,
  TournamentPanel,
} from './components/GamePanels';
import { GoalFightLogo } from './components/GoalFightLogo';
import { MatchHud } from './components/MatchHud';
import { MobileControls } from './components/MobileControls';
import { AdminPanel, OnlineLobbyPanel } from './components/OnlineAdminPanels';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { DEFAULT_PLAYERS } from './data/roster';
import { DEFAULT_SHOP_ITEMS } from './data/shop';
import { DEFAULT_STADIUMS } from './data/stadiums';
import { logoutUser } from './firebase/auth';
import { auth } from './firebase/config';
import {
  checkIsAdmin,
  ensureUserProfile,
  loadAnnouncements,
  loadLeaderboard,
  loadOwnedItems,
  loadReportsAdmin,
  loadTournaments,
  loadUserMatches,
  purchaseShopItem,
  recordMatchResult,
  saveAnnouncementAdmin,
  saveCustomPlayerAdmin,
  saveProfileUpdates,
  saveTournamentAdmin,
  submitPlayerReport,
  updateReportStatusAdmin,
} from './firebase/firestoreService';
import { GoalFight2DEngine } from './game/GoalFight2DEngine';
import { MultiplayerClient, ServerMessage } from './game/multiplayerClient';
import { emptyInput } from './game/physics';
import {
  AnnouncementItem,
  BallSkin,
  CameraMode,
  CelebrationStyle,
  ControlsConfig,
  DEFAULT_CONTROLS_CONFIG,
  DEFAULT_SETTINGS,
  GameMode,
  GameSettings,
  InputState,
  LightingMode,
  MatchRecord,
  MatchState,
  PlayerDefinition,
  PublicProfile,
  ReportItem,
  RoomSummary,
  ShopItem,
  StadiumDefinition,
  TournamentItem,
  WeaponId,
} from './game/types';
import { getT } from './i18n/translations';

type Screen = 'splash' | 'menu' | 'playing';
type ActivePanel =
  | null
  | 'auth'
  | 'online'
  | 'friends'
  | 'tournament'
  | 'players'
  | 'stadiums'
  | 'shop'
  | 'profile'
  | 'settings'
  | 'admin'
  | 'layout_editor';

const GUEST_PROFILE: PublicProfile = {
  uid: 'guest',
  displayName: 'Guest Fighter',
  photoUrl: '',
  level: 1,
  xp: 0,
  points: 100,
  coins: 500,
  wins: 0,
  losses: 0,
  goalsScored: 0,
  takedowns: 0,
  selectedPlayerId: 'titan',
  selectedStadiumId: 'pro_arena',
  equippedBallId: 'classic',
  equippedKitId: 'default',
  equippedBootsId: '#111827',
  equippedCelebrationId: 'roar',
  equippedWeaponId: 'gloves',
};

function loadInitialSettings(): GameSettings {
  try {
    const raw = localStorage.getItem('gf_settings');
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const migrated = localStorage.getItem('gf_duration_60_v1') === '1';
    let matchDurationSec = parsed.matchDurationSec ?? DEFAULT_SETTINGS.matchDurationSec;
    if (!migrated) {
      matchDurationSec = 60;
      localStorage.setItem('gf_duration_60_v1', '1');
    }
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      matchDurationSec,
      controls: {
        ...DEFAULT_CONTROLS_CONFIG,
        ...(parsed.controls || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GoalFight2DEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const inputRef = useRef<InputState>(emptyInput());
  const keysRef = useRef<Set<string>>(new Set());
  const matchActiveOnlineRef = useRef(false);

  const [settings, setSettings] = useState<GameSettings>(loadInitialSettings);
  const [screen, setScreen] = useState<Screen>('splash');
  const [panel, setPanel] = useState<ActivePanel>(null);
  const [isMuted, setIsMuted] = useState(false);

  // Firebase Auth & Profile
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [guestAccepted, setGuestAccepted] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<PublicProfile>(GUEST_PROFILE);
  const [ownedIds, setOwnedIds] = useState<string[]>([]);

  // Data catalogs + uploaded local Assets
  const [players, setPlayers] = useState<PlayerDefinition[]>(DEFAULT_PLAYERS);
  const [stadiums] = useState<StadiumDefinition[]>(DEFAULT_STADIUMS);
  const [shopItems] = useState<ShopItem[]>(DEFAULT_SHOP_ITEMS);
  const [playerAssets, setPlayerAssets] = useState<Record<string, string>>({});
  const [stadiumAssets, setStadiumAssets] = useState<Record<string, string>>({});

  // Live DB content
  const [tournaments, setTournaments] = useState<TournamentItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<PublicProfile[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);

  // Match runtime state
  const [hudState, setHudState] = useState<MatchState | null>(null);
  const [localSlot, setLocalSlot] = useState<0 | 1>(0);
  const [activeMode, setActiveMode] = useState<GameMode>('quick');
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);

  // Multiplayer state
  const [mpConnected, setMpConnected] = useState(false);
  const [mpSearching, setMpSearching] = useState(false);
  const [mpRooms, setMpRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null);
  const [roomSlot, setRoomSlot] = useState<0 | 1>(0);
  const [readyStates, setReadyStates] = useState<[boolean, boolean]>([false, false]);
  const [playersInRoom, setPlayersInRoom] = useState<[{ name: string } | null, { name: string } | null]>([null, null]);
  const [mpError, setMpError] = useState('');

  // Touch layout editor state
  const [editBtnKey, setEditBtnKey] = useState<keyof Omit<ControlsConfig, 'opacity' | 'alwaysShowTouch'>>('shoot');

  const t = getT(settings.language);
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900);

  // Sync HTML dir/lang & persist settings
  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('gf_settings', JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
    engineRef.current?.setAudioVolumes(
      isMuted ? 0 : settings.sfxVolume,
      isMuted ? 0 : settings.crowdVolume
    );
    engineRef.current?.setCameraMode(settings.cameraMode);
    engineRef.current?.setAiDifficulty(settings.aiDifficulty);
    const activeStad = stadiums.find((s) => s.id === profile.selectedStadiumId) || stadiums[0];
    engineRef.current?.setStadium(activeStad.theme, settings.lighting);
  }, [settings, isMuted, profile.selectedStadiumId, stadiums]);

  // Discover user-uploaded portraits & stadium banners inside /Assets/
  useEffect(() => {
    fetch('/api/assets/list')
      .then((r) => r.json())
      .then((data: Record<string, { filename: string; url: string }[]>) => {
        const pMap: Record<string, string> = {};
        (data.Players || []).forEach((f) => {
          const id = f.filename.replace(/\.[^.]+$/, '');
          pMap[id] = f.url;
        });
        const sMap: Record<string, string> = {};
        (data.Stadiums || []).forEach((f) => {
          const id = f.filename.replace(/\.[^.]+$/, '');
          sMap[id] = f.url;
        });
        setPlayerAssets(pMap);
        setStadiumAssets(sMap);
        engineRef.current?.setCustomPortraits(pMap);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    engineRef.current?.setCustomPortraits(playerAssets);
  }, [playerAssets]);

  // Load Firebase Auth state + profile + admin check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          const prof = await ensureUserProfile(fbUser, settings.language);
          setProfile(prof);
          const [owned, adminFlag] = await Promise.all([
            loadOwnedItems(fbUser.uid).catch(() => []),
            checkIsAdmin(fbUser),
          ]);
          setOwnedIds(owned);
          setIsAdmin(adminFlag);
          if (adminFlag) {
            loadReportsAdmin().then(setReports).catch(() => {});
          }
          loadUserMatches(fbUser.uid).then(setMatches).catch(() => {});
        } catch {
          // Keep session playable
        }
      } else {
        setProfile(GUEST_PROFILE);
        setOwnedIds([]);
        setIsAdmin(false);
        setMatches([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [settings.language]);

  // Load public catalog info once auth resolves
  useEffect(() => {
    if (!authReady) return;
    loadTournaments().then(setTournaments).catch(() => {});
    loadLeaderboard().then(setLeaderboard).catch(() => {});
    loadAnnouncements()
      .then((list) => {
        setAnnouncements(list);
        const top = list[0];
        if (top) {
          engineRef.current?.setAdBannerText(settings.language === 'ar' ? top.textAr : top.textEn);
        }
      })
      .catch(() => {});
  }, [authReady, settings.language]);

  const showBanner = useCallback((text: string) => {
    const key = Date.now() + Math.random();
    setBanner({ text, key });
    window.setTimeout(() => {
      setBanner((prev) => (prev && prev.key === key ? null : prev));
    }, 1500);
  }, []);

  const getFighterDef = useCallback(
    (id: string) => players.find((p) => p.id === id) || players[0],
    [players]
  );

  // Mount Three.js engine once in isolated container
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const homeDef = DEFAULT_PLAYERS[0];
    const awayDef = DEFAULT_PLAYERS[1];
    const engine = new GoalFight2DEngine(
      host,
      { id: 'home', name: 'TITAN', def: homeDef },
      { id: 'away', name: 'FALCON', def: awayDef },
      {
        onHudUpdate: (s) => setHudState({ ...s, score: [...s.score] as [number, number], fighters: [{ ...s.fighters[0] }, { ...s.fighters[1] }], ball: { ...s.ball } }),
        onBannerEvent: (type) => {
          const curLang = JSON.parse(localStorage.getItem('gf_settings') || '{}').language || 'ar';
          const tr = getT(curLang === 'en' ? 'en' : 'ar');
          if (type === 'goal') showBanner(tr.hud.goal);
          else if (type === 'takedown') showBanner(tr.hud.takedownBanner);
          else if (type === 'special') showBanner(tr.hud.specialReady.replace('!', ''));
          else if (type === 'weapon') showBanner(tr.hud.weaponBanner);
        },
        onMatchFinished: (finalState) => {
          handleMatchEndRef.current(finalState);
        },
      }
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [showBanner]);

  // Match finish reward & Firestore persistence handler
  const handleMatchEndRef = useRef<(s: MatchState) => void>(() => {});
  useEffect(() => {
    handleMatchEndRef.current = (finalState: MatchState) => {
      if (finalState.mode === 'training') return;
      const myS = localSlot;
      const won = finalState.winnerSlot === myS;
      const draw = finalState.winnerSlot === 'draw';
      const coinsEarned = draw ? 60 : won ? 120 : 35;
      const pointsDelta = draw ? 10 : won ? 35 : -10;
      const myF = finalState.fighters[myS];
      const oppF = finalState.fighters[myS === 0 ? 1 : 0];

      const nextProfile: PublicProfile = {
        ...profile,
        coins: profile.coins + coinsEarned,
        points: Math.max(0, profile.points + pointsDelta),
        wins: profile.wins + (won ? 1 : 0),
        losses: profile.losses + (!won && !draw ? 1 : 0),
        goalsScored: profile.goalsScored + myF.goals,
        takedowns: profile.takedowns + myF.takedowns,
        xp: profile.xp + (won ? 100 : 45),
        level: Math.floor((profile.xp + (won ? 100 : 45)) / 250) + 1,
      };
      setProfile(nextProfile);

      if (user) {
        void saveProfileUpdates(user.uid, {
          coins: nextProfile.coins,
          points: nextProfile.points,
          wins: nextProfile.wins,
          losses: nextProfile.losses,
          goalsScored: nextProfile.goalsScored,
          takedowns: nextProfile.takedowns,
          xp: nextProfile.xp,
          level: nextProfile.level,
        }).catch(() => {});
        void recordMatchResult(user.uid, {
          opponentName: oppF.name,
          mode: finalState.mode,
          stadiumId: profile.selectedStadiumId,
          playerScore: finalState.score[myS],
          opponentScore: finalState.score[myS === 0 ? 1 : 0],
          takedowns: myF.takedowns,
          result: draw ? 'draw' : won ? 'win' : 'loss',
          coinsEarned,
          pointsDelta,
        }).then(() => {
          loadUserMatches(user.uid).then(setMatches).catch(() => {});
          loadLeaderboard().then(setLeaderboard).catch(() => {});
        }).catch(() => {});
      }
    };
  }, [localSlot, profile, user]);

  // Multiplayer WebSocket client setup
  useEffect(() => {
    const client = new MultiplayerClient(
      (msg: ServerMessage) => {
        if (msg.type === 'welcome' || msg.type === 'rooms_list') {
          setMpRooms(msg.rooms);
        } else if (msg.type === 'searching') {
          setMpSearching(msg.queued);
        } else if (msg.type === 'room_joined') {
          setMpError('');
          setMpSearching(false);
          setActiveRoom(msg.room);
          setRoomSlot(msg.slot);
          setReadyStates(msg.readyStates);
          setPlayersInRoom(msg.players);
        } else if (msg.type === 'room_update') {
          setActiveRoom(msg.room);
          setReadyStates(msg.readyStates);
          setPlayersInRoom(msg.players);
        } else if (msg.type === 'match_start') {
          setMpError('');
          setMpSearching(false);
          setOpponentDisconnected(false);
          setActiveMode('online');
          setLocalSlot(msg.slot);
          matchActiveOnlineRef.current = true;
          setPanel(null);
          setScreen('playing');
          const s = msg.state;
          engineRef.current?.setBallSkin((profile.equippedBallId as BallSkin) || 'classic');
          engineRef.current?.startOnlineMatch(
            msg.slot,
            {
              id: s.fighters[0].id,
              name: s.fighters[0].name,
              def: getFighterDef(s.fighters[0].playerId),
              primaryColor: s.fighters[0].primaryColor,
              bootColor: s.fighters[0].bootColor,
              weaponId: s.fighters[0].weaponId,
            },
            {
              id: s.fighters[1].id,
              name: s.fighters[1].name,
              def: getFighterDef(s.fighters[1].playerId),
              primaryColor: s.fighters[1].primaryColor,
              bootColor: s.fighters[1].bootColor,
              weaponId: s.fighters[1].weaponId,
            },
            msg.stadiumTheme,
            msg.lighting,
            s
          );
        } else if (msg.type === 'state') {
          engineRef.current?.applyServerSnapshot(msg.state);
        } else if (msg.type === 'match_end') {
          matchActiveOnlineRef.current = false;
          setOpponentDisconnected(false);
          engineRef.current?.applyServerSnapshot(msg.state);
        } else if (msg.type === 'opponent_disconnected') {
          setOpponentDisconnected(true);
        } else if (msg.type === 'opponent_reconnected') {
          setOpponentDisconnected(false);
        } else if (msg.type === 'room_closed') {
          setActiveRoom(null);
          setReadyStates([false, false]);
          setPlayersInRoom([null, null]);
          setMpError(msg.reason);
        } else if (msg.type === 'error') {
          setMpError(msg.message);
        }
      },
      (connected) => setMpConnected(connected)
    );
    mpRef.current = client;
    client.connect();
    return () => {
      client.disconnect();
      mpRef.current = null;
    };
  }, [getFighterDef, profile.equippedBallId]);

  // Unified Keyboard Input Loop (synced with engine + WebSocket)
  useEffect(() => {
    const pushCombinedInput = () => {
      const k = keysRef.current;
      const kbMoveX = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const combined: InputState = {
        moveX: Math.abs(inputRef.current.moveX) > 0.05 ? inputRef.current.moveX : kbMoveX,
        moveZ: 0,
        shoot: inputRef.current.shoot || k.has('Space') || k.has('KeyJ') || k.has('KeyZ'),
        pass: inputRef.current.pass || k.has('KeyK') || k.has('KeyX'),
        jump: inputRef.current.jump || k.has('KeyW') || k.has('ArrowUp') || k.has('KeyL') || k.has('KeyC'),
        tackle: inputRef.current.tackle || k.has('KeyE') || k.has('KeyU'),
        dash: inputRef.current.dash || k.has('ShiftLeft') || k.has('ShiftRight'),
        special: inputRef.current.special || k.has('KeyQ') || k.has('KeyI'),
        weapon: inputRef.current.weapon || k.has('KeyF') || k.has('KeyR'),
        lob: inputRef.current.lob || k.has('KeyH') || k.has('KeyO'),
      };
      engineRef.current?.setLocalInput(combined);
      if (matchActiveOnlineRef.current) {
        mpRef.current?.sendInput(combined);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && screen === 'playing') {
        e.preventDefault();
      }
      if (e.code === 'KeyV' && screen === 'playing') {
        cycleCamera();
        return;
      }
      if (e.code === 'Escape' && screen === 'playing') {
        engineRef.current?.setPaused(hudState?.phase !== 'paused');
        return;
      }
      keysRef.current.add(e.code);
      pushCombinedInput();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      pushCombinedInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const interval = window.setInterval(() => {
      if (matchActiveOnlineRef.current) pushCombinedInput();
    }, 45);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.clearInterval(interval);
    };
  });

  const handleTouchInput = useCallback((partial: Partial<InputState>) => {
    inputRef.current = { ...inputRef.current, ...partial };
    engineRef.current?.setLocalInput(inputRef.current);
    if (matchActiveOnlineRef.current) {
      mpRef.current?.sendInput(inputRef.current);
    }
  }, []);

  const cycleCamera = () => {
    const order: CameraMode[] = ['broadcast', 'dynamic', 'chase', 'tactical'];
    const next = order[(order.indexOf(settings.cameraMode) + 1) % order.length];
    setSettings((s) => ({ ...s, cameraMode: next }));
  };

  const launchLocalMatch = (mode: GameMode, difficultyOverride?: 'easy' | 'medium' | 'hard') => {
    const myDef = getFighterDef(profile.selectedPlayerId);
    const rivalDef = players.find((p) => p.id !== myDef.id) || DEFAULT_PLAYERS[1];
    const stad = stadiums.find((s) => s.id === profile.selectedStadiumId) || stadiums[0];

    if (difficultyOverride) {
      engineRef.current?.setAiDifficulty(difficultyOverride);
    }
    engineRef.current?.setBallSkin((profile.equippedBallId as BallSkin) || 'classic');
    setActiveMode(mode);
    setLocalSlot(0);
    matchActiveOnlineRef.current = false;
    setOpponentDisconnected(false);
    setPanel(null);
    setScreen('playing');
    engineRef.current?.startLocalMatch(
      mode,
      mode === 'training' ? 999 : settings.matchDurationSec,
      {
        id: profile.uid,
        name: profile.displayName,
        def: myDef,
        primaryColor: profile.equippedKitId,
        bootColor: profile.equippedBootsId,
        celebration: (profile.equippedCelebrationId as CelebrationStyle) || 'roar',
        weaponId: profile.equippedWeaponId || 'gloves',
      },
      {
        id: 'ai_rival',
        name: settings.language === 'ar' ? rivalDef.nameAr : rivalDef.nameEn,
        def: rivalDef,
        primaryColor: rivalDef.primaryColor,
        bootColor: '#0f172a',
        celebration: 'roar',
        weaponId: 'gloves',
      },
      stad.theme,
      settings.lighting
    );
  };

  const handleExitToMenu = () => {
    if (matchActiveOnlineRef.current) {
      mpRef.current?.leaveRoom();
      matchActiveOnlineRef.current = false;
    }
    setActiveRoom(null);
    setOpponentDisconnected(false);
    setHudState(null);
    setScreen('menu');
    engineRef.current?.startDemoMode();
  };

  const buildJoinPayload = () => ({
    displayName: profile.displayName,
    playerDef: getFighterDef(profile.selectedPlayerId),
    primaryColor: profile.equippedKitId !== 'default' ? profile.equippedKitId : undefined,
    bootColor: profile.equippedBootsId,
    weaponId: (profile.equippedWeaponId || 'gloves') as WeaponId,
    stadiumId: profile.selectedStadiumId,
    lighting: settings.lighting,
  });

  const handleStartClick = () => {
    engineRef.current?.unlockAudio();
    if (user || guestAccepted) {
      setScreen('menu');
    } else {
      setPanel('auth');
    }
  };

  const handleBuyItem = async (item: ShopItem) => {
    if (profile.coins < item.price) return;
    const newCoins = profile.coins - item.price;
    const nextOwned = [...ownedIds, item.id];
    setOwnedIds(nextOwned);
    setProfile((p) => ({ ...p, coins: newCoins }));
    if (user) {
      await purchaseShopItem(user.uid, item.id, item.category, newCoins).catch(() => {});
    }
  };

  const handleEquipItem = (item: ShopItem) => {
    const patch: Partial<PublicProfile> = {};
    if (item.category === 'weapon') patch.equippedWeaponId = item.value as WeaponId;
    if (item.category === 'character') patch.selectedPlayerId = item.value;
    if (item.category === 'kit') patch.equippedKitId = item.value;
    if (item.category === 'boots') patch.equippedBootsId = item.value;
    if (item.category === 'celebration') patch.equippedCelebrationId = item.value;
    if (item.category === 'ball') {
      patch.equippedBallId = item.value;
      engineRef.current?.setBallSkin(item.value as BallSkin);
    }
    if (item.category === 'stadium') {
      patch.selectedStadiumId = item.value;
      const stad = stadiums.find((s) => s.id === item.value);
      if (stad) engineRef.current?.setStadium(stad.theme, settings.lighting);
    }
    setProfile((p) => ({ ...p, ...patch }));
    if (user) {
      void saveProfileUpdates(user.uid, patch).catch(() => {});
    }
  };

  const handleMenuClick = (id: string) => {
    engineRef.current?.unlockAudio();
    switch (id) {
      case 'online':
        setMpError('');
        mpRef.current?.listRooms();
        setPanel('online');
        break;
      case 'friends':
        setMpError('');
        mpRef.current?.listRooms();
        setPanel('friends');
        break;
      case 'quick':
        launchLocalMatch('quick');
        break;
      case 'tournament':
        loadLeaderboard().then(setLeaderboard).catch(() => {});
        loadTournaments().then(setTournaments).catch(() => {});
        setPanel('tournament');
        break;
      case 'training':
        launchLocalMatch('training');
        break;
      case 'players':
        setPanel('players');
        break;
      case 'stadiums':
        setPanel('stadiums');
        break;
      case 'shop':
        setPanel('shop');
        break;
      case 'profile':
        setPanel('profile');
        break;
      case 'settings':
        setPanel('settings');
        break;
      case 'admin':
        loadReportsAdmin().then(setReports).catch(() => {});
        setPanel('admin');
        break;
      default:
        break;
    }
  };

  const menuCards = [
    { id: 'online', label: t.menu.online, sub: t.menu.onlineSub, icon: Swords, primary: true },
    { id: 'quick', label: t.menu.quick, sub: t.menu.quickSub, icon: Zap, primary: true },
    { id: 'friends', label: t.menu.friends, sub: t.menu.friendsSub, icon: Users },
    { id: 'tournament', label: t.menu.tournament, sub: t.menu.tournamentSub, icon: Trophy },
    { id: 'training', label: t.menu.training, sub: t.menu.trainingSub, icon: Target },
    { id: 'players', label: t.menu.players, sub: t.menu.playersSub, icon: UserCircle },
    { id: 'stadiums', label: t.menu.stadiums, sub: t.menu.stadiumsSub, icon: MapPin },
    { id: 'shop', label: t.menu.shop, sub: t.menu.shopSub, icon: ShoppingBag },
    { id: 'profile', label: t.menu.profile, sub: t.menu.profileSub, icon: Shield },
    { id: 'settings', label: t.menu.settings, sub: t.menu.settingsSub, icon: Sliders },
  ];

  const activeAnn = announcements[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#080c14] text-white">
      {/* Persistent Dedicated Full-Viewport 3D WebGL Stadium Canvas */}
      <div ref={canvasHostRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Readability Gradient Scrim on Splash & Menu Only */}
      {screen !== 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-[1] bg-gradient-to-b from-[#060912]/70 via-[#060912]/35 to-[#060912]/85" />
      )}

      {/* ---------------- START SCREEN ---------------- */}
      {screen === 'splash' && (
        <div className="relative z-10 flex h-full w-full flex-col justify-between p-5 sm:p-8">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4">
            <GoalFightLogo compact />
            <div className="flex items-center gap-2">
              <PWAInstallButton lang={settings.language} />
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className="flex h-11 w-11 items-center justify-center border border-white/20 bg-[#090d16]/80 text-white hover:bg-slate-800"
                aria-label="Audio"
              >
                {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5 text-amber-400" />}
              </button>
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, language: s.language === 'ar' ? 'en' : 'ar' }))}
                className="flex h-11 items-center gap-2 border border-white/20 bg-[#090d16]/80 px-4 text-xs font-bold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <Globe className="h-4 w-4 text-amber-400" />
                <span>{settings.language === 'ar' ? 'English' : 'العربية'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPanel('settings')}
                className="flex h-11 w-11 items-center justify-center border border-white/20 bg-[#090d16]/80 text-white hover:bg-slate-800"
                aria-label={t.settings}
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Center Hero Anchor */}
          <div className="flex flex-col items-center text-center">
            <GoalFightLogo />
            <p className="mt-3 max-w-lg text-sm sm:text-base font-medium text-slate-200">
              {t.tagline}
            </p>
            <button
              type="button"
              onClick={handleStartClick}
              className="mt-8 h-14 min-w-[240px] bg-amber-500 px-10 font-display text-2xl font-extrabold tracking-wider text-slate-950 shadow-2xl transition-transform hover:bg-amber-400 active:scale-[0.98]"
            >
              {t.start}
            </button>
          </div>

          {/* Quiet Footer */}
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{settings.language === 'ar' ? 'ساحة 2D سريعة ومتعددة اللاعبين' : '2D Real-Time Multiplayer Arena'}</span>
            <span>{profile.displayName !== 'Guest Fighter' ? profile.displayName : ''}</span>
          </div>
        </div>
      )}

      {/* ---------------- MAIN MENU (ALL 10 ITEMS) ---------------- */}
      {screen === 'menu' && (
        <div className="relative z-10 flex h-full w-full flex-col justify-between p-4 sm:p-6">
          {/* Header Bar */}
          <header className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
            <GoalFightLogo compact />
            <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm">
              <PWAInstallButton lang={settings.language} compact />
              <div className="hidden sm:flex items-center gap-1.5 border border-amber-400/30 bg-[#090d16]/85 px-3 py-2 font-bold text-amber-400 tabular-nums">
                <Coins className="h-4 w-4" />
                <span>{profile.coins.toLocaleString()} GF</span>
              </div>
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, language: s.language === 'ar' ? 'en' : 'ar' }))}
                className="flex h-10 items-center gap-1.5 border border-white/15 bg-[#090d16]/85 px-3 text-xs font-bold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <Globe className="h-4 w-4 text-amber-400" />
                <span>{settings.language === 'ar' ? 'EN' : 'عربي'}</span>
              </button>
              <button
                type="button"
                onClick={() => (user ? setPanel('profile') : setPanel('auth'))}
                className="flex h-10 items-center gap-2 border border-white/15 bg-[#090d16]/85 px-3 text-xs font-bold text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <span className="max-w-[110px] truncate">{user ? profile.displayName : t.signIn}</span>
              </button>
            </div>
          </header>

          {/* Optional Admin Announcement Banner */}
          {activeAnn && (
            <div className="mt-2 border border-amber-400/35 bg-[#090d16]/90 px-4 py-1.5 text-center text-xs font-semibold text-amber-300">
              {settings.language === 'ar' ? activeAnn.textAr : activeAnn.textEn}
            </div>
          )}

          {/* 10-Tile Main Menu Grid */}
          <main className="gf-scroll my-4 flex-1">
            <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {menuCards.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleMenuClick(card.id)}
                    className={`group flex min-h-[116px] flex-col items-start justify-between border p-4 text-start transition-colors ${
                      card.primary
                        ? 'border-amber-400/70 bg-amber-500/90 text-slate-950 hover:bg-amber-400'
                        : 'border-white/15 bg-[#090d16]/85 text-white hover:border-amber-400/60 hover:bg-[#111827]/95'
                    }`}
                  >
                    <Icon className={`h-6 w-6 ${card.primary ? 'text-slate-950' : 'text-amber-400'}`} />
                    <div>
                      <div className="font-display text-lg sm:text-xl font-extrabold leading-tight tracking-tight">
                        {card.label}
                      </div>
                      <div className={`mt-0.5 text-[11px] leading-snug ${card.primary ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
                        {card.sub}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Protected Admin Entry (visible ONLY to verified admins) */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => handleMenuClick('admin')}
                  className="col-span-2 sm:col-span-1 lg:col-span-5 flex items-center justify-center gap-3 border border-emerald-400/50 bg-[#090d16]/90 p-3.5 text-emerald-300 hover:bg-emerald-950/60"
                >
                  <Shield className="h-5 w-5" />
                  <span className="font-display text-lg font-extrabold">{t.menu.admin}</span>
                </button>
              )}
            </div>
          </main>

          {/* Compact Selected Loadout Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-slate-300">
            <div>
              {t.players.title}:{' '}
              <strong className="text-white">
                {settings.language === 'ar'
                  ? getFighterDef(profile.selectedPlayerId).nameAr
                  : getFighterDef(profile.selectedPlayerId).nameEn}
              </strong>{' '}
              · {t.stadiums.title}:{' '}
              <strong className="text-white">
                {settings.language === 'ar'
                  ? (stadiums.find((s) => s.id === profile.selectedStadiumId) || stadiums[0]).nameAr
                  : (stadiums.find((s) => s.id === profile.selectedStadiumId) || stadiums[0]).nameEn}
              </strong>{' '}
              · {settings.lighting === 'day' ? t.stadiums.day : t.stadiums.night}
            </div>
            <button
              type="button"
              onClick={() => setScreen('splash')}
              className="text-slate-400 hover:text-white"
            >
              {t.back}
            </button>
          </div>
        </div>
      )}

      {/* ---------------- ACTIVE 3D MATCH ---------------- */}
      {screen === 'playing' && hudState && (
        <>
          <MatchHud
            lang={settings.language}
            state={hudState}
            localSlot={localSlot}
            cameraMode={settings.cameraMode}
            banner={banner}
            opponentDisconnected={opponentDisconnected}
            onCycleCamera={cycleCamera}
            onTogglePause={() => engineRef.current?.setPaused(hudState.phase !== 'paused')}
            onRestart={() => launchLocalMatch(activeMode)}
            onExit={handleExitToMenu}
          />
          {(isTouchDevice || settings.controls.alwaysShowTouch) &&
            hudState.phase !== 'paused' &&
            hudState.phase !== 'finished' && (
              <MobileControls
                lang={settings.language}
                config={settings.controls}
                energy={hudState.fighters[localSlot].energy}
                weaponCooldown={hudState.fighters[localSlot].weaponCooldown}
                weaponMaxCooldown={hudState.fighters[localSlot].weaponMaxCooldown}
                onInputChange={handleTouchInput}
              />
            )}
        </>
      )}

      {/* ---------------- INTERACTIVE TOUCH LAYOUT EDITOR ---------------- */}
      {panel === 'layout_editor' && (
        <div className="fixed inset-0 z-50 bg-[#04070d]/85">
          <div className="fixed top-4 left-1/2 z-50 flex -translate-x-1/2 flex-wrap items-center gap-3 border border-amber-400/50 bg-[#0f172a] px-4 py-3 text-xs text-white shadow-2xl">
            <span className="font-bold text-amber-400">{editBtnKey.toUpperCase()}</span>
            <label className="flex items-center gap-2">
              <span>{t.settingsPanel.buttonSize}</span>
              <input
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={settings.controls[editBtnKey].scale}
                onChange={(e) => {
                  const scale = Number(e.target.value);
                  setSettings((s) => ({
                    ...s,
                    controls: {
                      ...s.controls,
                      [editBtnKey]: { ...s.controls[editBtnKey], scale },
                    },
                  }));
                }}
                className="w-28 accent-amber-500"
              />
            </label>
            <button
              type="button"
              onClick={() => setPanel('settings')}
              className="flex h-9 items-center gap-1 bg-amber-500 px-4 font-bold text-slate-950"
            >
              <Check className="h-4 w-4" />
              {t.save}
            </button>
          </div>
          <p className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 text-center text-xs text-slate-300">
            {t.settingsPanel.dragTip}
          </p>
          <MobileControls
            lang={settings.language}
            config={settings.controls}
            energy={100}
            onInputChange={() => {}}
            editMode
            selectedKey={editBtnKey}
            onSelectKey={setEditBtnKey}
            onUpdateButton={(key, delta) => {
              setSettings((s) => ({
                ...s,
                controls: {
                  ...s.controls,
                  [key]: {
                    x: delta.x ?? s.controls[key].x,
                    y: delta.y ?? s.controls[key].y,
                    scale: delta.scale ?? s.controls[key].scale,
                  },
                },
              }));
            }}
          />
        </div>
      )}

      {/* ---------------- MODAL PANELS ---------------- */}
      {panel === 'auth' && (
        <AuthModal
          lang={settings.language}
          onClose={() => setPanel(null)}
          onGuestPlay={() => {
            setGuestAccepted(true);
            setPanel(null);
            setScreen('menu');
          }}
          onAuthenticated={() => {
            setPanel(null);
            setScreen('menu');
          }}
        />
      )}

      {(panel === 'online' || panel === 'friends') && (
        <OnlineLobbyPanel
          lang={settings.language}
          mode={panel}
          connected={mpConnected}
          searching={mpSearching}
          rooms={mpRooms}
          activeRoom={activeRoom}
          localSlot={roomSlot}
          readyStates={readyStates}
          playersInRoom={playersInRoom}
          error={mpError}
          onFindMatch={() => mpRef.current?.startMatchmake(buildJoinPayload())}
          onCancelSearch={() => mpRef.current?.cancelMatchmake()}
          onCreateRoom={(isPriv) => mpRef.current?.createRoom({ ...buildJoinPayload(), isPrivate: isPriv })}
          onJoinRoom={(code) => mpRef.current?.joinRoom(code, buildJoinPayload())}
          onToggleReady={() => mpRef.current?.setReady(!readyStates[roomSlot])}
          onLeaveRoom={() => {
            mpRef.current?.leaveRoom();
            setActiveRoom(null);
          }}
          onRefreshRooms={() => mpRef.current?.listRooms()}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === 'players' && (
        <PlayersPanel
          lang={settings.language}
          players={players}
          selectedId={profile.selectedPlayerId}
          ownedIds={ownedIds}
          uploadedUrls={playerAssets}
          onSelect={(id) => {
            setProfile((p) => ({ ...p, selectedPlayerId: id }));
            if (user) void saveProfileUpdates(user.uid, { selectedPlayerId: id }).catch(() => {});
          }}
          onAssetUploaded={(slotId, url) => setPlayerAssets((prev) => ({ ...prev, [slotId]: url }))}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === 'stadiums' && (
        <StadiumsPanel
          lang={settings.language}
          stadiums={stadiums}
          selectedId={profile.selectedStadiumId}
          lighting={settings.lighting}
          ownedIds={ownedIds}
          uploadedUrls={stadiumAssets}
          onSelectStadium={(id) => {
            setProfile((p) => ({ ...p, selectedStadiumId: id }));
            const s = stadiums.find((st) => st.id === id);
            if (s) engineRef.current?.setStadium(s.theme, settings.lighting);
            if (user) void saveProfileUpdates(user.uid, { selectedStadiumId: id }).catch(() => {});
          }}
          onChangeLighting={(mode: LightingMode) => {
            setSettings((s) => ({ ...s, lighting: mode }));
          }}
          onAssetUploaded={(slotId, url) => setStadiumAssets((prev) => ({ ...prev, [slotId]: url }))}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === 'shop' && (
        <ShopPanel
          lang={settings.language}
          items={shopItems}
          coins={profile.coins}
          ownedIds={ownedIds}
          profile={profile}
          players={players}
          playerAssets={playerAssets}
          stadiums={stadiums}
          stadiumAssets={stadiumAssets}
          onBuy={handleBuyItem}
          onEquip={handleEquipItem}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === 'tournament' && (
        <TournamentPanel
          lang={settings.language}
          tournaments={tournaments}
          leaderboard={leaderboard}
          matches={matches}
          onStartTournamentMatch={(tier) =>
            launchLocalMatch('tournament', tier === 'global' ? 'hard' : tier === 'weekly' ? 'medium' : 'easy')
          }
          onClose={() => setPanel(null)}
        />
      )}

      {panel === 'profile' && (
        <ProfilePanel
          lang={settings.language}
          profile={profile}
          isSignedIn={Boolean(user)}
          onUpdateName={(newName) => {
            setProfile((p) => ({ ...p, displayName: newName }));
            if (user) void saveProfileUpdates(user.uid, { displayName: newName }).catch(() => {});
          }}
          onSubmitReport={async (target, reason) => {
            if (!user) return;
            await submitPlayerReport(user.uid, target, reason);
          }}
          onSignIn={() => setPanel('auth')}
          onSignOut={async () => {
            await logoutUser();
            setGuestAccepted(false);
            setPanel(null);
            setScreen('splash');
          }}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === 'settings' && (
        <SettingsPanel
          lang={settings.language}
          settings={settings}
          onChange={setSettings}
          onOpenLayoutEditor={() => setPanel('layout_editor')}
          onResetControls={() => setSettings((s) => ({ ...s, controls: DEFAULT_CONTROLS_CONFIG }))}
          onClose={() => setPanel(null)}
        />
      )}

      {panel === 'admin' && (
        <AdminPanel
          lang={settings.language}
          isAdmin={isAdmin}
          players={players}
          stadiums={stadiums}
          reports={reports}
          announcements={announcements}
          onSaveAnnouncement={async (ann) => {
            await saveAnnouncementAdmin(ann);
            setAnnouncements([ann]);
            engineRef.current?.setAdBannerText(settings.language === 'ar' ? ann.textAr : ann.textEn);
          }}
          onAddPlayer={async (newP) => {
            await saveCustomPlayerAdmin(newP);
            setPlayers((prev) => [...prev.filter((x) => x.id !== newP.id), newP]);
          }}
          onSaveTournament={async (tour) => {
            await saveTournamentAdmin(tour);
            setTournaments((prev) => [...prev, tour]);
          }}
          onResolveReport={async (id) => {
            await updateReportStatusAdmin(id, 'resolved');
            setReports((prev) => prev.map((r) => (r.reportId === id ? { ...r, status: 'resolved' } : r)));
          }}
          onAssetUploaded={(cat, slotId, url) => {
            if (cat === 'Players') setPlayerAssets((prev) => ({ ...prev, [slotId]: url }));
            if (cat === 'Stadiums') setStadiumAssets((prev) => ({ ...prev, [slotId]: url }));
          }}
          onClose={() => setPanel(null)}
        />
      )}
      <OfflineIndicator lang={settings.language} />
    </div>
  );
}

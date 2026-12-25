export type Language = 'ar' | 'en';

export type GameMode = 'online' | 'quick' | 'friends' | 'tournament' | 'training';

export type StadiumTheme = 'pro_arena' | 'closed_dome' | 'championship';

export type LightingMode = 'day' | 'night';

export type CameraMode = 'broadcast' | 'dynamic' | 'chase' | 'tactical';

export type CelebrationStyle = 'flip' | 'slide' | 'belt' | 'roar';

export type BallSkin = 'classic' | 'gold' | 'lava' | 'cobalt' | 'carbon';

export type WeaponId = 'gloves' | 'bat' | 'net' | 'hammer' | 'bolt' | 'shield';

export type ActionType = 'idle' | 'run' | 'jump' | 'kick' | 'tackle' | 'special' | 'knockdown' | 'celebrate' | 'weapon';

export interface PlayerDefinition {
  id: string;
  nameEn: string;
  nameAr: string;
  nicknameEn: string;
  nicknameAr: string;
  rating: number;
  speed: number; // 1-100
  strength: number; // 1-100
  shooting: number; // 1-100
  dribbling: number; // 1-100
  level: number;
  priceCoins: number;
  unlockedByDefault: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  skinTone: string;
  hairStyle: 'fade' | 'mohawk' | 'headband' | 'buzz' | 'braids' | 'spiky';
  jerseyNumber: number;
  imageUrl?: string;
}

export interface StadiumDefinition {
  id: string;
  theme: StadiumTheme;
  nameEn: string;
  nameAr: string;
  subtitleEn: string;
  subtitleAr: string;
  defaultLighting: LightingMode;
  enclosed: boolean;
  crowdCapacity: string;
  priceCoins: number;
  unlockedByDefault: boolean;
  imageUrl?: string;
}

export interface ShopItem {
  id: string;
  category: 'weapon' | 'character' | 'kit' | 'boots' | 'celebration' | 'ball' | 'stadium';
  nameEn: string;
  nameAr: string;
  descEn: string;
  descAr: string;
  price: number;
  value: string; // color hex, ballSkin id, celebration id, playerId, stadiumId, weaponId
  accent?: string;
  defaultOwned?: boolean;
}

export interface ControlLayoutButton {
  x: number; // offset from default right/bottom in % or px
  y: number;
  scale: number; // 0.7 to 1.4
}

export interface ControlsConfig {
  opacity: number; // 0.45 to 1.0
  alwaysShowTouch: boolean;
  joystick: ControlLayoutButton;
  shoot: ControlLayoutButton;
  pass: ControlLayoutButton;
  jump: ControlLayoutButton;
  tackle: ControlLayoutButton;
  special: ControlLayoutButton;
  dash: ControlLayoutButton;
  weapon: ControlLayoutButton;
  lob: ControlLayoutButton;
}

export interface GameSettings {
  language: Language;
  lighting: LightingMode;
  cameraMode: CameraMode;
  sfxVolume: number;
  crowdVolume: number;
  matchDurationSec: number;
  aiDifficulty: 'easy' | 'medium' | 'hard';
  controls: ControlsConfig;
}

export interface InputState {
  moveX: number; // -1 to 1
  moveZ: number; // -1 to 1
  shoot: boolean;
  pass: boolean;
  jump: boolean;
  tackle: boolean;
  dash: boolean;
  special: boolean;
  weapon: boolean;
  lob: boolean;
}

export interface FighterState {
  id: string;
  slot: 0 | 1; // 0 = home (left, attacks +X), 1 = away (right, attacks -X)
  name: string;
  playerId: string;
  primaryColor: string;
  secondaryColor: string;
  bootColor: string;
  celebration: CelebrationStyle;
  jerseyNumber: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: number; // radians, 0 = +X
  energy: number; // 0..100
  stamina: number; // 0..100
  action: ActionType;
  actionTimer: number;
  stunTimer: number;
  dashTimer: number;
  kickCooldown: number;
  tackleCooldown: number;
  weaponId: WeaponId;
  weaponCooldown: number;
  weaponMaxCooldown: number;
  shieldTimer: number;
  slowTimer: number;
  hasBall: boolean;
  stats: {
    speed: number;
    strength: number;
    shooting: number;
    dribbling: number;
  };
  takedowns: number;
  goals: number;
}

export interface ProjectileState {
  id: number;
  kind: 'net' | 'bolt';
  ownerSlot: 0 | 1;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
}

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinZ: number;
  ownerSlot: 0 | 1 | null;
  lastTouchSlot: 0 | 1 | null;
  superCharged: boolean;
  superTimer: number;
}

export interface MatchEvent {
  type: 'goal' | 'kick' | 'power_shot' | 'pass' | 'tackle_hit' | 'special' | 'post' | 'whistle' | 'jump' | 'dash' | 'bounce' | 'weapon_use' | 'weapon_hit';
  slot?: 0 | 1;
  weaponId?: WeaponId;
  x?: number;
  y?: number;
  z?: number;
  intensity?: number;
}

export interface MatchState {
  phase: 'countdown' | 'playing' | 'goal' | 'paused' | 'finished';
  mode: GameMode;
  enclosed: boolean;
  timeRemaining: number;
  durationSec: number;
  countdownTimer: number;
  goalTimer: number;
  lastScorerSlot: 0 | 1 | null;
  winnerSlot: 0 | 1 | 'draw' | null;
  score: [number, number];
  ball: BallState;
  fighters: [FighterState, FighterState];
  projectiles: ProjectileState[];
  events: MatchEvent[];
  trainingTargetHits: number;
  trainingTargetPos: { x: number; z: number };
  disconnectedSlot: 0 | 1 | null;
  reconnectDeadline: number;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  photoUrl: string;
  level: number;
  xp: number;
  points: number;
  coins: number;
  wins: number;
  losses: number;
  goalsScored: number;
  takedowns: number;
  selectedPlayerId: string;
  selectedStadiumId: string;
  equippedBallId: string;
  equippedKitId: string;
  equippedBootsId: string;
  equippedCelebrationId: string;
  equippedWeaponId?: WeaponId;
  updatedAt?: unknown;
}

export interface MatchRecord {
  matchId: string;
  ownerId: string;
  opponentName: string;
  mode: GameMode;
  stadiumId: string;
  playerScore: number;
  opponentScore: number;
  takedowns: number;
  result: 'win' | 'loss' | 'draw';
  coinsEarned: number;
  pointsDelta: number;
  createdAt?: unknown;
}

export interface RoomSummary {
  roomId: string;
  code: string;
  hostName: string;
  guestName?: string;
  stadiumId: string;
  lighting: LightingMode;
  isPrivate: boolean;
  status: 'waiting' | 'countdown' | 'playing' | 'finished';
  playersCount: number;
}

export interface TournamentItem {
  tournamentId: string;
  titleEn: string;
  titleAr: string;
  tier: 'daily' | 'weekly' | 'global';
  prizeCoins: number;
  entryFee: number;
  maxPlayers: number;
  status: 'open' | 'active' | 'completed';
}

export interface AnnouncementItem {
  announcementId: string;
  textEn: string;
  textAr: string;
  active: boolean;
}

export interface ReportItem {
  reportId: string;
  reporterId: string;
  targetName: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt?: unknown;
}

export const PITCH_CONFIG = {
  halfLength: 19,
  halfWidth: 12,
  goalWidth: 7.2, // half = 3.6
  goalHeight: 3.1,
  goalDepth: 2.2,
  ballRadius: 0.34,
  playerRadius: 0.58,
  gravity: 21,
} as const;

export const DEFAULT_CONTROLS_CONFIG: ControlsConfig = {
  opacity: 0.88,
  alwaysShowTouch: false,
  joystick: { x: 0, y: 0, scale: 1 },
  shoot: { x: 0, y: 0, scale: 1 },
  pass: { x: 0, y: 0, scale: 1 },
  jump: { x: 0, y: 0, scale: 1 },
  tackle: { x: 0, y: 0, scale: 1 },
  special: { x: 0, y: 0, scale: 1 },
  dash: { x: 0, y: 0, scale: 1 },
  weapon: { x: 0, y: 0, scale: 1 },
  lob: { x: 0, y: 0, scale: 1 },
};

export const DEFAULT_SETTINGS: GameSettings = {
  language: 'ar',
  lighting: 'night',
  cameraMode: 'broadcast',
  sfxVolume: 0.8,
  crowdVolume: 0.65,
  matchDurationSec: 60,
  aiDifficulty: 'easy',
  controls: DEFAULT_CONTROLS_CONFIG,
};

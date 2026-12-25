import { useState } from 'react';
import {
  Check,
  Lock,
  Moon,
  Sun,
  Upload,
  X,
  Coins,
  Trophy,
  SlidersHorizontal,
  ShieldAlert,
  Sparkles,
  Timer,
  Crosshair,
  Shield,
} from 'lucide-react';
import {
  BallSkin,
  CameraMode,
  GameSettings,
  Language,
  LightingMode,
  MatchRecord,
  PlayerDefinition,
  PublicProfile,
  ShopItem,
  StadiumDefinition,
  TournamentItem,
  WeaponId,
} from '../game/types';
import { WEAPON_COOLDOWNS } from '../game/physics';
import { getT } from '../i18n/translations';
import { AssetUploader } from './AssetUploader';

const WEAPON_IMAGES: Record<WeaponId, string> = {
  gloves: '/src/assets/images/weapon_gloves_1798199870362.jpg',
  bat: '/src/assets/images/weapon_bat_1798199870139.jpg',
  net: '/src/assets/images/weapon_net_1798199871288.jpg',
  shield: '/src/assets/images/weapon_shield_1798199871557.jpg',
  hammer: '/src/assets/images/weapon_hammer_1798199870961.jpg',
  bolt: '/src/assets/images/weapon_bolt_1798199872074.jpg',
};

const WEAPON_TRAITS: Record<
  WeaponId,
  { rangeAr: string; rangeEn: string; effectAr: string; effectEn: string; defensive?: boolean }
> = {
  gloves: { rangeAr: 'قريب', rangeEn: 'Melee', effectAr: 'إسقاط 10ث', effectEn: '10s KO' },
  bat: { rangeAr: 'متوسط', rangeEn: 'Sweep', effectAr: 'إسقاط 10ث', effectEn: '10s KO' },
  net: { rangeAr: 'بعيد', rangeEn: 'Ranged', effectAr: 'إسقاط 10ث', effectEn: '10s KO' },
  shield: { rangeAr: 'حماية', rangeEn: 'Defense', effectAr: 'درع + سرعة', effectEn: 'Shield + Speed', defensive: true },
  hammer: { rangeAr: 'موجة', rangeEn: 'Shockwave', effectAr: 'إسقاط 10ث', effectEn: '10s KO' },
  bolt: { rangeAr: 'بعيد', rangeEn: 'Ranged', effectAr: 'إسقاط 10ث', effectEn: '10s KO' },
};

/**
 * Clean stylized athlete preview SVG matching each fighter's kit, hair, skin tone & number.
 * Used whenever no user-uploaded portrait exists in Assets/Players/{id}.*
 */
function FighterKitPreview({ player }: { player: PlayerDefinition }) {
  const hair = '#18181b';
  return (
    <svg viewBox="0 0 220 140" className="h-full w-full" aria-label={player.nameEn}>
      <defs>
        <linearGradient id={`bg_${player.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={player.primaryColor} stopOpacity="0.45" />
          <stop offset="100%" stopColor="#070b14" />
        </linearGradient>
        <linearGradient id={`jersey_${player.id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={player.primaryColor} />
          <stop offset="100%" stopColor="#0b0f19" />
        </linearGradient>
      </defs>
      {/* Stadium backdrop */}
      <rect width="220" height="140" fill={`url(#bg_${player.id})`} />
      <circle cx="110" cy="70" r="56" fill={player.accentColor} opacity="0.14" />
      <line x1="0" y1="126" x2="220" y2="126" stroke={player.accentColor} strokeOpacity="0.35" strokeWidth="2" />

      {/* Jersey shoulders & torso */}
      <path
        d="M66 140 L72 90 Q86 78 110 78 Q134 78 148 90 L154 140 Z"
        fill={`url(#jersey_${player.id})`}
        stroke="#0f172a"
        strokeWidth="2.5"
      />
      {/* Sleeves */}
      <path d="M72 90 L48 116 L60 132 L78 110 Z" fill={player.primaryColor} stroke="#0f172a" strokeWidth="2" />
      <path d="M148 90 L172 116 L160 132 L142 110 Z" fill={player.primaryColor} stroke="#0f172a" strokeWidth="2" />
      {/* Accent shoulder stripes */}
      <rect x="76" y="84" width="68" height="6" rx="2" fill={player.accentColor} opacity="0.9" />
      {/* Neck */}
      <rect x="100" y="64" width="20" height="18" rx="4" fill={player.skinTone} />
      {/* Collar */}
      <path d="M95 79 L110 92 L125 79" fill="none" stroke={player.accentColor} strokeWidth="3.5" />
      {/* Jersey number */}
      <text
        x="110"
        y="122"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="28"
        fontWeight="900"
        fontFamily="Barlow Condensed, sans-serif"
      >
        {player.jerseyNumber}
      </text>

      {/* Head */}
      <circle cx="110" cy="46" r="24" fill={player.skinTone} stroke="#0f172a" strokeWidth="2.5" />
      {/* Ears */}
      <circle cx="86" cy="48" r="5" fill={player.skinTone} />
      <circle cx="134" cy="48" r="5" fill={player.skinTone} />

      {/* Hair by style */}
      {player.hairStyle === 'mohawk' && (
        <path d="M92 26 L104 10 L118 14 L128 28 Z" fill={hair} />
      )}
      {player.hairStyle === 'spiky' && (
        <path d="M86 40 Q92 16 110 18 Q128 16 134 40 L126 18 L112 24 L100 12 L92 24 Z" fill={hair} />
      )}
      {player.hairStyle === 'braids' && (
        <>
          <path d="M84 42 Q88 18 110 18 Q132 18 136 42 Z" fill={hair} />
          <rect x="82" y="38" width="7" height="22" rx="3" fill={hair} />
          <rect x="131" y="38" width="7" height="22" rx="3" fill={hair} />
        </>
      )}
      {(player.hairStyle === 'fade' || player.hairStyle === 'buzz' || player.hairStyle === 'headband') && (
        <path d="M86 42 Q90 19 110 19 Q130 19 134 42 Q122 32 110 32 Q98 32 86 42 Z" fill={hair} />
      )}
      {player.hairStyle === 'headband' && (
        <rect x="86" y="32" width="48" height="6" rx="2" fill={player.accentColor} />
      )}

      {/* Eyes & brows */}
      <circle cx="102" cy="46" r="3" fill="#0f172a" />
      <circle cx="118" cy="46" r="3" fill="#0f172a" />
      <circle cx="103" cy="45" r="1" fill="#ffffff" />
      <circle cx="119" cy="45" r="1" fill="#ffffff" />
      <line x1="95" y1="40" x2="106" y2="42" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="125" y1="40" x2="114" y2="42" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
      {/* Determined smile */}
      <path d="M103 57 Q110 61 117 57" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function BallPreviewSvg({ skin }: { skin: BallSkin }) {
  const palettes: Record<BallSkin, { base: string; shade: string; panel: string }> = {
    classic: { base: '#f8fafc', shade: '#94a3b8', panel: '#0f172a' },
    gold: { base: '#fde68a', shade: '#b45309', panel: '#78350f' },
    lava: { base: '#27272a', shade: '#09090b', panel: '#ea580c' },
    cobalt: { base: '#bae6fd', shade: '#0369a1', panel: '#0c4a6e' },
    carbon: { base: '#64748b', shade: '#0f172a', panel: '#f59e0b' },
  };
  const p = palettes[skin] || palettes.classic;
  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24">
      <defs>
        <radialGradient id={`ball_${skin}`} cx="36%" cy="32%" r="65%">
          <stop offset="0%" stopColor={p.base} />
          <stop offset="100%" stopColor={p.shade} />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="46" fill={`url(#ball_${skin})`} stroke={p.panel} strokeWidth="3" />
      <polygon points="60,36 78,49 71,71 49,71 42,49" fill={p.panel} />
      <ellipse cx="44" cy="36" rx="11" ry="6" fill="#ffffff" opacity="0.45" transform="rotate(-28 44 36)" />
    </svg>
  );
}

function KitPreviewSvg({ color, accent }: { color: string; accent: string }) {
  const fill = color === 'default' ? '#dc2626' : color;
  return (
    <svg viewBox="0 0 140 120" className="h-24 w-28">
      <path
        d="M36 22 L12 42 L26 60 L38 48 L38 106 L102 106 L102 48 L114 60 L128 42 L104 22 L84 18 Q70 30 56 18 Z"
        fill={fill}
        stroke="#0f172a"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <rect x="38" y="42" width="64" height="8" fill={accent} />
      <text x="70" y="84" textAnchor="middle" fill="#ffffff" fontSize="28" fontWeight="900" fontFamily="Barlow Condensed, sans-serif">
        10
      </text>
    </svg>
  );
}

function BootsPreviewSvg({ color, accent }: { color: string; accent: string }) {
  return (
    <svg viewBox="0 0 160 100" className="h-20 w-32">
      <path
        d="M22 68 L28 32 L54 24 L82 48 L138 56 Q146 60 142 74 L22 74 Z"
        fill={color}
        stroke="#e2e8f0"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M40 50 L98 62" stroke={accent} strokeWidth="6" strokeLinecap="round" />
      <rect x="28" y="74" width="10" height="8" fill="#cbd5e1" rx="2" />
      <rect x="64" y="74" width="10" height="8" fill="#cbd5e1" rx="2" />
      <rect x="108" y="74" width="10" height="8" fill="#cbd5e1" rx="2" />
    </svg>
  );
}

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}

export function PanelShell({ title, subtitle, onClose, children, wide = false }: ModalShellProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04070d]/85 p-3 sm:p-5">
      <div
        className={`flex max-h-[90vh] w-full ${wide ? 'max-w-5xl' : 'max-w-3xl'} flex-col border border-white/15 bg-[#0f172a] text-slate-100 shadow-2xl`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center border border-white/15 text-slate-300 hover:bg-white/10"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="gf-scroll flex-1 p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------- PLAYERS PANEL (Custom Upload Slots — NO Auto-Generated Portraits) ---------- */
export function PlayersPanel({
  lang,
  players,
  selectedId,
  ownedIds,
  uploadedUrls,
  onSelect,
  onAssetUploaded,
  onClose,
}: {
  lang: Language;
  players: PlayerDefinition[];
  selectedId: string;
  ownedIds: string[];
  uploadedUrls: Record<string, string>;
  onSelect: (id: string) => void;
  onAssetUploaded: (slotId: string, url: string) => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  return (
    <PanelShell title={t.players.title} subtitle={t.players.portraitHint} onClose={onClose} wide>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {players.map((p) => {
          const isUnlocked = p.unlockedByDefault || ownedIds.includes(`char_${p.id}`);
          const isSelected = selectedId === p.id;
          const imgUrl = uploadedUrls[p.id] || p.imageUrl;
          return (
            <div
              key={p.id}
              className={`flex flex-col border ${isSelected ? 'border-amber-400 bg-[#182235]' : 'border-white/10 bg-[#0b1120]'} p-4`}
            >
              {/* Custom Portrait Upload Slot */}
              <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border border-white/10 bg-[#080c14]">
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={lang === 'ar' ? p.nameAr : p.nameEn}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="relative h-full w-full">
                    <FighterKitPreview player={p} />
                    <span className="absolute bottom-1.5 start-1.5 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-slate-300">
                      <Upload className="h-2.5 w-2.5" />
                      Assets/Players/{p.id}.png
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-white truncate">
                  {lang === 'ar' ? p.nameAr : p.nameEn}
                </h3>
                <span className="font-display text-lg font-extrabold text-amber-400 tabular-nums">
                  {p.rating}
                </span>
              </div>
              <div className="text-xs text-slate-400">
                {lang === 'ar' ? p.nicknameAr : p.nicknameEn} · {t.players.level} {p.level}
              </div>

              {/* Clean Stats Bars */}
              <div className="mt-3 space-y-1.5 text-xs">
                {[
                  [t.players.speed, p.speed, 'bg-sky-400'],
                  [t.players.strength, p.strength, 'bg-amber-400'],
                  [t.players.shooting, p.shooting, 'bg-red-400'],
                  [t.players.dribbling, p.dribbling, 'bg-emerald-400'],
                ].map(([label, val, cls]) => (
                  <div key={String(label)} className="flex items-center gap-2">
                    <span className="w-24 text-slate-300 truncate">{label}</span>
                    <div className="h-1.5 flex-1 bg-slate-800">
                      <div className={`h-full ${cls}`} style={{ width: `${val}%` }} />
                    </div>
                    <span className="w-7 text-right tabular-nums text-slate-200">{val}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                <AssetUploader
                  category="Players"
                  slotId={p.id}
                  label={t.players.uploadPortrait}
                  onUploaded={(url) => onAssetUploaded(p.id, url)}
                />
                {isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelect(p.id)}
                    className={`flex h-9 items-center gap-1.5 px-4 text-xs font-bold whitespace-nowrap ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white text-slate-950 hover:bg-slate-200'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                    {isSelected ? t.players.selected : t.players.select}
                  </button>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-semibold text-amber-400">
                    <Lock className="h-3.5 w-3.5" />
                    {p.priceCoins} GF
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </PanelShell>
  );
}

/* ---------- STADIUMS PANEL (Custom Preview Upload Slots + Day/Night Switch) ---------- */
export function StadiumsPanel({
  lang,
  stadiums,
  selectedId,
  lighting,
  ownedIds,
  uploadedUrls,
  onSelectStadium,
  onChangeLighting,
  onAssetUploaded,
  onClose,
}: {
  lang: Language;
  stadiums: StadiumDefinition[];
  selectedId: string;
  lighting: LightingMode;
  ownedIds: string[];
  uploadedUrls: Record<string, string>;
  onSelectStadium: (id: string) => void;
  onChangeLighting: (mode: LightingMode) => void;
  onAssetUploaded: (slotId: string, url: string) => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  return (
    <PanelShell title={t.stadiums.title} subtitle={t.stadiums.bannerHint} onClose={onClose} wide>
      {/* Lighting Toggle */}
      <div className="mb-5 flex items-center justify-between border border-white/10 bg-[#080c14] p-3">
        <span className="text-sm font-semibold text-slate-200">{t.stadiums.lighting}</span>
        <div className="flex gap-1 border border-white/10 bg-[#0f172a] p-1">
          <button
            type="button"
            onClick={() => onChangeLighting('day')}
            className={`flex h-9 items-center gap-1.5 px-4 text-xs font-bold ${
              lighting === 'day' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <Sun className="h-4 w-4" />
            {t.stadiums.day}
          </button>
          <button
            type="button"
            onClick={() => onChangeLighting('night')}
            className={`flex h-9 items-center gap-1.5 px-4 text-xs font-bold ${
              lighting === 'night' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            <Moon className="h-4 w-4" />
            {t.stadiums.night}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {stadiums.map((s) => {
          const unlocked = s.unlockedByDefault || ownedIds.includes(`stadium_${s.id}`);
          const selected = selectedId === s.id;
          const imgUrl = uploadedUrls[s.id] || s.imageUrl;
          return (
            <div
              key={s.id}
              className={`flex flex-col border ${selected ? 'border-amber-400 bg-[#182235]' : 'border-white/10 bg-[#0b1120]'} p-4`}
            >
              <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden border border-white/10 bg-[#080c14]">
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={lang === 'ar' ? s.nameAr : s.nameEn}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1.5 text-center p-2">
                    <div className="font-display text-lg font-bold text-amber-400">2D ARENA</div>
                    <span className="text-[11px] text-slate-400">Assets/Stadiums/{s.id}.png</span>
                  </div>
                )}
              </div>

              <h3 className="mt-3 font-display text-xl font-bold text-white">
                {lang === 'ar' ? s.nameAr : s.nameEn}
              </h3>
              <p className="mt-1 text-xs text-slate-400 flex-1">
                {lang === 'ar' ? s.subtitleAr : s.subtitleEn}
              </p>
              <div className="mt-2 text-xs text-slate-300">
                {s.enclosed ? t.stadiums.enclosed : t.stadiums.openAir} · {t.stadiums.capacity} {s.crowdCapacity}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                <AssetUploader
                  category="Stadiums"
                  slotId={s.id}
                  label={t.stadiums.uploadBanner}
                  onUploaded={(url) => onAssetUploaded(s.id, url)}
                />
                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelectStadium(s.id)}
                    className={`h-9 px-4 text-xs font-bold whitespace-nowrap ${
                      selected ? 'bg-amber-500 text-slate-950' : 'bg-white text-slate-950 hover:bg-slate-200'
                    }`}
                  >
                    {selected ? t.stadiums.selected : t.stadiums.select}
                  </button>
                ) : (
                  <span className="flex items-center gap-1 text-xs font-semibold text-amber-400">
                    <Lock className="h-3.5 w-3.5" />
                    {s.priceCoins} GF
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </PanelShell>
  );
}

/* ---------- SHOP PANEL (With Realistic Weapon Images & Fighter Previews/Stats) ---------- */
export function ShopPanel({
  lang,
  items,
  coins,
  ownedIds,
  profile,
  players = [],
  playerAssets = {},
  stadiums = [],
  stadiumAssets = {},
  onBuy,
  onEquip,
  onClose,
}: {
  lang: Language;
  items: ShopItem[];
  coins: number;
  ownedIds: string[];
  profile: PublicProfile;
  players?: PlayerDefinition[];
  playerAssets?: Record<string, string>;
  stadiums?: StadiumDefinition[];
  stadiumAssets?: Record<string, string>;
  onBuy: (item: ShopItem) => void;
  onEquip: (item: ShopItem) => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  const [cat, setCat] = useState<'all' | ShopItem['category']>('all');
  const cats: { id: 'all' | ShopItem['category']; label: string }[] = [
    { id: 'all', label: t.shop.all },
    { id: 'weapon', label: t.shop.weapon },
    { id: 'character', label: t.shop.character },
    { id: 'kit', label: t.shop.kit },
    { id: 'boots', label: t.shop.boots },
    { id: 'celebration', label: t.shop.celebration },
    { id: 'ball', label: t.shop.ball },
    { id: 'stadium', label: t.shop.stadium },
  ];

  const isEquipped = (item: ShopItem) => {
    if (item.category === 'weapon') return (profile.equippedWeaponId || 'gloves') === item.value;
    if (item.category === 'character') return profile.selectedPlayerId === item.value;
    if (item.category === 'kit') return profile.equippedKitId === item.value;
    if (item.category === 'boots') return profile.equippedBootsId === item.value;
    if (item.category === 'celebration') return profile.equippedCelebrationId === item.value;
    if (item.category === 'ball') return profile.equippedBallId === item.value;
    if (item.category === 'stadium') return profile.selectedStadiumId === item.value;
    return false;
  };

  const filtered = cat === 'all' ? items : items.filter((i) => i.category === cat);

  return (
    <PanelShell
      title={t.shop.title}
      subtitle={`${t.shop.coins}: ${coins.toLocaleString()}`}
      onClose={onClose}
      wide
    >
      <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-wrap gap-1 border border-white/10 bg-[#080c14] p-1">
          {cats.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`h-9 px-3 text-xs font-bold whitespace-nowrap ${
                cat === c.id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm font-extrabold text-amber-400 tabular-nums">
          <Coins className="h-4 w-4" />
          <span>{coins.toLocaleString()}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((item) => {
          const owned = item.defaultOwned || ownedIds.includes(item.id);
          const equipped = isEquipped(item);
          const canAfford = coins >= item.price;

          const weaponId = item.category === 'weapon' ? (item.value as WeaponId) : null;
          const fighter =
            item.category === 'character' ? players.find((p) => p.id === item.value) : undefined;
          const stadium =
            item.category === 'stadium' ? stadiums.find((s) => s.id === item.value) : undefined;
          const fighterImg = fighter ? playerAssets[fighter.id] || fighter.imageUrl : undefined;
          const stadiumImg = stadium ? stadiumAssets[stadium.id] || stadium.imageUrl : undefined;

          return (
            <div
              key={item.id}
              className={`flex flex-col overflow-hidden border ${
                equipped
                  ? 'border-emerald-400/70 bg-[#101c2c]'
                  : 'border-white/12 bg-[#0b1120] hover:border-amber-400/50'
              } transition-colors`}
            >
              {/* Rich Visual Preview Header for Every Item Type */}
              <div
                className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden border-b border-white/10 bg-[#060912]"
                style={{ borderTop: `3px solid ${item.accent || '#f59e0b'}` }}
              >
                {item.category === 'weapon' && weaponId && (
                  <>
                    <img
                      src={WEAPON_IMAGES[weaponId]}
                      alt={lang === 'ar' ? item.nameAr : item.nameEn}
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060912]/90 via-transparent to-transparent" />
                    <div className="absolute bottom-2 start-2 end-2 flex items-center justify-between gap-1 text-[10px] font-bold">
                      <span className="flex items-center gap-1 rounded bg-black/75 px-2 py-0.5 text-amber-300 border border-amber-400/35">
                        {WEAPON_TRAITS[weaponId].defensive ? (
                          <Shield className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Crosshair className="h-3 w-3 text-red-400" />
                        )}
                        {lang === 'ar'
                          ? WEAPON_TRAITS[weaponId].effectAr
                          : WEAPON_TRAITS[weaponId].effectEn}
                      </span>
                      <span className="flex items-center gap-1 rounded bg-black/75 px-2 py-0.5 text-sky-300 border border-sky-400/35 tabular-nums">
                        <Timer className="h-3 w-3" />
                        {WEAPON_COOLDOWNS[weaponId]}s
                      </span>
                    </div>
                  </>
                )}

                {item.category === 'character' && fighter && (
                  <>
                    {fighterImg ? (
                      <img
                        src={fighterImg}
                        alt={lang === 'ar' ? fighter.nameAr : fighter.nameEn}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <FighterKitPreview player={fighter} />
                    )}
                    <div className="absolute top-2 end-2 rounded bg-black/80 px-2 py-0.5 font-display text-lg font-extrabold text-amber-400 border border-amber-400/40 tabular-nums">
                      {fighter.rating} OVR
                    </div>
                    <div className="absolute top-2 start-2 rounded bg-black/80 px-2 py-0.5 text-[10px] font-bold text-slate-200 border border-white/15">
                      {t.players.level} {fighter.level}
                    </div>
                  </>
                )}

                {item.category === 'stadium' && (
                  <>
                    {stadiumImg ? (
                      <img
                        src={stadiumImg}
                        alt={lang === 'ar' ? item.nameAr : item.nameEn}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-amber-900/50 via-slate-900 to-emerald-950/70 p-3 text-center">
                        <Trophy className="h-9 w-9 text-amber-400 mb-1" />
                        <span className="font-display text-lg font-extrabold text-white">
                          {stadium
                            ? `${stadium.enclosed ? t.stadiums.enclosed : t.stadiums.openAir}`
                            : 'CHAMPIONSHIP'}
                        </span>
                        {stadium && (
                          <span className="text-[11px] text-amber-300">{stadium.crowdCapacity}</span>
                        )}
                      </div>
                    )}
                  </>
                )}

                {item.category === 'ball' && <BallPreviewSvg skin={item.value as BallSkin} />}
                {item.category === 'kit' && (
                  <KitPreviewSvg color={item.value} accent={item.accent || '#fbbf24'} />
                )}
                {item.category === 'boots' && (
                  <BootsPreviewSvg color={item.value} accent={item.accent || '#f8fafc'} />
                )}
                {item.category === 'celebration' && (
                  <div className="flex flex-col items-center justify-center gap-1">
                    <Sparkles className="h-10 w-10" style={{ color: item.accent || '#f59e0b' }} />
                    <span className="text-[11px] font-bold text-slate-300">{t.shop.celebration}</span>
                  </div>
                )}

                {/* Category pill */}
                {!(item.category === 'character' && fighter) && (
                  <span className="absolute top-2 start-2 rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-slate-200 border border-white/10">
                    {t.shop[item.category]}
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-display text-xl font-bold text-white truncate">
                    {lang === 'ar' ? item.nameAr : item.nameEn}
                  </div>
                  {weaponId && (
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">
                      {lang === 'ar'
                        ? WEAPON_TRAITS[weaponId].rangeAr
                        : WEAPON_TRAITS[weaponId].rangeEn}
                    </span>
                  )}
                </div>

                {fighter && (
                  <div className="text-[11px] font-semibold text-amber-300 mb-1">
                    {lang === 'ar' ? fighter.nicknameAr : fighter.nicknameEn}
                  </div>
                )}

                <p className="text-xs text-slate-300">{lang === 'ar' ? item.descAr : item.descEn}</p>

                {/* Full Fighter Stats & Features Before Buying! */}
                {fighter && (
                  <div className="mt-3 space-y-1.5 border-t border-white/10 pt-2.5 text-[11px]">
                    {[
                      [t.players.speed, fighter.speed, 'bg-sky-400'],
                      [t.players.strength, fighter.strength, 'bg-amber-400'],
                      [t.players.shooting, fighter.shooting, 'bg-red-400'],
                      [t.players.dribbling, fighter.dribbling, 'bg-emerald-400'],
                    ].map(([label, val, cls]) => (
                      <div key={String(label)} className="flex items-center gap-2">
                        <span className="w-20 text-slate-300 truncate">{label}</span>
                        <div className="h-1.5 flex-1 bg-slate-800 rounded-sm overflow-hidden">
                          <div className={`h-full ${cls}`} style={{ width: `${val}%` }} />
                        </div>
                        <span className="w-6 text-end tabular-nums font-bold text-slate-100">
                          {val}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="font-display text-base font-bold text-amber-400 tabular-nums">
                    {owned ? '✓' : `${item.price} GF`}
                  </span>
                  {owned ? (
                    <button
                      type="button"
                      onClick={() => onEquip(item)}
                      className={`h-9 px-4 text-xs font-bold whitespace-nowrap ${
                        equipped
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white text-slate-950 hover:bg-slate-200'
                      }`}
                    >
                      {equipped ? t.shop.equipped : t.shop.equip}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuy(item)}
                      className="h-9 bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 whitespace-nowrap"
                    >
                      {canAfford ? t.shop.buy : t.shop.notEnough}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </PanelShell>
  );
}

/* ---------- TOURNAMENT & LEADERBOARD PANEL ---------- */
export function TournamentPanel({
  lang,
  tournaments,
  leaderboard,
  matches,
  onStartTournamentMatch,
  onClose,
}: {
  lang: Language;
  tournaments: TournamentItem[];
  leaderboard: PublicProfile[];
  matches: MatchRecord[];
  onStartTournamentMatch: (tier: 'daily' | 'weekly' | 'global') => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  const [tab, setTab] = useState<'events' | 'leaderboard' | 'history'>('events');

  const displayEvents: TournamentItem[] =
    tournaments.length > 0
      ? tournaments
      : [
          {
            tournamentId: 'daily_cup',
            titleEn: 'Daily Arena Knockout',
            titleAr: 'كأس الساحة اليومي',
            tier: 'daily',
            prizeCoins: 300,
            entryFee: 0,
            maxPlayers: 16,
            status: 'open',
          },
          {
            tournamentId: 'weekly_championship',
            titleEn: 'Weekly Strike Masters',
            titleAr: 'بطولة الأسبوع للقتال الكروي',
            tier: 'weekly',
            prizeCoins: 850,
            entryFee: 0,
            maxPlayers: 32,
            status: 'active',
          },
          {
            tournamentId: 'global_league',
            titleEn: 'GOAL FIGHT Global League',
            titleAr: 'الدوري العالمي GOAL FIGHT',
            tier: 'global',
            prizeCoins: 2500,
            entryFee: 0,
            maxPlayers: 64,
            status: 'open',
          },
        ];

  return (
    <PanelShell title={t.tournament.title} onClose={onClose} wide>
      <div className="mb-4 flex gap-1 border border-white/10 bg-[#080c14] p-1 w-fit">
        {[
          ['events', t.tournament.title],
          ['leaderboard', t.tournament.leaderboard],
          ['history', t.tournament.matchHistory],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as 'events' | 'leaderboard' | 'history')}
            className={`h-9 px-4 text-xs font-bold whitespace-nowrap ${
              tab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'events' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {displayEvents.map((ev) => (
            <div key={ev.tournamentId} className="flex flex-col border border-white/10 bg-[#0b1120] p-5">
              <div className="flex items-center justify-between text-xs text-amber-400">
                <span>{t.tournament[ev.tier]}</span>
                <Trophy className="h-4 w-4" />
              </div>
              <h3 className="mt-2 font-display text-2xl font-bold text-white">
                {lang === 'ar' ? ev.titleAr : ev.titleEn}
              </h3>
              <div className="mt-3 text-sm text-slate-300 tabular-nums">
                {t.tournament.prize}: <strong className="text-amber-400">{ev.prizeCoins} GF</strong>
              </div>
              <button
                type="button"
                onClick={() => onStartTournamentMatch(ev.tier)}
                className="mt-5 h-11 bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                {t.tournament.playMatch}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'leaderboard' && (
        <div className="overflow-x-auto border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-[#080c14] text-xs text-slate-400">
              <tr>
                <th className="px-4 py-3 text-start">{t.tournament.rank}</th>
                <th className="px-4 py-3 text-start">{t.tournament.player}</th>
                <th className="px-4 py-3 text-start">{t.tournament.wl}</th>
                <th className="px-4 py-3 text-start">{t.tournament.pts}</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">
                    {t.tournament.noMatches}
                  </td>
                </tr>
              ) : (
                leaderboard.map((row, idx) => (
                  <tr key={row.uid} className="border-t border-white/10 bg-[#0b1120]">
                    <td className="px-4 py-3 font-display text-lg font-bold text-amber-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">{row.displayName}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-300">
                      {row.wins} / {row.losses}
                    </td>
                    <td className="px-4 py-3 font-bold tabular-nums text-amber-300">{row.points}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-2">
          {matches.length === 0 ? (
            <div className="border border-white/10 bg-[#0b1120] p-8 text-center text-sm text-slate-400">
              {t.tournament.noMatches}
            </div>
          ) : (
            matches.map((m) => (
              <div
                key={m.matchId}
                className="flex items-center justify-between border border-white/10 bg-[#0b1120] px-4 py-3 text-sm"
              >
                <div>
                  <div className="font-bold text-white">vs {m.opponentName}</div>
                  <div className="text-xs text-slate-400">
                    {m.mode.toUpperCase()} · {t.hud.takedowns}: {m.takedowns}
                  </div>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="font-display text-2xl font-bold text-white">
                    {m.playerScore} - {m.opponentScore}
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      m.result === 'win' ? 'text-emerald-400' : m.result === 'loss' ? 'text-red-400' : 'text-slate-300'
                    }`}
                  >
                    +{m.coinsEarned} GF
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </PanelShell>
  );
}

/* ---------- PROFILE PANEL ---------- */
export function ProfilePanel({
  lang,
  profile,
  isSignedIn,
  onUpdateName,
  onSubmitReport,
  onSignIn,
  onSignOut,
  onClose,
}: {
  lang: Language;
  profile: PublicProfile;
  isSignedIn: boolean;
  onUpdateName: (name: string) => void;
  onSubmitReport: (target: string, reason: string) => Promise<void>;
  onSignIn: () => void;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [reportTarget, setReportTarget] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportSent, setReportSent] = useState(false);

  return (
    <PanelShell title={t.profile.title} onClose={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex items-center gap-4">
          {profile.photoUrl ? (
            <img
              src={profile.photoUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 border border-amber-400 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center border border-amber-400 bg-amber-500/20 font-display text-3xl font-extrabold text-amber-400">
              {profile.displayName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h3 className="font-display text-2xl font-bold text-white">{profile.displayName}</h3>
            <div className="text-xs text-slate-400 tabular-nums">
              {t.profile.level} {profile.level} · {profile.points} {t.profile.points} · {profile.coins} GF
            </div>
          </div>
        </div>
        {isSignedIn ? (
          <button
            type="button"
            onClick={onSignOut}
            className="h-10 border border-red-500/40 bg-red-950/50 px-4 text-xs font-bold text-red-200 hover:bg-red-900/60"
          >
            {t.signOut}
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="h-10 bg-amber-500 px-5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            {t.signIn}
          </button>
        )}
      </div>

      {/* Stat Totals */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [t.profile.wins, profile.wins, 'text-emerald-400'],
          [t.profile.losses, profile.losses, 'text-red-400'],
          [t.profile.goals, profile.goalsScored, 'text-amber-400'],
          [t.profile.takedowns, profile.takedowns, 'text-sky-400'],
        ].map(([label, val, cls]) => (
          <div key={String(label)} className="border border-white/10 bg-[#080c14] p-4 text-center">
            <div className="text-xs text-slate-400">{label}</div>
            <div className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${cls}`}>{val}</div>
          </div>
        ))}
      </div>

      {/* Edit Display Name */}
      <div className="mt-5 border border-white/10 bg-[#0b1120] p-4">
        <label className="block text-xs font-semibold text-slate-300">{t.displayName}</label>
        <div className="mt-2 flex gap-2">
          <input
            type="text"
            maxLength={48}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="h-10 flex-1 border border-white/15 bg-[#080c14] px-3 text-sm text-white outline-none focus:border-amber-400"
          />
          <button
            type="button"
            onClick={() => nameInput.trim() && onUpdateName(nameInput.trim())}
            className="h-10 bg-amber-500 px-5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            {t.profile.editName}
          </button>
        </div>
      </div>

      {/* Submit Moderation Report */}
      {isSignedIn && (
        <div className="mt-5 border border-white/10 bg-[#0b1120] p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            <span>{t.profile.reportTitle}</span>
          </div>
          <div className="mt-3 space-y-2">
            <input
              type="text"
              placeholder={t.profile.reportTarget}
              value={reportTarget}
              onChange={(e) => setReportTarget(e.target.value)}
              className="h-10 w-full border border-white/15 bg-[#080c14] px-3 text-sm text-white outline-none"
            />
            <textarea
              rows={2}
              placeholder={t.profile.reportReason}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full border border-white/15 bg-[#080c14] p-3 text-sm text-white outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                if (!reportTarget.trim() || reportReason.trim().length < 3) return;
                await onSubmitReport(reportTarget, reportReason);
                setReportTarget('');
                setReportReason('');
                setReportSent(true);
              }}
              className="h-10 border border-white/20 bg-slate-800 px-4 text-xs font-bold text-white hover:bg-slate-700"
            >
              {t.profile.sendReport}
            </button>
            {reportSent && <p className="text-xs text-emerald-400">{t.profile.reportSent}</p>}
          </div>
        </div>
      )}
    </PanelShell>
  );
}

/* ---------- SETTINGS PANEL (With Mobile Controls Layout Editor Trigger) ---------- */
export function SettingsPanel({
  lang,
  settings,
  onChange,
  onOpenLayoutEditor,
  onResetControls,
  onClose,
}: {
  lang: Language;
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onOpenLayoutEditor: () => void;
  onResetControls: () => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  return (
    <PanelShell title={t.settingsPanel.title} onClose={onClose}>
      <div className="space-y-5">
        {/* Language & Lighting */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="border border-white/10 bg-[#0b1120] p-4">
            <div className="text-xs font-semibold text-slate-300">{t.language}</div>
            <div className="mt-2 grid grid-cols-2 gap-1 bg-[#080c14] p-1">
              <button
                type="button"
                onClick={() => onChange({ ...settings, language: 'ar' })}
                className={`h-9 text-xs font-bold ${settings.language === 'ar' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...settings, language: 'en' })}
                className={`h-9 text-xs font-bold ${settings.language === 'en' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
              >
                English
              </button>
            </div>
          </div>

          <div className="border border-white/10 bg-[#0b1120] p-4">
            <div className="text-xs font-semibold text-slate-300">{t.stadiums.lighting}</div>
            <div className="mt-2 grid grid-cols-2 gap-1 bg-[#080c14] p-1">
              <button
                type="button"
                onClick={() => onChange({ ...settings, lighting: 'day' })}
                className={`h-9 text-xs font-bold ${settings.lighting === 'day' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
              >
                {t.stadiums.day}
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...settings, lighting: 'night' })}
                className={`h-9 text-xs font-bold ${settings.lighting === 'night' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'}`}
              >
                {t.stadiums.night}
              </button>
            </div>
          </div>
        </div>

        {/* Audio Sliders */}
        <div className="border border-white/10 bg-[#0b1120] p-4 space-y-3">
          <div className="text-xs font-bold text-slate-200">{t.settingsPanel.audio}</div>
          <label className="flex items-center justify-between gap-4 text-xs text-slate-300">
            <span>{t.settingsPanel.sfx}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
              className="w-48 accent-amber-500"
            />
          </label>
          <label className="flex items-center justify-between gap-4 text-xs text-slate-300">
            <span>{t.settingsPanel.crowd}</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.crowdVolume}
              onChange={(e) => onChange({ ...settings, crowdVolume: Number(e.target.value) })}
              className="w-48 accent-amber-500"
            />
          </label>
        </div>

        {/* Match Settings */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="border border-white/10 bg-[#0b1120] p-4">
            <div className="text-xs font-semibold text-slate-300">{t.settingsPanel.duration}</div>
            <select
              value={settings.matchDurationSec}
              onChange={(e) => onChange({ ...settings, matchDurationSec: Number(e.target.value) })}
              className="mt-2 h-10 w-full border border-white/15 bg-[#080c14] px-2 text-xs text-white"
            >
              <option value={60}>60s</option>
              <option value={90}>90s</option>
              <option value={180}>3 min</option>
            </select>
          </div>
          <div className="border border-white/10 bg-[#0b1120] p-4">
            <div className="text-xs font-semibold text-slate-300">{t.settingsPanel.difficulty}</div>
            <select
              value={settings.aiDifficulty}
              onChange={(e) => onChange({ ...settings, aiDifficulty: e.target.value as 'easy' | 'medium' | 'hard' })}
              className="mt-2 h-10 w-full border border-white/15 bg-[#080c14] px-2 text-xs text-white"
            >
              <option value="easy">{t.settingsPanel.easy}</option>
              <option value="medium">{t.settingsPanel.medium}</option>
              <option value="hard">{t.settingsPanel.hard}</option>
            </select>
          </div>
          <div className="border border-white/10 bg-[#0b1120] p-4">
            <div className="text-xs font-semibold text-slate-300">{t.settingsPanel.camera}</div>
            <select
              value={settings.cameraMode}
              onChange={(e) => onChange({ ...settings, cameraMode: e.target.value as CameraMode })}
              className="mt-2 h-10 w-full border border-white/15 bg-[#080c14] px-2 text-xs text-white"
            >
              <option value="broadcast">{t.hud.camBroadcast}</option>
              <option value="dynamic">{t.hud.camDynamic}</option>
              <option value="chase">{t.hud.camChase}</option>
              <option value="tactical">{t.hud.camTactical}</option>
            </select>
          </div>
        </div>

        {/* Mobile Touch Controls Customization */}
        <div className="border border-white/10 bg-[#0b1120] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
            <SlidersHorizontal className="h-4 w-4 text-amber-400" />
            <span>{t.settingsPanel.touchControls}</span>
          </div>
          <label className="flex items-center justify-between text-xs text-slate-300">
            <span>{t.settingsPanel.alwaysShow}</span>
            <input
              type="checkbox"
              checked={settings.controls.alwaysShowTouch}
              onChange={(e) =>
                onChange({
                  ...settings,
                  controls: { ...settings.controls, alwaysShowTouch: e.target.checked },
                })
              }
              className="h-5 w-5 accent-amber-500"
            />
          </label>
          <label className="flex items-center justify-between gap-4 text-xs text-slate-300">
            <span>{t.settingsPanel.opacity}</span>
            <input
              type="range"
              min={0.45}
              max={1}
              step={0.05}
              value={settings.controls.opacity}
              onChange={(e) =>
                onChange({
                  ...settings,
                  controls: { ...settings.controls, opacity: Number(e.target.value) },
                })
              }
              className="w-48 accent-amber-500"
            />
          </label>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={onOpenLayoutEditor}
              className="h-10 bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              {t.settingsPanel.customizeLayout}
            </button>
            <button
              type="button"
              onClick={onResetControls}
              className="h-10 border border-white/20 bg-slate-800 px-4 text-xs font-bold text-white hover:bg-slate-700"
            >
              {t.settingsPanel.resetLayout}
            </button>
          </div>
          <p className="text-[11px] text-slate-400 pt-1">{t.settingsPanel.keyboardHint}</p>
        </div>
      </div>
    </PanelShell>
  );
}

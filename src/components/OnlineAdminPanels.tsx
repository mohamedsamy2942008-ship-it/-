import { useEffect, useState } from 'react';
import { Copy, Check, Wifi, WifiOff, Users, ShieldCheck } from 'lucide-react';
import {
  AnnouncementItem,
  Language,
  PlayerDefinition,
  ReportItem,
  RoomSummary,
  StadiumDefinition,
  TournamentItem,
} from '../game/types';
import { getT } from '../i18n/translations';
import { AssetUploader } from './AssetUploader';
import { PanelShell } from './GamePanels';

/* ---------- ONLINE & FRIENDS MULTIPLAYER LOBBY ---------- */
export function OnlineLobbyPanel({
  lang,
  mode,
  connected,
  searching,
  rooms,
  activeRoom,
  localSlot,
  readyStates,
  playersInRoom,
  error,
  onFindMatch,
  onCancelSearch,
  onCreateRoom,
  onJoinRoom,
  onToggleReady,
  onLeaveRoom,
  onRefreshRooms,
  onClose,
}: {
  lang: Language;
  mode: 'online' | 'friends';
  connected: boolean;
  searching: boolean;
  rooms: RoomSummary[];
  activeRoom: RoomSummary | null;
  localSlot: 0 | 1;
  readyStates: [boolean, boolean];
  playersInRoom: [{ name: string } | null, { name: string } | null];
  error: string;
  onFindMatch: () => void;
  onCancelSearch: () => void;
  onCreateRoom: (isPrivate: boolean) => void;
  onJoinRoom: (code: string) => void;
  onToggleReady: () => void;
  onLeaveRoom: () => void;
  onRefreshRooms: () => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <PanelShell
      title={mode === 'friends' ? t.online.friendsTitle : t.online.title}
      onClose={() => {
        if (searching) onCancelSearch();
        onClose();
      }}
    >
      {/* Server Connection Status */}
      <div className="mb-4 flex items-center justify-between border border-white/10 bg-[#080c14] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          {connected ? (
            <Wifi className="h-4 w-4 text-emerald-400" />
          ) : (
            <WifiOff className="h-4 w-4 text-amber-400" />
          )}
          <span className={connected ? 'text-emerald-300' : 'text-amber-300'}>
            {connected ? t.online.connected : t.online.disconnected}
          </span>
        </div>
        <button
          type="button"
          onClick={onRefreshRooms}
          className="text-slate-300 underline-offset-2 hover:underline"
        >
          ↻
        </button>
      </div>

      {error && (
        <div className="mb-4 border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">{error}</div>
      )}

      {/* Inside Active Room */}
      {activeRoom ? (
        <div className="space-y-5 border border-amber-400/40 bg-[#0b1120] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">{t.online.roomCode}</div>
              <div className="font-display text-4xl font-extrabold tracking-widest text-amber-400 tabular-nums">
                {activeRoom.code}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(activeRoom.code)}
              className="flex h-10 items-center gap-2 border border-white/20 bg-slate-800 px-4 text-xs font-bold text-white hover:bg-slate-700"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? t.online.codeCopied : t.online.copyCode}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[0, 1].map((slot) => {
              const p = playersInRoom[slot as 0 | 1];
              const isReady = readyStates[slot as 0 | 1];
              return (
                <div
                  key={slot}
                  className={`border p-4 ${p ? 'border-white/20 bg-[#080c14]' : 'border-dashed border-white/15 bg-[#080c14]/50'}`}
                >
                  <div className="text-[11px] text-slate-400">
                    {slot === 0 ? 'HOME' : 'AWAY'} {slot === localSlot ? `(${t.hud.home})` : ''}
                  </div>
                  <div className="mt-1 font-display text-2xl font-bold text-white">
                    {p ? p.name : t.online.waitingOpponent}
                  </div>
                  {p && (
                    <div className={`mt-2 text-xs font-bold ${isReady ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {isReady ? '✓ READY' : 'NOT READY'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onToggleReady}
              className={`h-12 flex-1 text-sm font-bold ${
                readyStates[localSlot]
                  ? 'border border-white/20 bg-slate-800 text-white'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              {readyStates[localSlot] ? t.online.notReady : t.online.ready}
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="h-12 border border-red-500/40 bg-red-950/50 px-5 text-sm font-bold text-red-200"
            >
              {t.online.leaveRoom}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Quick Online Matchmaking */}
          {mode === 'online' && (
            <div className="border border-white/10 bg-[#0b1120] p-5 text-center">
              {searching ? (
                <div className="space-y-3">
                  <div className="font-display text-2xl font-bold text-amber-400">{t.online.searching}</div>
                  <button
                    type="button"
                    onClick={onCancelSearch}
                    className="h-11 border border-white/20 bg-slate-800 px-6 text-sm font-bold text-white"
                  >
                    {t.online.cancelSearch}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!connected}
                  onClick={onFindMatch}
                  className="h-12 w-full bg-amber-500 text-base font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {t.online.findMatch}
                </button>
              )}
            </div>
          )}

          {/* Create / Join Room */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="border border-white/10 bg-[#0b1120] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-amber-400" />
                <span>{t.online.createRoom}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onCreateRoom(false)}
                  className="h-11 flex-1 bg-white text-xs font-bold text-slate-950 hover:bg-slate-200 disabled:opacity-50"
                >
                  {t.online.createRoom}
                </button>
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onCreateRoom(true)}
                  className="h-11 flex-1 border border-white/20 bg-slate-800 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {t.online.privateRoom}
                </button>
              </div>
            </div>

            <div className="border border-white/10 bg-[#0b1120] p-4 space-y-3">
              <div className="text-sm font-bold text-white">{t.online.joinRoom}</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={8}
                  placeholder="ABC123"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="h-11 flex-1 border border-white/15 bg-[#080c14] px-3 font-display text-lg font-bold tracking-widest text-white uppercase outline-none"
                />
                <button
                  type="button"
                  disabled={!connected || joinCode.trim().length < 4}
                  onClick={() => onJoinRoom(joinCode)}
                  className="h-11 bg-amber-500 px-5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {t.online.join}
                </button>
              </div>
            </div>
          </div>

          {/* Open Public Rooms */}
          <div className="border border-white/10 bg-[#0b1120] p-4">
            <div className="mb-3 text-xs font-bold text-slate-300">{t.online.activeRooms}</div>
            {rooms.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">{t.online.noRooms}</div>
            ) : (
              <div className="space-y-2">
                {rooms.map((r) => (
                  <div
                    key={r.roomId}
                    className="flex items-center justify-between border border-white/10 bg-[#080c14] px-4 py-2.5 text-sm"
                  >
                    <div>
                      <div className="font-bold text-white">{r.hostName}</div>
                      <div className="text-[11px] text-slate-400">
                        {r.code} · {r.stadiumId} · {r.lighting}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJoinRoom(r.code)}
                      className="h-9 bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      {t.online.join}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </PanelShell>
  );
}

/* ---------- RBAC-PROTECTED ADMIN CONSOLE ---------- */
export function AdminPanel({
  lang,
  isAdmin,
  players,
  stadiums,
  reports,
  announcements,
  onSaveAnnouncement,
  onAddPlayer,
  onSaveTournament,
  onResolveReport,
  onAssetUploaded,
  onClose,
}: {
  lang: Language;
  isAdmin: boolean;
  players: PlayerDefinition[];
  stadiums: StadiumDefinition[];
  reports: ReportItem[];
  announcements: AnnouncementItem[];
  onSaveAnnouncement: (ann: AnnouncementItem) => Promise<void>;
  onAddPlayer: (p: PlayerDefinition) => Promise<void>;
  onSaveTournament: (tItem: TournamentItem) => Promise<void>;
  onResolveReport: (id: string) => Promise<void>;
  onAssetUploaded: (cat: 'Players' | 'Stadiums' | 'Animations', slotId: string, url: string) => void;
  onClose: () => void;
}) {
  const t = getT(lang);
  const [tab, setTab] = useState<'announcements' | 'players' | 'stadiums' | 'tournaments' | 'reports' | 'assets'>('announcements');
  const [annEn, setAnnEn] = useState(announcements[0]?.textEn || '');
  const [annAr, setAnnAr] = useState(announcements[0]?.textAr || '');
  const [newPlayerId, setNewPlayerId] = useState('');
  const [newPlayerEn, setNewPlayerEn] = useState('');
  const [newPlayerAr, setNewPlayerAr] = useState('');
  const [tourEn, setTourEn] = useState('');
  const [tourAr, setTourAr] = useState('');
  const [tourPrize, setTourPrize] = useState(500);
  const [assetsList, setAssetsList] = useState<Record<string, { filename: string; url: string; sizeBytes: number }[]>>({});
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (tab === 'assets' && isAdmin) {
      fetch('/api/assets/list')
        .then((r) => r.json())
        .then((d) => setAssetsList(d))
        .catch(() => {});
    }
  }, [tab, isAdmin]);

  if (!isAdmin) {
    return (
      <PanelShell title={t.admin.title} onClose={onClose}>
        <div className="p-6 text-center text-sm text-red-300">{t.admin.denied}</div>
      </PanelShell>
    );
  }

  return (
    <PanelShell title={t.admin.title} onClose={onClose} wide>
      <div className="mb-4 flex items-center gap-2 text-xs text-emerald-400">
        <ShieldCheck className="h-4 w-4" />
        <span>Admin access verified</span>
      </div>

      <div className="mb-5 flex flex-wrap gap-1 border border-white/10 bg-[#080c14] p-1">
        {[
          ['announcements', t.admin.announcements],
          ['players', t.admin.players],
          ['stadiums', t.admin.stadiums],
          ['tournaments', t.admin.tournaments],
          ['reports', t.admin.reports],
          ['assets', t.admin.assets],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id as typeof tab);
              setStatusMsg('');
            }}
            className={`h-9 px-3 text-xs font-bold whitespace-nowrap ${
              tab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="mb-4 border border-emerald-500/40 bg-emerald-950/60 p-2.5 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-3 border border-white/10 bg-[#0b1120] p-4">
          <div className="text-sm font-bold text-white">{t.admin.broadcastMsg}</div>
          <input
            type="text"
            placeholder="Arabic announcement"
            value={annAr}
            onChange={(e) => setAnnAr(e.target.value)}
            className="h-10 w-full border border-white/15 bg-[#080c14] px-3 text-sm text-white"
          />
          <input
            type="text"
            placeholder="English announcement"
            value={annEn}
            onChange={(e) => setAnnEn(e.target.value)}
            className="h-10 w-full border border-white/15 bg-[#080c14] px-3 text-sm text-white"
          />
          <button
            type="button"
            onClick={async () => {
              if (!annEn.trim() && !annAr.trim()) return;
              await onSaveAnnouncement({
                announcementId: 'main_banner',
                textEn: annEn || annAr,
                textAr: annAr || annEn,
                active: true,
              });
              setStatusMsg('Announcement updated live.');
            }}
            className="h-10 bg-amber-500 px-5 text-xs font-bold text-slate-950"
          >
            {t.admin.add}
          </button>
        </div>
      )}

      {tab === 'players' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2 border border-white/10 bg-[#0b1120] p-4 sm:grid-cols-4">
            <input
              type="text"
              placeholder="id (e.g. storm)"
              value={newPlayerId}
              onChange={(e) => setNewPlayerId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
              className="h-10 border border-white/15 bg-[#080c14] px-3 text-xs text-white"
            />
            <input
              type="text"
              placeholder="English Name"
              value={newPlayerEn}
              onChange={(e) => setNewPlayerEn(e.target.value)}
              className="h-10 border border-white/15 bg-[#080c14] px-3 text-xs text-white"
            />
            <input
              type="text"
              placeholder="الاسم بالعربية"
              value={newPlayerAr}
              onChange={(e) => setNewPlayerAr(e.target.value)}
              className="h-10 border border-white/15 bg-[#080c14] px-3 text-xs text-white"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newPlayerId || !newPlayerEn) return;
                await onAddPlayer({
                  id: newPlayerId.toLowerCase(),
                  nameEn: newPlayerEn,
                  nameAr: newPlayerAr || newPlayerEn,
                  nicknameEn: 'Custom Fighter',
                  nicknameAr: 'مقاتل مخصص',
                  rating: 88,
                  speed: 88,
                  strength: 88,
                  shooting: 88,
                  dribbling: 88,
                  level: 1,
                  priceCoins: 0,
                  unlockedByDefault: true,
                  primaryColor: '#2563eb',
                  secondaryColor: '#0f172a',
                  accentColor: '#f59e0b',
                  skinTone: '#c68b59',
                  hairStyle: 'fade',
                  jerseyNumber: 88,
                });
                setNewPlayerId('');
                setNewPlayerEn('');
                setNewPlayerAr('');
                setStatusMsg('Player saved to roster.');
              }}
              className="h-10 bg-amber-500 text-xs font-bold text-slate-950"
            >
              {t.admin.add}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {players.map((p) => (
              <div key={p.id} className="flex items-center justify-between border border-white/10 bg-[#0b1120] p-3 text-xs">
                <div>
                  <div className="font-bold text-white">{p.nameEn} / {p.nameAr}</div>
                  <div className="text-slate-400">id: {p.id} · OVR {p.rating}</div>
                </div>
                <AssetUploader
                  category="Players"
                  slotId={p.id}
                  label="PNG"
                  onUploaded={(url) => onAssetUploaded('Players', p.id, url)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'stadiums' && (
        <div className="space-y-2">
          {stadiums.map((s) => (
            <div key={s.id} className="flex items-center justify-between border border-white/10 bg-[#0b1120] p-3 text-xs">
              <div>
                <div className="font-bold text-white">{s.nameEn} / {s.nameAr}</div>
                <div className="text-slate-400">{s.crowdCapacity}</div>
              </div>
              <AssetUploader
                category="Stadiums"
                slotId={s.id}
                label={t.stadiums.uploadBanner}
                onUploaded={(url) => onAssetUploaded('Stadiums', s.id, url)}
              />
            </div>
          ))}
        </div>
      )}

      {tab === 'tournaments' && (
        <div className="grid grid-cols-1 gap-2 border border-white/10 bg-[#0b1120] p-4 sm:grid-cols-4">
          <input
            type="text"
            placeholder="Title EN"
            value={tourEn}
            onChange={(e) => setTourEn(e.target.value)}
            className="h-10 border border-white/15 bg-[#080c14] px-3 text-xs text-white"
          />
          <input
            type="text"
            placeholder="العنوان بالعربية"
            value={tourAr}
            onChange={(e) => setTourAr(e.target.value)}
            className="h-10 border border-white/15 bg-[#080c14] px-3 text-xs text-white"
          />
          <input
            type="number"
            value={tourPrize}
            onChange={(e) => setTourPrize(Number(e.target.value))}
            className="h-10 border border-white/15 bg-[#080c14] px-3 text-xs text-white"
          />
          <button
            type="button"
            onClick={async () => {
              if (!tourEn) return;
              await onSaveTournament({
                tournamentId: `t_${Date.now()}`,
                titleEn: tourEn,
                titleAr: tourAr || tourEn,
                tier: 'weekly',
                prizeCoins: tourPrize,
                entryFee: 0,
                maxPlayers: 32,
                status: 'open',
              });
              setTourEn('');
              setTourAr('');
              setStatusMsg('Tournament published.');
            }}
            className="h-10 bg-amber-500 text-xs font-bold text-slate-950"
          >
            {t.admin.add}
          </button>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-2">
          {reports.length === 0 ? (
            <div className="border border-white/10 bg-[#0b1120] p-6 text-center text-xs text-slate-400">
              No pending reports.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.reportId} className="flex items-center justify-between gap-3 border border-white/10 bg-[#0b1120] p-3 text-xs">
                <div>
                  <div className="font-bold text-white">{r.targetName} · {r.status}</div>
                  <div className="text-slate-300">{r.reason}</div>
                </div>
                {r.status !== 'resolved' && (
                  <button
                    type="button"
                    onClick={() => onResolveReport(r.reportId)}
                    className="h-8 bg-emerald-500 px-3 font-bold text-slate-950"
                  >
                    {t.admin.resolve}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'assets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <AssetUploader
              category="Animations"
              slotId="custom_clip"
              label="Upload Animation JSON"
              accept="application/json"
              onUploaded={(url) => onAssetUploaded('Animations', 'custom_clip', url)}
            />
          </div>
          {(['Players', 'Stadiums', 'Animations'] as const).map((cat) => (
            <div key={cat} className="border border-white/10 bg-[#0b1120] p-3 text-xs">
              <div className="font-bold text-amber-400">Assets/{cat}</div>
              {(assetsList[cat] || []).length === 0 ? (
                <div className="mt-1 text-slate-400">Empty — upload files above or in Players/Stadiums.</div>
              ) : (
                <div className="mt-2 space-y-1">
                  {(assetsList[cat] || []).map((f) => (
                    <div key={f.filename} className="flex justify-between text-slate-300">
                      <span>{f.filename}</span>
                      <span className="tabular-nums">{Math.round(f.sizeBytes / 1024)} KB</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </PanelShell>
  );
}

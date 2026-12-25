import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { createMatchState, emptyInput, FighterSetup, stepMatchPhysics } from './src/game/physics.ts';
import { InputState, LightingMode, MatchState, PlayerDefinition, RoomSummary, StadiumTheme, WeaponId } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const RESULT_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ASSETS_ROOT = fs.existsSync(path.resolve(__dirname, 'Assets'))
  ? path.resolve(__dirname, 'Assets')
  : path.resolve(__dirname, '..', 'Assets');

// Ensure Assets subdirectories exist
for (const sub of ['Players', 'Stadiums', 'Animations']) {
  fs.mkdirSync(path.join(ASSETS_ROOT, sub), { recursive: true });
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

// Serve user-uploaded assets safely from /Assets
app.use('/Assets', express.static(ASSETS_ROOT, {
  dotfiles: 'deny',
  maxAge: '1h',
}));

// ---- Safe Asset Upload & Listing API ----
const ALLOWED_CATEGORIES = new Set(['Players', 'Stadiums', 'Animations']);
const IMAGE_MIME_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/json': '.json',
};

const UploadSchema = z.object({
  category: z.enum(['Players', 'Stadiums', 'Animations']),
  slotId: z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'application/json']),
  base64Data: z.string().min(4).max(4_500_000),
});

function resolveConfinedAsset(category: string, filename: string): string | null {
  if (!ALLOWED_CATEGORIES.has(category)) return null;
  const catDir = path.resolve(ASSETS_ROOT, category);
  const target = path.resolve(catDir, path.basename(filename));
  if (!target.startsWith(catDir + path.sep)) return null;
  return target;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'goal-fight-server' });
});

app.get('/api/assets/list', (_req, res) => {
  try {
    const result: Record<string, { filename: string; url: string; sizeBytes: number }[]> = {
      Players: [],
      Stadiums: [],
      Animations: [],
    };
    for (const cat of ['Players', 'Stadiums', 'Animations']) {
      const dir = path.join(ASSETS_ROOT, cat);
      if (!fs.existsSync(dir)) continue;
      const entries = fs.readdirSync(dir);
      for (const name of entries) {
        if (name === 'README.md' || name === 'manifest.json' || name.startsWith('.')) continue;
        const full = resolveConfinedAsset(cat, name);
        if (!full) continue;
        const stat = fs.statSync(full);
        if (stat.isFile()) {
          result[cat].push({
            filename: name,
            url: `/Assets/${cat}/${encodeURIComponent(name)}`,
            sizeBytes: stat.size,
          });
        }
      }
    }
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Failed to list assets' });
  }
});

app.post('/api/assets/upload', (req, res) => {
  const parsed = UploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upload payload' });
    return;
  }
  const { category, slotId, mimeType, base64Data } = parsed.data;
  if (category !== 'Animations' && !mimeType.startsWith('image/')) {
    res.status(400).json({ error: 'Players and Stadiums accept PNG, JPG, or WebP images only.' });
    return;
  }
  const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0 || buf.length > 3 * 1024 * 1024) {
    res.status(400).json({ error: 'File size must be between 1 byte and 3 MB.' });
    return;
  }

  // Basic magic byte verification for images
  if (mimeType === 'image/png' && (buf[0] !== 0x89 || buf[1] !== 0x50)) {
    res.status(400).json({ error: 'Invalid PNG signature' });
    return;
  }
  if (mimeType === 'image/jpeg' && (buf[0] !== 0xff || buf[1] !== 0xd8)) {
    res.status(400).json({ error: 'Invalid JPEG signature' });
    return;
  }

  const ext = IMAGE_MIME_EXT[mimeType];
  // Remove previous image files for the same slot so uploads replace cleanly
  const catDir = path.resolve(ASSETS_ROOT, category);
  for (const existing of fs.readdirSync(catDir)) {
    if (existing.startsWith(slotId + '.') && existing !== 'manifest.json') {
      const p = resolveConfinedAsset(category, existing);
      if (p && fs.existsSync(p)) fs.unlinkSync(p);
    }
  }

  const filename = `${slotId}${ext}`;
  const target = resolveConfinedAsset(category, filename);
  if (!target) {
    res.status(400).json({ error: 'Invalid target path' });
    return;
  }
  fs.writeFileSync(target, buf);
  res.json({
    ok: true,
    category,
    slotId,
    filename,
    url: `/Assets/${category}/${encodeURIComponent(filename)}?v=${Date.now()}`,
  });
});

app.delete('/api/assets/:category/:filename', (req, res) => {
  const { category, filename } = req.params;
  if (filename === 'README.md' || filename === 'manifest.json') {
    res.status(403).json({ error: 'Protected metadata file' });
    return;
  }
  const target = resolveConfinedAsset(category, filename);
  if (!target || !fs.existsSync(target)) {
    res.status(404).json({ error: 'Asset not found' });
    return;
  }
  fs.unlinkSync(target);
  res.json({ ok: true });
});

// ---- Real-Time Authoritative Multiplayer Server (WebSocket) ----
interface SeatedPlayer {
  clientId: string;
  reconnectToken: string;
  ws: WebSocket | null;
  displayName: string;
  playerDef: PlayerDefinition;
  primaryColor?: string;
  bootColor?: string;
  weaponId?: WeaponId;
  ready: boolean;
  input: InputState;
  disconnectedAt: number | null;
}

interface GameRoom {
  roomId: string;
  code: string;
  isPrivate: boolean;
  stadiumId: string;
  stadiumTheme: StadiumTheme;
  lighting: LightingMode;
  status: 'waiting' | 'countdown' | 'playing' | 'finished';
  players: [SeatedPlayer | null, SeatedPlayer | null];
  matchState: MatchState | null;
  createdAt: number;
  lastTick: number;
  broadcastAccum: number;
}

const DEFAULT_FALLBACK_DEF: PlayerDefinition = {
  id: 'titan',
  nameEn: 'Titan Vance',
  nameAr: 'تايتان',
  nicknameEn: 'The Iron Striker',
  nicknameAr: 'المهاجم الحديدي',
  rating: 89,
  speed: 80,
  strength: 95,
  shooting: 92,
  dribbling: 78,
  level: 1,
  priceCoins: 0,
  unlockedByDefault: true,
  primaryColor: '#dc2626',
  secondaryColor: '#1f2937',
  accentColor: '#f59e0b',
  skinTone: '#d4a373',
  hairStyle: 'mohawk',
  jerseyNumber: 9,
};

const rooms = new Map<string, GameRoom>();
const clientRoom = new Map<string, string>();
const clientSockets = new Map<string, WebSocket>();
const matchmakeQueue: {
  clientId: string;
  reconnectToken: string;
  displayName: string;
  playerDef: PlayerDefinition;
  primaryColor?: string;
  bootColor?: string;
  weaponId?: WeaponId;
  stadiumId: string;
  lighting: LightingMode;
}[] = [];

const ALLOWED_WEAPONS = new Set<WeaponId>(['gloves', 'bat', 'net', 'hammer', 'bolt', 'shield']);

function sanitizeWeaponId(raw: unknown): WeaponId {
  return typeof raw === 'string' && ALLOWED_WEAPONS.has(raw as WeaponId) ? (raw as WeaponId) : 'gloves';
}

function resolveTheme(stadiumId: string): StadiumTheme {
  if (stadiumId === 'closed_dome') return 'closed_dome';
  if (stadiumId === 'championship') return 'championship';
  return 'pro_arena';
}

function genCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function sanitizePlayerDef(raw: unknown): PlayerDefinition {
  if (!raw || typeof raw !== 'object') return DEFAULT_FALLBACK_DEF;
  const r = raw as Partial<PlayerDefinition>;
  const clampStat = (v: unknown, def: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(55, Math.min(99, Math.round(v))) : def;
  return {
    ...DEFAULT_FALLBACK_DEF,
    id: typeof r.id === 'string' ? r.id.slice(0, 32) : 'titan',
    nameEn: typeof r.nameEn === 'string' ? r.nameEn.slice(0, 40) : 'Fighter',
    nameAr: typeof r.nameAr === 'string' ? r.nameAr.slice(0, 40) : 'مقاتل',
    speed: clampStat(r.speed, 85),
    strength: clampStat(r.strength, 85),
    shooting: clampStat(r.shooting, 85),
    dribbling: clampStat(r.dribbling, 85),
    primaryColor: typeof r.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.primaryColor) ? r.primaryColor : '#dc2626',
    secondaryColor: typeof r.secondaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.secondaryColor) ? r.secondaryColor : '#1f2937',
    skinTone: typeof r.skinTone === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.skinTone) ? r.skinTone : '#d4a373',
    jerseyNumber: typeof r.jerseyNumber === 'number' ? Math.max(1, Math.min(99, Math.round(r.jerseyNumber))) : 9,
  };
}

function sanitizeInput(raw: unknown): InputState {
  if (!raw || typeof raw !== 'object') return emptyInput();
  const r = raw as Partial<InputState>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  return {
    moveX: num(r.moveX),
    moveZ: num(r.moveZ),
    shoot: Boolean(r.shoot),
    pass: Boolean(r.pass),
    jump: Boolean(r.jump),
    tackle: Boolean(r.tackle),
    dash: Boolean(r.dash),
    special: Boolean(r.special),
    weapon: Boolean(r.weapon),
    lob: Boolean(r.lob),
  };
}

function roomSummary(r: GameRoom): RoomSummary {
  const count = (r.players[0] ? 1 : 0) + (r.players[1] ? 1 : 0);
  return {
    roomId: r.roomId,
    code: r.code,
    hostName: r.players[0]?.displayName || 'Host',
    guestName: r.players[1]?.displayName,
    stadiumId: r.stadiumId,
    lighting: r.lighting,
    isPrivate: r.isPrivate,
    status: r.status,
    playersCount: count,
  };
}

function publicOpenRooms(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const r of rooms.values()) {
    if (!r.isPrivate && r.status === 'waiting' && (!r.players[0] || !r.players[1])) {
      list.push(roomSummary(r));
    }
  }
  return list.slice(0, 20);
}

function sendJson(ws: WebSocket | null, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: GameRoom, payload: unknown) {
  for (const p of room.players) {
    if (p?.ws) sendJson(p.ws, payload);
  }
}

function broadcastRoomsList() {
  const list = publicOpenRooms();
  const payload = JSON.stringify({ type: 'rooms_list', rooms: list });
  for (const ws of clientSockets.values()) {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  }
}

function roomPlayersPayload(r: GameRoom) {
  const mapP = (p: SeatedPlayer | null) =>
    p
      ? {
          name: p.displayName,
          def: p.playerDef,
          primaryColor: p.primaryColor,
          bootColor: p.bootColor,
        }
      : null;
  return [mapP(r.players[0]), mapP(r.players[1])];
}

function signMatchReceipt(room: GameRoom): string {
  const body = `${room.roomId}:${room.matchState?.score[0] ?? 0}-${room.matchState?.score[1] ?? 0}:${Date.now()}`;
  const sig = crypto.createHmac('sha256', RESULT_SECRET).update(body).digest('hex').slice(0, 16);
  return `${body}.${sig}`;
}

function removeFromQueue(clientId: string) {
  const idx = matchmakeQueue.findIndex((q) => q.clientId === clientId);
  if (idx !== -1) matchmakeQueue.splice(idx, 1);
}

function startMatchInRoom(room: GameRoom) {
  if (!room.players[0] || !room.players[1]) return;
  const p0 = room.players[0];
  const p1 = room.players[1];
  const s0: FighterSetup = {
    id: p0.clientId,
    name: p0.displayName,
    def: p0.playerDef,
    primaryColor: p0.primaryColor,
    bootColor: p0.bootColor,
    weaponId: p0.weaponId || 'gloves',
  };
  const s1: FighterSetup = {
    id: p1.clientId,
    name: p1.displayName,
    def: p1.playerDef,
    primaryColor: p1.primaryColor,
    bootColor: p1.bootColor,
    weaponId: p1.weaponId || 'gloves',
  };
  room.matchState = createMatchState('online', room.stadiumTheme === 'closed_dome', 60, s0, s1);
  room.status = 'playing';
  room.lastTick = Date.now();
  room.broadcastAccum = 0;

  if (p0.ws) {
    sendJson(p0.ws, {
      type: 'match_start',
      slot: 0,
      state: room.matchState,
      stadiumTheme: room.stadiumTheme,
      lighting: room.lighting,
    });
  }
  if (p1.ws) {
    sendJson(p1.ws, {
      type: 'match_start',
      slot: 1,
      state: room.matchState,
      stadiumTheme: room.stadiumTheme,
      lighting: room.lighting,
    });
  }
  broadcastRoomsList();
}

function leaveCurrentRoom(clientId: string) {
  const rid = clientRoom.get(clientId);
  if (!rid) return;
  const room = rooms.get(rid);
  clientRoom.delete(clientId);
  if (!room) return;
  const slot = room.players[0]?.clientId === clientId ? 0 : room.players[1]?.clientId === clientId ? 1 : -1;
  if (slot !== -1) {
    room.players[slot] = null;
  }
  if (!room.players[0] && !room.players[1]) {
    rooms.delete(rid);
  } else {
    room.status = 'waiting';
    room.matchState = null;
    if (!room.players[0] && room.players[1]) {
      room.players[0] = room.players[1];
      room.players[1] = null;
      room.players[0].ready = false;
    }
    broadcastRoom(room, {
      type: 'room_closed',
      reason: 'Opponent left the room',
    });
  }
  broadcastRoomsList();
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const clientId = crypto.randomUUID();
  const reconnectToken = crypto.randomBytes(18).toString('hex');
  clientSockets.set(clientId, ws);

  sendJson(ws, {
    type: 'welcome',
    clientId,
    reconnectToken,
    rooms: publicOpenRooms(),
  });

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    const type = String(msg.type || '');

    if (type === 'list_rooms') {
      sendJson(ws, { type: 'rooms_list', rooms: publicOpenRooms() });
      return;
    }

    if (type === 'attempt_reconnect') {
      const token = String(msg.reconnectToken || '');
      if (!token) return;
      for (const room of rooms.values()) {
        for (let s = 0; s < 2; s++) {
          const p = room.players[s];
          if (p && p.reconnectToken === token && p.disconnectedAt !== null) {
            p.ws = ws;
            p.disconnectedAt = null;
            clientRoom.set(p.clientId, room.roomId);
            if (room.matchState && room.matchState.disconnectedSlot === s) {
              room.matchState.disconnectedSlot = null;
              room.matchState.reconnectDeadline = 0;
              if (room.matchState.phase === 'paused') {
                room.matchState.phase = 'playing';
              }
            }
            sendJson(ws, {
              type: 'room_joined',
              room: roomSummary(room),
              slot: s as 0 | 1,
              readyStates: [Boolean(room.players[0]?.ready), Boolean(room.players[1]?.ready)],
              reconnectToken: p.reconnectToken,
              players: roomPlayersPayload(room),
            });
            if (room.matchState) {
              sendJson(ws, {
                type: 'match_start',
                slot: s as 0 | 1,
                state: room.matchState,
                stadiumTheme: room.stadiumTheme,
                lighting: room.lighting,
              });
            }
            const opp = room.players[s === 0 ? 1 : 0];
            if (opp?.ws) sendJson(opp.ws, { type: 'opponent_reconnected' });
            return;
          }
        }
      }
      return;
    }

    if (type === 'matchmake') {
      removeFromQueue(clientId);
      leaveCurrentRoom(clientId);
      const entry = {
        clientId,
        reconnectToken,
        displayName: String(msg.displayName || 'Player').slice(0, 32),
        playerDef: sanitizePlayerDef(msg.playerDef),
        primaryColor: typeof msg.primaryColor === 'string' ? msg.primaryColor : undefined,
        bootColor: typeof msg.bootColor === 'string' ? msg.bootColor : undefined,
        weaponId: sanitizeWeaponId(msg.weaponId),
        stadiumId: String(msg.stadiumId || 'pro_arena'),
        lighting: (msg.lighting === 'day' ? 'day' : 'night') as LightingMode,
      };
      if (matchmakeQueue.length > 0) {
        const opp = matchmakeQueue.shift()!;
        const oppWs = clientSockets.get(opp.clientId) || null;
        if (oppWs && oppWs.readyState === WebSocket.OPEN) {
          const roomId = crypto.randomBytes(6).toString('hex');
          const room: GameRoom = {
            roomId,
            code: genCode(),
            isPrivate: true,
            stadiumId: opp.stadiumId,
            stadiumTheme: resolveTheme(opp.stadiumId),
            lighting: opp.lighting,
            status: 'waiting',
            players: [
              {
                clientId: opp.clientId,
                reconnectToken: opp.reconnectToken,
                ws: oppWs,
                displayName: opp.displayName,
                playerDef: opp.playerDef,
                primaryColor: opp.primaryColor,
                bootColor: opp.bootColor,
                weaponId: opp.weaponId || 'gloves',
                ready: true,
                input: emptyInput(),
                disconnectedAt: null,
              },
              {
                clientId: entry.clientId,
                reconnectToken: entry.reconnectToken,
                ws,
                displayName: entry.displayName,
                playerDef: entry.playerDef,
                primaryColor: entry.primaryColor,
                bootColor: entry.bootColor,
                weaponId: entry.weaponId,
                ready: true,
                input: emptyInput(),
                disconnectedAt: null,
              },
            ],
            matchState: null,
            createdAt: Date.now(),
            lastTick: Date.now(),
            broadcastAccum: 0,
          };
          rooms.set(roomId, room);
          clientRoom.set(opp.clientId, roomId);
          clientRoom.set(entry.clientId, roomId);
          startMatchInRoom(room);
          return;
        }
      }
      matchmakeQueue.push(entry);
      sendJson(ws, { type: 'searching', queued: true });
      return;
    }

    if (type === 'cancel_matchmake') {
      removeFromQueue(clientId);
      sendJson(ws, { type: 'searching', queued: false });
      return;
    }

    if (type === 'create_room') {
      removeFromQueue(clientId);
      leaveCurrentRoom(clientId);
      const roomId = crypto.randomBytes(6).toString('hex');
      const stadiumId = String(msg.stadiumId || 'pro_arena');
      const room: GameRoom = {
        roomId,
        code: genCode(),
        isPrivate: Boolean(msg.isPrivate),
        stadiumId,
        stadiumTheme: resolveTheme(stadiumId),
        lighting: msg.lighting === 'day' ? 'day' : 'night',
        status: 'waiting',
        players: [
          {
            clientId,
            reconnectToken,
            ws,
            displayName: String(msg.displayName || 'Host').slice(0, 32),
            playerDef: sanitizePlayerDef(msg.playerDef),
            primaryColor: typeof msg.primaryColor === 'string' ? msg.primaryColor : undefined,
            bootColor: typeof msg.bootColor === 'string' ? msg.bootColor : undefined,
            weaponId: sanitizeWeaponId(msg.weaponId),
            ready: false,
            input: emptyInput(),
            disconnectedAt: null,
          },
          null,
        ],
        matchState: null,
        createdAt: Date.now(),
        lastTick: Date.now(),
        broadcastAccum: 0,
      };
      rooms.set(roomId, room);
      clientRoom.set(clientId, roomId);
      sendJson(ws, {
        type: 'room_joined',
        room: roomSummary(room),
        slot: 0,
        readyStates: [false, false],
        reconnectToken,
        players: roomPlayersPayload(room),
      });
      broadcastRoomsList();
      return;
    }

    if (type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase();
      let target: GameRoom | undefined;
      for (const r of rooms.values()) {
        if (r.code === code || r.roomId.toUpperCase() === code) {
          target = r;
          break;
        }
      }
      if (!target) {
        sendJson(ws, { type: 'error', message: 'Room not found' });
        return;
      }
      if (target.players[0] && target.players[1]) {
        sendJson(ws, { type: 'error', message: 'Room is full' });
        return;
      }
      removeFromQueue(clientId);
      leaveCurrentRoom(clientId);
      const slot: 0 | 1 = target.players[0] ? 1 : 0;
      target.players[slot] = {
        clientId,
        reconnectToken,
        ws,
        displayName: String(msg.displayName || 'Guest').slice(0, 32),
        playerDef: sanitizePlayerDef(msg.playerDef),
        primaryColor: typeof msg.primaryColor === 'string' ? msg.primaryColor : undefined,
        bootColor: typeof msg.bootColor === 'string' ? msg.bootColor : undefined,
        weaponId: sanitizeWeaponId(msg.weaponId),
        ready: false,
        input: emptyInput(),
        disconnectedAt: null,
      };
      clientRoom.set(clientId, target.roomId);
      sendJson(ws, {
        type: 'room_joined',
        room: roomSummary(target),
        slot,
        readyStates: [Boolean(target.players[0]?.ready), Boolean(target.players[1]?.ready)],
        reconnectToken,
        players: roomPlayersPayload(target),
      });
      broadcastRoom(target, {
        type: 'room_update',
        room: roomSummary(target),
        readyStates: [Boolean(target.players[0]?.ready), Boolean(target.players[1]?.ready)],
        players: roomPlayersPayload(target),
      });
      broadcastRoomsList();
      return;
    }

    if (type === 'player_ready') {
      const rid = clientRoom.get(clientId);
      if (!rid) return;
      const room = rooms.get(rid);
      if (!room) return;
      const seat = room.players.find((p) => p?.clientId === clientId);
      if (!seat) return;
      seat.ready = Boolean(msg.ready);
      broadcastRoom(room, {
        type: 'room_update',
        room: roomSummary(room),
        readyStates: [Boolean(room.players[0]?.ready), Boolean(room.players[1]?.ready)],
        players: roomPlayersPayload(room),
      });
      if (room.players[0]?.ready && room.players[1]?.ready && room.status === 'waiting') {
        startMatchInRoom(room);
      }
      return;
    }

    if (type === 'input') {
      const rid = clientRoom.get(clientId);
      if (!rid) return;
      const room = rooms.get(rid);
      if (!room) return;
      const seat = room.players.find((p) => p?.clientId === clientId);
      if (!seat) return;
      seat.input = sanitizeInput(msg.input);
      return;
    }

    if (type === 'leave_room') {
      removeFromQueue(clientId);
      leaveCurrentRoom(clientId);
    }
  });

  ws.on('close', () => {
    clientSockets.delete(clientId);
    removeFromQueue(clientId);
    const rid = clientRoom.get(clientId);
    if (!rid) return;
    const room = rooms.get(rid);
    if (!room) return;
    const slot = room.players[0]?.clientId === clientId ? 0 : room.players[1]?.clientId === clientId ? 1 : -1;
    if (slot === -1) return;
    const seat = room.players[slot]!;
    seat.ws = null;
    if (room.status === 'playing' && room.matchState) {
      // Allow 25-second reconnection window
      seat.disconnectedAt = Date.now();
      const deadline = Date.now() + 25_000;
      room.matchState.disconnectedSlot = slot as 0 | 1;
      room.matchState.reconnectDeadline = deadline;
      room.matchState.phase = 'paused';
      const opp = room.players[slot === 0 ? 1 : 0];
      if (opp?.ws) {
        sendJson(opp.ws, { type: 'opponent_disconnected', deadline });
      }
    } else {
      leaveCurrentRoom(clientId);
    }
  });
});

// Authoritative 30Hz physics simulation tick, 20Hz state broadcast
setInterval(() => {
  const now = Date.now();
  for (const [rid, room] of rooms.entries()) {
    if (room.status !== 'playing' || !room.matchState) continue;

    // Expire disconnected player grace window
    for (let s = 0; s < 2; s++) {
      const p = room.players[s];
      if (p && p.disconnectedAt && now - p.disconnectedAt > 25_000) {
        room.matchState.winnerSlot = (s === 0 ? 1 : 0) as 0 | 1;
        room.matchState.phase = 'finished';
      }
    }

    const dt = Math.min(0.05, (now - room.lastTick) / 1000);
    room.lastTick = now;

    if (room.matchState.phase !== 'paused' && room.matchState.phase !== 'finished') {
      const i0 = room.players[0]?.input || emptyInput();
      const i1 = room.players[1]?.input || emptyInput();
      stepMatchPhysics(room.matchState, [i0, i1], dt);
    }

    room.broadcastAccum += dt;
    if (room.matchState.phase === 'finished') {
      const receipt = signMatchReceipt(room);
      broadcastRoom(room, { type: 'match_end', state: room.matchState, receipt });
      room.status = 'finished';
      rooms.delete(rid);
      broadcastRoomsList();
      continue;
    }

    if (room.broadcastAccum >= 0.05) {
      room.broadcastAccum = 0;
      broadcastRoom(room, { type: 'state', state: room.matchState });
    }
  }
}, 33);

async function bootstrap() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname);
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GOAL FIGHT server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});

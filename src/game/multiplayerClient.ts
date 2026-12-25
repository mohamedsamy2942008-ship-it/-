import { InputState, LightingMode, MatchState, PlayerDefinition, RoomSummary, StadiumTheme, WeaponId } from './types';

export type ServerMessage =
  | { type: 'welcome'; clientId: string; reconnectToken: string; rooms: RoomSummary[] }
  | { type: 'rooms_list'; rooms: RoomSummary[] }
  | { type: 'searching'; queued: boolean }
  | { type: 'room_joined'; room: RoomSummary; slot: 0 | 1; readyStates: [boolean, boolean]; reconnectToken: string; players: [{ name: string; def: PlayerDefinition; primaryColor?: string; bootColor?: string }, { name: string; def: PlayerDefinition; primaryColor?: string; bootColor?: string } | null] }
  | { type: 'room_update'; room: RoomSummary; readyStates: [boolean, boolean]; players: [{ name: string; def: PlayerDefinition; primaryColor?: string; bootColor?: string }, { name: string; def: PlayerDefinition; primaryColor?: string; bootColor?: string } | null] }
  | { type: 'match_start'; slot: 0 | 1; state: MatchState; stadiumTheme: StadiumTheme; lighting: LightingMode }
  | { type: 'state'; state: MatchState }
  | { type: 'match_end'; state: MatchState; receipt: string }
  | { type: 'opponent_disconnected'; deadline: number }
  | { type: 'opponent_reconnected' }
  | { type: 'room_closed'; reason: string }
  | { type: 'error'; message: string };

export interface JoinPayload {
  displayName: string;
  playerDef: PlayerDefinition;
  primaryColor?: string;
  bootColor?: string;
  weaponId?: WeaponId;
  stadiumId: string;
  lighting: LightingMode;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private onMsg: (msg: ServerMessage) => void;
  private onConnChange: (connected: boolean) => void;
  private reconnectTimer: number | null = null;
  private manualClose = false;
  private reconnectToken: string | null = null;

  constructor(
    onMessage: (msg: ServerMessage) => void,
    onConnectionChange: (connected: boolean) => void
  ) {
    this.onMsg = onMessage;
    this.onConnChange = onConnectionChange;
    this.reconnectToken = localStorage.getItem('gf_reconnect_token');
  }

  public connect() {
    this.manualClose = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.onConnChange(true);
      if (this.reconnectToken) {
        this.send({ type: 'attempt_reconnect', reconnectToken: this.reconnectToken });
      }
      this.send({ type: 'list_rooms' });
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerMessage;
        if (msg.type === 'welcome' || msg.type === 'room_joined') {
          this.reconnectToken = msg.reconnectToken;
          localStorage.setItem('gf_reconnect_token', msg.reconnectToken);
        }
        this.onMsg(msg);
      } catch {
        // Ignore malformed server payload
      }
    };

    ws.onclose = () => {
      this.onConnChange(false);
      this.ws = null;
      if (!this.manualClose) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2200);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  public send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public listRooms() {
    this.send({ type: 'list_rooms' });
  }

  public startMatchmake(data: JoinPayload) {
    this.send({ type: 'matchmake', ...data });
  }

  public cancelMatchmake() {
    this.send({ type: 'cancel_matchmake' });
  }

  public createRoom(data: JoinPayload & { isPrivate: boolean }) {
    this.send({ type: 'create_room', ...data });
  }

  public joinRoom(codeOrId: string, data: JoinPayload) {
    this.send({ type: 'join_room', code: codeOrId.trim().toUpperCase(), ...data });
  }

  public setReady(ready: boolean) {
    this.send({ type: 'player_ready', ready });
  }

  public sendInput(input: InputState) {
    this.send({ type: 'input', input });
  }

  public leaveRoom() {
    this.send({ type: 'leave_room' });
  }

  public disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

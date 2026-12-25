import { SoundEngine } from './audio';
import { computeAiInput, createMatchState, emptyInput, FighterSetup, stepMatchPhysics } from './physics';
import {
  BallSkin,
  CameraMode,
  GameMode,
  InputState,
  LightingMode,
  MatchEvent,
  MatchState,
  PITCH_CONFIG,
  StadiumTheme,
} from './types';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'square' | 'ring';
}

interface Spectator {
  x: number;
  row: number;
  color: string;
  headColor: string;
  phase: number;
}

export interface EngineCallbacks {
  onHudUpdate: (state: MatchState) => void;
  onMatchFinished: (state: MatchState) => void;
  onBannerEvent: (type: 'goal' | 'takedown' | 'special' | 'weapon', slot: 0 | 1) => void;
}

const CROSSBAR_HEIGHT = 4.6;

/**
 * Pure 2D Side-View Combat Soccer & Wrestling Canvas Engine.
 * Movement strictly Forward/Backward (X) + Jump (Y), featuring big full-body visible characters!
 */
export class GoalFight2DEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound = new SoundEngine();

  private matchState: MatchState;
  private homeSetup: FighterSetup;
  private awaySetup: FighterSetup;
  private currentTheme: StadiumTheme = 'pro_arena';
  private currentLighting: LightingMode = 'night';
  private currentBallSkin: BallSkin = 'classic';
  private currentCameraMode: CameraMode = 'broadcast';
  private aiDifficulty: 'easy' | 'medium' | 'hard' = 'easy';
  private adBannerText = 'GOAL FIGHT';

  private isDemoMode = true;
  private isOnlineMode = false;
  private localSlot: 0 | 1 = 0;
  private localInput: InputState = emptyInput();
  private callbacks: EngineCallbacks;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudAccumulator = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private crowdExcitement = 0;
  private goalNetRipple = { side: 0, timer: 0 };
  private finishReported = false;
  private particles: Particle[] = [];
  private crowd: Spectator[] = [];
  private ballTrail: { x: number; y: number }[] = [];
  private portraitImages = new Map<string, HTMLImageElement>();

  private camX = 0;
  private camZoom = 1;
  private resizeHandler: () => void;

  constructor(
    container: HTMLElement,
    home: FighterSetup,
    away: FighterSetup,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.homeSetup = home;
    this.awaySetup = away;
    this.callbacks = callbacks;

    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.ctx = this.canvas.getContext('2d')!;
    container.appendChild(this.canvas);

    this.buildCrowd();
    this.matchState = createMatchState('quick', false, 60, home, away);
    this.matchState.phase = 'playing';

    this.resizeHandler = () => this.resize();
    window.addEventListener('resize', this.resizeHandler);
    this.resize();

    this.lastTime = performance.now();
    this.startLoop();
  }

  private resize() {
    if (this.disposed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private buildCrowd() {
    const { halfLength } = PITCH_CONFIG;
    const jerseys = ['#ef4444', '#f59e0b', '#38bdf8', '#f8fafc', '#22c55e', '#ea580c', '#a855f7', '#ec4899'];
    const skins = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a66b3c'];
    const list: Spectator[] = [];
    for (let row = 0; row < 6; row++) {
      const step = 0.72;
      for (let x = -halfLength - 3.6; x <= halfLength + 3.6; x += step) {
        if (Math.random() < 0.06) continue;
        // Leave narrow concrete aisle stairways
        const mod = Math.abs(x % 7.5);
        if (mod < 0.55) continue;
        list.push({
          x: x + (Math.random() - 0.5) * 0.16,
          row,
          color: jerseys[Math.floor(Math.random() * jerseys.length)],
          headColor: skins[Math.floor(Math.random() * skins.length)],
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
    this.crowd = list;
  }

  public setCustomPortraits(urls: Record<string, string>) {
    Object.entries(urls).forEach(([id, url]) => {
      if (!url) return;
      const existing = this.portraitImages.get(id);
      if (existing && existing.dataset.src === url) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.dataset.src = url;
      img.src = url;
      this.portraitImages.set(id, img);
    });
  }

  public unlockAudio() {
    this.sound.unlock();
  }

  public setAudioVolumes(sfx: number, crowd: number) {
    this.sound.setVolumes(sfx, crowd);
  }

  public setCameraMode(mode: CameraMode) {
    this.currentCameraMode = mode;
  }

  public setAiDifficulty(diff: 'easy' | 'medium' | 'hard') {
    this.aiDifficulty = diff;
  }

  public setBallSkin(skin: BallSkin) {
    this.currentBallSkin = skin;
  }

  public setAdBannerText(text: string) {
    if (!text) return;
    this.adBannerText = text.slice(0, 32).toUpperCase();
  }

  public setStadium(theme: StadiumTheme, lighting: LightingMode) {
    this.currentTheme = theme;
    this.currentLighting = lighting;
  }

  public startDemoMode() {
    this.isDemoMode = true;
    this.isOnlineMode = false;
    this.finishReported = false;
    this.localSlot = 0;
    this.ballTrail = [];
    this.matchState = createMatchState('quick', this.currentTheme === 'closed_dome', 60, this.homeSetup, this.awaySetup);
    this.matchState.phase = 'playing';
  }

  public startLocalMatch(
    mode: GameMode,
    durationSec: number,
    home: FighterSetup,
    away: FighterSetup,
    theme: StadiumTheme,
    lighting: LightingMode
  ) {
    this.sound.unlock();
    this.isDemoMode = false;
    this.isOnlineMode = false;
    this.finishReported = false;
    this.localSlot = 0;
    this.homeSetup = home;
    this.awaySetup = away;
    this.currentTheme = theme;
    this.currentLighting = lighting;
    this.ballTrail = [];
    this.matchState = createMatchState(mode, theme === 'closed_dome', durationSec, home, away);
    this.callbacks.onHudUpdate(this.matchState);
  }

  public startOnlineMatch(
    localSlot: 0 | 1,
    home: FighterSetup,
    away: FighterSetup,
    theme: StadiumTheme,
    lighting: LightingMode,
    initialState: MatchState
  ) {
    this.sound.unlock();
    this.isDemoMode = false;
    this.isOnlineMode = true;
    this.finishReported = false;
    this.localSlot = localSlot;
    this.homeSetup = home;
    this.awaySetup = away;
    this.currentTheme = theme;
    this.currentLighting = lighting;
    this.ballTrail = [];
    this.matchState = initialState;
    this.callbacks.onHudUpdate(this.matchState);
  }

  public applyServerSnapshot(snapshot: MatchState) {
    if (!this.isOnlineMode) return;
    this.matchState = snapshot;
    if (snapshot.events && snapshot.events.length > 0) {
      this.handleEvents(snapshot.events);
    }
    this.callbacks.onHudUpdate(this.matchState);
    if (snapshot.phase === 'finished' && !this.finishReported) {
      this.finishReported = true;
      this.callbacks.onMatchFinished(snapshot);
    }
  }

  public setLocalInput(input: InputState) {
    this.localInput = input;
  }

  public setPaused(paused: boolean) {
    if (this.isOnlineMode || this.isDemoMode) return;
    if (paused && this.matchState.phase === 'playing') {
      this.matchState.phase = 'paused';
      this.callbacks.onHudUpdate(this.matchState);
    } else if (!paused && this.matchState.phase === 'paused') {
      this.matchState.phase = 'playing';
      this.callbacks.onHudUpdate(this.matchState);
    }
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this.elapsed += dt;

      this.update(dt);
      this.render();
      this.frameId = window.requestAnimationFrame(tick);
    };
    this.frameId = window.requestAnimationFrame(tick);
  }

  private update(dt: number) {
    if (!this.isOnlineMode) {
      const inp0 = this.isDemoMode
        ? computeAiInput(this.matchState, 0, 'medium')
        : this.localInput;
      const inp1 = computeAiInput(
        this.matchState,
        1,
        this.isDemoMode ? 'medium' : this.aiDifficulty
      );
      const events = stepMatchPhysics(this.matchState, [inp0, inp1], dt);
      if (events.length > 0 && !this.isDemoMode) {
        this.handleEvents(events);
      } else if (events.some((e) => e.type === 'goal')) {
        this.spawnFireworks(this.matchState.ball.x, this.matchState.ball.y);
        this.crowdExcitement = 1;
        this.goalNetRipple = { side: this.matchState.ball.x > 0 ? 1 : -1, timer: 1.0 };
      }
      if (this.isDemoMode && this.matchState.phase === 'finished') {
        this.matchState = createMatchState('quick', this.currentTheme === 'closed_dome', 60, this.homeSetup, this.awaySetup);
        this.matchState.phase = 'playing';
      }
      if (!this.isDemoMode && this.matchState.phase === 'finished' && !this.finishReported) {
        this.finishReported = true;
        this.callbacks.onMatchFinished(this.matchState);
      }
    }

    const b = this.matchState.ball;
    const ballSpeed = Math.hypot(b.vx, b.vy);
    if (b.superCharged || ballSpeed > 15) {
      this.ballTrail.push({ x: b.x, y: b.y });
      if (this.ballTrail.length > 11) this.ballTrail.shift();
    } else if (this.ballTrail.length > 0) {
      this.ballTrail.shift();
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'square') p.vy -= 12 * dt;
      p.vx *= Math.exp(-2.2 * dt);
    }

    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.4);
    if (this.goalNetRipple.timer > 0) this.goalNetRipple.timer = Math.max(0, this.goalNetRipple.timer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    const localF = this.matchState.fighters[this.localSlot];
    const { halfLength, goalDepth } = PITCH_CONFIG;
    let targetX = b.x * 0.45;
    let targetZoom = 0.96;

    if (!this.isDemoMode) {
      if (this.currentCameraMode === 'chase') {
        targetX = localF.x * 0.62 + b.x * 0.34;
        targetZoom = 1.14;
      } else if (this.currentCameraMode === 'dynamic') {
        targetX = b.x * 0.58 + localF.x * 0.22;
        targetZoom = 1.05;
      } else if (this.currentCameraMode === 'tactical') {
        targetX = 0;
        targetZoom = 0.72;
      } else {
        targetX = b.x * 0.48 + localF.x * 0.22;
        targetZoom = 1.0;
      }
    }

    // Clamp camera pan so both stadium end-walls never leave the screen awkwardly
    const cw = this.container.clientWidth || window.innerWidth;
    const ch = this.container.clientHeight || window.innerHeight;
    const effScale = Math.min(cw / 29.5, ch / 10.2) * targetZoom;
    const visibleHalfW = cw / (2 * Math.max(1, effScale));
    const maxPan = Math.max(0, halfLength + goalDepth + 2.8 - visibleHalfW);
    targetX = Math.max(-maxPan, Math.min(maxPan, targetX));

    const damp = 1 - Math.exp(-5.8 * dt);
    this.camX += (targetX - this.camX) * damp;
    this.camZoom += (targetZoom - this.camZoom) * damp;

    this.hudAccumulator += dt;
    if (!this.isDemoMode && this.hudAccumulator >= 0.066) {
      this.hudAccumulator = 0;
      this.callbacks.onHudUpdate(this.matchState);
    }
  }

  private handleEvents(events: MatchEvent[]) {
    for (const ev of events) {
      switch (ev.type) {
        case 'kick':
          this.sound.playKick(ev.intensity || 0.6);
          this.spawnBurst(ev.x || 0, ev.y || 0.5, '#f8fafc', 6, 5);
          break;
        case 'power_shot':
          this.sound.playPowerShot();
          this.triggerShake(0.18, 0.28);
          this.spawnRing(ev.x || 0, ev.y || 0.5, '#f59e0b');
          this.spawnBurst(ev.x || 0, ev.y || 0.5, '#fbbf24', 12, 8);
          break;
        case 'pass':
          this.sound.playKick(0.35);
          break;
        case 'tackle_hit':
          this.sound.playTackleHit(ev.intensity || 1);
          this.triggerShake(0.24, 0.42);
          this.spawnRing(ev.x || 0, ev.y || 1.0, '#facc15');
          this.spawnBurst(ev.x || 0, ev.y || 1.0, '#f97316', 14, 8);
          this.crowdExcitement = Math.max(this.crowdExcitement, 0.6);
          if (ev.slot !== undefined) this.callbacks.onBannerEvent('takedown', ev.slot);
          break;
        case 'special':
          this.sound.playSpecial();
          this.triggerShake(0.36, 0.58);
          this.spawnRing(ev.x || 0, ev.y || 1.2, '#f59e0b');
          this.spawnRing(ev.x || 0, ev.y || 1.2, '#ef4444');
          this.spawnBurst(ev.x || 0, ev.y || 1.2, '#fde047', 22, 11);
          this.crowdExcitement = Math.max(this.crowdExcitement, 0.85);
          if (ev.slot !== undefined) this.callbacks.onBannerEvent('special', ev.slot);
          break;
        case 'goal':
          this.sound.playGoalCheer();
          this.triggerShake(0.45, 0.55);
          this.spawnFireworks(ev.x || 0, Math.max(2, ev.y || 2));
          this.crowdExcitement = 1;
          this.goalNetRipple = { side: (ev.x || 0) > 0 ? 1 : -1, timer: 1.1 };
          if (ev.slot !== undefined) this.callbacks.onBannerEvent('goal', ev.slot);
          break;
        case 'post':
          this.sound.playPostClang();
          this.spawnBurst(ev.x || 0, ev.y || CROSSBAR_HEIGHT, '#e2e8f0', 9, 5.5);
          break;
        case 'whistle':
          this.sound.playWhistle();
          break;
        case 'jump':
          this.sound.playJump();
          this.spawnBurst(ev.x || 0, 0.15, '#4ade80', 5, 3.2);
          break;
        case 'dash':
          this.sound.playDash();
          this.spawnBurst(ev.x || 0, 0.25, '#86efac', 7, 4.5);
          this.spawnBurst(ev.x || 0, 0.18, '#654321', 4, 3.0);
          break;
        case 'weapon_use': {
          this.sound.playWeapon();
          const wColor =
            ev.weaponId === 'net'
              ? '#38bdf8'
              : ev.weaponId === 'shield'
                ? '#10b981'
                : ev.weaponId === 'bolt'
                  ? '#facc15'
                  : ev.weaponId === 'hammer'
                    ? '#ea580c'
                    : ev.weaponId === 'bat'
                      ? '#f59e0b'
                      : '#ef4444';
          this.spawnRing(ev.x || 0, ev.y || 1.2, wColor);
          if (ev.weaponId === 'hammer' || ev.weaponId === 'bat') {
            this.triggerShake(0.2, 0.32);
          }
          break;
        }
        case 'weapon_hit': {
          this.sound.playTackleHit(ev.intensity || 0.9);
          this.triggerShake(0.22, 0.42);
          const hColor =
            ev.weaponId === 'net' ? '#38bdf8' : ev.weaponId === 'shield' ? '#10b981' : '#facc15';
          this.spawnRing(ev.x || 0, ev.y || 1.2, hColor);
          this.spawnBurst(ev.x || 0, ev.y || 1.2, hColor, 12, 8);
          if (ev.slot !== undefined && ev.weaponId !== 'shield') {
            this.callbacks.onBannerEvent('weapon', ev.slot);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  private triggerShake(duration: number, intensity: number) {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private spawnRing(x: number, y: number, color: string) {
    this.particles.push({ x, y, vx: 0, vy: 0, size: 0.4, color, life: 0.4, maxLife: 0.4, kind: 'ring' });
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed: number) {
    if (this.particles.length > 180) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + 2.2,
        size: 0.16 + Math.random() * 0.16,
        color,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
        kind: 'square',
      });
    }
  }

  private spawnFireworks(x: number, y: number) {
    const colors = ['#f59e0b', '#ef4444', '#38bdf8', '#22c55e', '#fef08a'];
    colors.forEach((c) => this.spawnBurst(x, y, c, 9, 10));
  }

  private render() {
    const ctx = this.ctx;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const isNight = this.currentLighting === 'night';
    const { halfLength, goalDepth } = PITCH_CONFIG;

    // 1. Sky / Dome Backdrop with Atmospheric Horizon Haze
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (this.currentTheme === 'closed_dome') {
      sky.addColorStop(0, isNight ? '#030d19' : '#0b3554');
      sky.addColorStop(0.55, isNight ? '#0a2540' : '#185b84');
      sky.addColorStop(1, isNight ? '#061524' : '#0f3954');
    } else if (this.currentTheme === 'championship') {
      sky.addColorStop(0, isNight ? '#080c1c' : '#1b5399');
      sky.addColorStop(0.5, isNight ? '#1f1c38' : '#64aae3');
      sky.addColorStop(0.85, isNight ? '#33253a' : '#bfe0f9');
      sky.addColorStop(1, '#121622');
    } else {
      sky.addColorStop(0, isNight ? '#050b1a' : '#165fb5');
      sky.addColorStop(0.52, isNight ? '#102342' : '#62b3f0');
      sky.addColorStop(0.85, isNight ? '#1b3554' : '#cce9fc');
      sky.addColorStop(1, isNight ? '#0d1e2e' : '#e4f4fe');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Sun / Moon & Distant Skyline / Dome Arches
    if (this.currentTheme === 'closed_dome') {
      ctx.strokeStyle = 'rgba(56,189,248,0.22)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const ax = (w / 7) * i;
        ctx.beginPath();
        ctx.moveTo(ax, 0);
        ctx.quadraticCurveTo(w / 2, h * 0.28, w - ax, 0);
        ctx.stroke();
      }
      // Hanging jumbotron rim light
      ctx.fillStyle = isNight ? 'rgba(56,189,248,0.12)' : 'rgba(224,242,254,0.18)';
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.11, w * 0.36, h * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (isNight) {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let i = 0; i < 42; i++) {
        const sx = (i * 197.3) % w;
        const sy = (i * 83.7) % (h * 0.36);
        const r = i % 3 === 0 ? 1.8 : 1.0;
        ctx.fillRect(sx, sy, r, r);
      }
      // Soft moonlight halo
      const moonGrad = ctx.createRadialGradient(w * 0.82, h * 0.14, 12, w * 0.82, h * 0.14, 72);
      moonGrad.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      moonGrad.addColorStop(0.32, 'rgba(254, 249, 195, 0.25)');
      moonGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.14, 72, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Warm daytime sun flare + soft clouds
      const sunGrad = ctx.createRadialGradient(w * 0.84, h * 0.14, 14, w * 0.84, h * 0.14, 130);
      sunGrad.addColorStop(0, '#fef9c3');
      sunGrad.addColorStop(0.24, 'rgba(253, 230, 138, 0.6)');
      sunGrad.addColorStop(1, 'rgba(253, 230, 138, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(w * 0.84, h * 0.14, 130, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      for (let i = 0; i < 5; i++) {
        const cx = ((i * 270 + this.elapsed * (9 + (i % 2) * 4)) % (w + 220)) - 110;
        const cy = h * (0.11 + (i % 3) * 0.06);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 56, 18, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - 28, cy + 5, 32, 13, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 30, cy + 5, 32, 13, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Tighter broadcast camera world scale -> dramatically LARGER stadium & towering athletes!
    const worldW = 29.5;
    const worldH = 10.2;
    const baseScale = Math.min(w / worldW, h / worldH);
    const scale = baseScale * this.camZoom;

    // Ground baseline sits at ~81% height so towering players & tall stadium canopy shine
    const groundY = Math.min(h * 0.83, h - Math.max(54, h * 0.13));

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * scale * 0.9;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * scale * 0.9;
    }

    ctx.save();
    ctx.translate(w / 2 - this.camX * scale + shakeX, groundY + shakeY);

    const wx = (x: number) => x * scale;
    const wy = (y: number) => -y * scale;

    // 2. Floodlight Towers & Volumetric Cones
    this.drawFloodlights(ctx, scale, isNight);

    // 3. Multi-Tier Realistic Grandstands, Roof Trusses, VIP Boxes & Animated Crowd
    this.drawGrandstands(ctx, scale, isNight);

    // 4. Glowing LED Perimeter Ribbon Boards
    this.drawAdBoards(ctx, scale, isNight);

    // 5. Realistic Perspective Grass Field Strip & Corner Flags
    this.drawGround(ctx, scale, h - groundY + 140, isNight);

    // 6. Goals Back Netting (behind players!)
    this.drawGoalsBack(ctx, scale);

    // 7. Training Bullseye Target
    if (this.matchState.mode === 'training') {
      const t = this.matchState.trainingTargetPos;
      const pulse = 1 + Math.sin(this.elapsed * 6) * 0.12;
      ctx.save();
      ctx.translate(wx(t.x), wy(t.z));
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = Math.max(3, 0.2 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, 1.0 * scale * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 0.55 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Ball motion trail
    if (this.ballTrail.length > 1) {
      for (let i = 0; i < this.ballTrail.length; i++) {
        const pt = this.ballTrail[i];
        const ratio = (i + 1) / this.ballTrail.length;
        ctx.fillStyle = this.matchState.ball.superCharged
          ? `rgba(245, 158, 11, ${ratio * 0.55})`
          : `rgba(255, 255, 255, ${ratio * 0.32})`;
        ctx.beginPath();
        ctx.arc(wx(pt.x), wy(pt.y), PITCH_CONFIG.ballRadius * scale * (0.55 + ratio * 0.8), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 9. LARGE REALISTIC FULL-BODY SIDE-VIEW FIGHTERS
    this.drawSideFighter(ctx, 0, scale);
    this.drawSideFighter(ctx, 1, scale);

    // 10. Weapon Projectiles
    this.drawProjectiles(ctx, scale);

    // 11. 3D-Shaded Soccer Ball
    this.drawBall(ctx, scale);

    // 12. Realistic Steel Goal Frames & Crossbar Shadow
    this.drawGoalsFront(ctx, scale);

    // 13. Particles & Impact Rings
    this.drawParticles(ctx, scale);

    // Subtle floating stadium dust motes in night lights
    if (isNight) {
      ctx.fillStyle = 'rgba(254,249,195,0.22)';
      for (let i = 0; i < 20; i++) {
        const mx = (((i * 2.7 + this.elapsed * 0.4) % (halfLength * 2)) - halfLength) * scale;
        const my = -(0.6 + ((i * 1.9 + Math.sin(this.elapsed * 0.7 + i) * 0.5) % 6.2)) * scale;
        ctx.fillRect(mx, my, 2, 2);
      }
    }

    ctx.restore();
  }

  private drawFloodlights(ctx: CanvasRenderingContext2D, scale: number, isNight: boolean) {
    const { halfLength } = PITCH_CONFIG;
    for (const side of [-1, 1]) {
      const px = side * (halfLength + 1.4) * scale;
      // Steel truss mast
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px - 0.22 * scale, -9.8 * scale, 0.44 * scale, 9.8 * scale);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(1, 0.05 * scale);
      for (let y = -1.2; y > -9.2; y -= 1.0) {
        ctx.beginPath();
        ctx.moveTo(px - 0.22 * scale, y * scale);
        ctx.lineTo(px + 0.22 * scale, (y - 0.8) * scale);
        ctx.moveTo(px + 0.22 * scale, y * scale);
        ctx.lineTo(px - 0.22 * scale, (y - 0.8) * scale);
        ctx.stroke();
      }

      // Dual lamp bank housing
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(px - 1.35 * scale, -10.45 * scale, 2.7 * scale, 1.05 * scale);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(px - 1.35 * scale, -10.45 * scale, 2.7 * scale, 1.05 * scale);

      // LED bulb matrix
      for (let bx = -1.05; bx <= 1.05; bx += 0.42) {
        for (let by = -10.22; by <= -9.62; by += 0.3) {
          ctx.fillStyle = isNight ? '#fef9c3' : '#cbd5e1';
          ctx.fillRect(px + bx * scale - 0.12 * scale, by * scale - 0.08 * scale, 0.24 * scale, 0.16 * scale);
        }
      }

      if (isNight) {
        // Soft volumetric beam cone
        const beam = ctx.createLinearGradient(px, -9.6 * scale, -side * 4 * scale, 0);
        beam.addColorStop(0, this.currentTheme === 'closed_dome' ? 'rgba(56,189,248,0.24)' : 'rgba(255,250,214,0.26)');
        beam.addColorStop(0.55, this.currentTheme === 'closed_dome' ? 'rgba(56,189,248,0.08)' : 'rgba(255,250,214,0.08)');
        beam.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(px - 1.15 * scale, -9.5 * scale);
        ctx.lineTo(px + 1.15 * scale, -9.5 * scale);
        ctx.lineTo(-side * 10 * scale, 0);
        ctx.lineTo(side * 13 * scale, 0);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawGrandstands(ctx: CanvasRenderingContext2D, scale: number, isNight: boolean) {
    const { halfLength } = PITCH_CONFIG;
    const leftX = -(halfLength + 4.4) * scale;
    const widthX = (halfLength + 4.4) * 2 * scale;

    // Back structural wall
    const backGrad = ctx.createLinearGradient(0, -7.8 * scale, 0, 0);
    backGrad.addColorStop(0, isNight ? '#060a14' : '#1e293b');
    backGrad.addColorStop(1, isNight ? '#111c30' : '#334155');
    ctx.fillStyle = backGrad;
    ctx.fillRect(leftX, -7.8 * scale, widthX, 7.8 * scale);

    // Lower Tier Concrete Bleachers (rows 0..2)
    for (let r = 0; r < 3; r++) {
      const ry = (-1.1 - r * 0.85) * scale;
      ctx.fillStyle = isNight ? (r % 2 === 0 ? '#152035' : '#0f1829') : (r % 2 === 0 ? '#475569' : '#38465a');
      ctx.fillRect(leftX, ry - 0.82 * scale, widthX, 0.82 * scale);
    }

    // Glass VIP Press Box Ribbon between tiers!
    ctx.fillStyle = isNight ? '#0c1424' : '#1e293b';
    ctx.fillRect(leftX, -4.4 * scale, widthX, 0.82 * scale);
    const boxStep = 1.65 * scale;
    for (let bx = leftX + 0.4 * scale; bx < leftX + widthX - 0.8 * scale; bx += boxStep) {
      ctx.fillStyle = isNight ? 'rgba(251, 191, 36, 0.32)' : 'rgba(186, 230, 253, 0.48)';
      ctx.fillRect(bx, -4.25 * scale, boxStep * 0.78, 0.5 * scale);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = Math.max(1, 0.03 * scale);
      ctx.strokeRect(bx, -4.25 * scale, boxStep * 0.78, 0.5 * scale);
    }

    // Upper Tier Concrete Bleachers (rows 3..5)
    for (let r = 3; r < 6; r++) {
      const ry = (-1.9 - r * 0.82) * scale;
      ctx.fillStyle = isNight ? (r % 2 === 0 ? '#131d30' : '#0d1524') : (r % 2 === 0 ? '#3f4e63' : '#2f3d50');
      ctx.fillRect(leftX, ry - 0.78 * scale, widthX, 0.78 * scale);
    }

    // Subtle concrete vertical stair aisles
    ctx.fillStyle = isNight ? 'rgba(148,163,184,0.14)' : 'rgba(226,232,240,0.22)';
    for (let x = -halfLength; x <= halfLength; x += 7.5) {
      ctx.fillRect((x - 0.25) * scale, -7.2 * scale, 0.5 * scale, 6.2 * scale);
    }

    // Animated crowd spectators (lower & upper tiers with softer upper-deck depth fade)
    const amp = 0.05 + this.crowdExcitement * 0.36;
    for (let i = 0; i < this.crowd.length; i++) {
      const s = this.crowd[i];
      const bounce = Math.abs(Math.sin(this.elapsed * (2.6 + this.crowdExcitement * 7.5) + s.phase)) * amp;
      const sx = s.x * scale;
      const isUpper = s.row >= 3;
      const sy = isUpper
        ? (-1.95 - s.row * 0.82 - bounce) * scale
        : (-1.1 - s.row * 0.85 - bounce) * scale;

      ctx.globalAlpha = isUpper ? 0.72 : 0.94;
      ctx.fillStyle = s.color;
      ctx.fillRect(sx - 0.2 * scale, sy - 0.28 * scale, 0.4 * scale, 0.42 * scale);
      ctx.fillStyle = s.headColor;
      ctx.beginPath();
      ctx.arc(sx, sy - 0.4 * scale, 0.14 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Steel Stadium Roof Canopy & Structural Truss Arches
    ctx.fillStyle = isNight ? '#0a0f1c' : '#1e293b';
    ctx.fillRect(leftX, -8.35 * scale, widthX, 0.7 * scale);
    ctx.strokeStyle = isNight ? 'rgba(148,163,184,0.26)' : 'rgba(226,232,240,0.38)';
    ctx.lineWidth = Math.max(1, 0.05 * scale);
    for (let tx = leftX; tx < leftX + widthX; tx += 1.4 * scale) {
      ctx.beginPath();
      ctx.moveTo(tx, -7.65 * scale);
      ctx.lineTo(tx + 0.7 * scale, -8.35 * scale);
      ctx.lineTo(tx + 1.4 * scale, -7.65 * scale);
      ctx.stroke();
    }

    // Glowing Canopy Accent Fascia Trim
    const trimColor =
      this.currentTheme === 'championship'
        ? '#f59e0b'
        : this.currentTheme === 'closed_dome'
          ? '#38bdf8'
          : '#dc2626';
    ctx.fillStyle = trimColor;
    ctx.fillRect(leftX, -7.65 * scale, widthX, 0.2 * scale);

    // Subtle underside roof glow dots
    if (isNight) {
      ctx.fillStyle = 'rgba(255,250,220,0.75)';
      for (let lx = leftX + 1.2 * scale; lx < leftX + widthX; lx += 3.2 * scale) {
        ctx.fillRect(lx, -7.45 * scale, 0.55 * scale, 0.1 * scale);
      }
    }
  }

  private drawAdBoards(ctx: CanvasRenderingContext2D, scale: number, isNight: boolean) {
    const { halfLength } = PITCH_CONFIG;
    const lx = -(halfLength + 1.8) * scale;
    const w = (halfLength + 1.8) * 2 * scale;
    const bh = 0.88 * scale;

    // LED panel backing gradient
    const ledGrad = ctx.createLinearGradient(0, -bh, 0, 0);
    if (this.currentTheme === 'championship') {
      ledGrad.addColorStop(0, '#92400e');
      ledGrad.addColorStop(1, '#451a03');
    } else if (this.currentTheme === 'closed_dome') {
      ledGrad.addColorStop(0, '#0284c7');
      ledGrad.addColorStop(1, '#082f49');
    } else {
      ledGrad.addColorStop(0, '#991b1b');
      ledGrad.addColorStop(1, '#450a0a');
    }
    ctx.fillStyle = ledGrad;
    ctx.fillRect(lx, -bh, w, bh);

    // Glowing top/bottom LED strips
    ctx.fillStyle = isNight ? '#fde047' : '#f59e0b';
    ctx.fillRect(lx, -bh, w, Math.max(2, 0.07 * scale));
    ctx.fillRect(lx, -Math.max(2, 0.06 * scale), w, Math.max(2, 0.06 * scale));

    // Scrolling subtle LED text repeat
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(10, Math.round(0.46 * scale))}px "Barlow Condensed", "Cairo", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const positions = [-halfLength * 0.72, -halfLength * 0.24, halfLength * 0.24, halfLength * 0.72];
    for (const px of positions) {
      ctx.fillText(this.adBannerText, px * scale, -bh / 2);
    }
  }

  private drawGround(ctx: CanvasRenderingContext2D, scale: number, belowPx: number, isNight: boolean) {
    const { halfLength, goalDepth } = PITCH_CONFIG;
    const span = (halfLength + goalDepth + 6) * scale;

    // Deeper perspective mowed grass surface band
    const turfTopH = 1.65 * scale;
    const stripes = 18;
    const sw = (span * 2) / stripes;
    const c1 =
      this.currentTheme === 'closed_dome'
        ? isNight
          ? '#0e6f54'
          : '#148766'
        : isNight
          ? '#1e7f3a'
          : '#2b9d49';
    const c2 =
      this.currentTheme === 'closed_dome'
        ? isNight
          ? '#0b5742'
          : '#106d52'
        : isNight
          ? '#16632d'
          : '#21813a';

    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fillRect(-span + i * sw, -0.18 * scale, sw + 0.5, turfTopH + 0.18 * scale);
    }

    // Subtle sheen highlight on turf from stadium floodlights
    const turfSheen = ctx.createLinearGradient(0, -0.18 * scale, 0, turfTopH);
    turfSheen.addColorStop(0, isNight ? 'rgba(134, 239, 172, 0.16)' : 'rgba(255, 255, 255, 0.14)');
    turfSheen.addColorStop(0.35, 'rgba(0,0,0,0)');
    turfSheen.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = turfSheen;
    ctx.fillRect(-span, -0.18 * scale, span * 2, turfTopH + 0.18 * scale);

    // Subtle grass blade tufts along the foreground edge
    ctx.fillStyle = isNight ? '#228b42' : '#2fb052';
    for (let gx = -halfLength - 1; gx <= halfLength + 1; gx += 0.55) {
      const bladeH = (0.09 + ((Math.abs(gx * 13) % 7) * 0.015)) * scale;
      ctx.fillRect(gx * scale, -bladeH, Math.max(1, 0.05 * scale), bladeH);
    }

    // Crisp white ground baseline, penalty box ticks & midfield circle mark
    ctx.fillStyle = this.currentTheme === 'closed_dome' ? '#7df9ff' : '#f8fafc';
    ctx.fillRect(-halfLength * scale, -0.04 * scale, halfLength * 2 * scale, Math.max(3, 0.12 * scale));

    // Midfield center line + subtle perspective ellipse
    ctx.strokeStyle = this.currentTheme === 'closed_dome' ? 'rgba(125,249,255,0.8)' : 'rgba(248,250,252,0.85)';
    ctx.lineWidth = Math.max(2, 0.08 * scale);
    ctx.beginPath();
    ctx.ellipse(0, 0.45 * scale, 2.5 * scale, 0.4 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(-0.06 * scale, 0, 0.12 * scale, 0.9 * scale);

    // Penalty box foreground tick marks
    for (const side of [-1, 1]) {
      const px = side * (halfLength - 4.2) * scale;
      ctx.fillRect(px - 0.05 * scale, 0, 0.1 * scale, 0.55 * scale);
    }

    // Gently waving corner flags on both goal lines
    for (const side of [-1, 1]) {
      const fx = side * (halfLength + 0.15) * scale;
      const flagWave = Math.sin(this.elapsed * 5 + side) * 0.12 * scale;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(fx - 0.03 * scale, -1.2 * scale, 0.06 * scale, 1.2 * scale);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(fx, -1.2 * scale);
      ctx.lineTo(fx + side * 0.48 * scale, -1.04 * scale + flagWave);
      ctx.lineTo(fx, -0.84 * scale);
      ctx.closePath();
      ctx.fill();
    }

    // Rich dark soil foundation beneath turf strip
    const soilGrad = ctx.createLinearGradient(0, turfTopH, 0, belowPx);
    soilGrad.addColorStop(0, '#0a2112');
    soilGrad.addColorStop(1, '#04080e');
    ctx.fillStyle = soilGrad;
    ctx.fillRect(-span, turfTopH, span * 2, Math.max(belowPx, 150));
  }

  private drawGoalsBack(ctx: CanvasRenderingContext2D, scale: number) {
    const { halfLength, goalDepth } = PITCH_CONFIG;
    const gh = CROSSBAR_HEIGHT * scale;
    const gd = goalDepth * scale;

    for (const side of [-1, 1]) {
      const gx = side * halfLength * scale;
      const isRippling = this.goalNetRipple.side === side && this.goalNetRipple.timer > 0;
      const wave = isRippling ? Math.sin(this.elapsed * 32) * 0.28 * scale * this.goalNetRipple.timer : 0;

      // Subtle dark rear goal interior depth
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, -gh);
      ctx.lineTo(gx + side * gd + wave, -gh);
      ctx.lineTo(gx + side * (gd + 0.45 * scale) + wave, 0);
      ctx.closePath();
      ctx.fill();

      // Rear steel support stanchion (adds 3D realism)
      ctx.strokeStyle = 'rgba(148,163,184,0.55)';
      ctx.lineWidth = Math.max(2, 0.1 * scale);
      ctx.beginPath();
      ctx.moveTo(gx + side * gd * 0.85, -gh);
      ctx.lineTo(gx + side * (gd + 0.45 * scale), 0);
      ctx.stroke();

      // Fine diamond netting mesh
      ctx.strokeStyle = 'rgba(241,245,249,0.5)';
      ctx.lineWidth = Math.max(0.8, 0.035 * scale);
      const step = 0.42 * scale;
      for (let y = 0; y <= gh; y += step) {
        ctx.beginPath();
        ctx.moveTo(gx, -y);
        ctx.lineTo(gx + side * (gd + (y < gh * 0.3 ? 0.3 * scale : 0)) + wave, -y);
        ctx.stroke();
      }
      for (let d = 0; d <= gd; d += step) {
        ctx.beginPath();
        ctx.moveTo(gx + side * d, 0);
        ctx.lineTo(gx + side * d, -gh);
        ctx.stroke();
      }
    }
  }

  private drawGoalsFront(ctx: CanvasRenderingContext2D, scale: number) {
    const { halfLength, goalDepth } = PITCH_CONFIG;
    const gh = CROSSBAR_HEIGHT * scale;
    const gd = goalDepth * scale;

    for (const side of [-1, 1]) {
      const gx = side * halfLength * scale;
      // Subtle grounded post shadow
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(gx - 0.18 * scale, -0.02 * scale, 0.36 * scale, 0.16 * scale);

      // Thick metallic goalpost + crossbar
      ctx.strokeStyle = this.currentTheme === 'championship' ? '#fbbf24' : '#f8fafc';
      ctx.lineWidth = Math.max(4.5, 0.24 * scale);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, 0.04 * scale);
      ctx.lineTo(gx, -gh);
      ctx.lineTo(gx + side * gd, -gh);
      ctx.lineTo(gx + side * (gd + 0.3 * scale), 0.04 * scale);
      ctx.stroke();

      // Highlight sheen strip along front post
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1.5, 0.07 * scale);
      ctx.beginPath();
      ctx.moveTo(gx - side * 0.05 * scale, 0);
      ctx.lineTo(gx - side * 0.05 * scale, -gh + 0.06 * scale);
      ctx.stroke();

      // Corner cap joint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, -gh, 0.16 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Draws a LARGE, REALISTIC, ATHLETIC, FULL-BODY 2D SIDE-VIEW FIGHTER!
   * Visual scale boosted ~1.38x so fighters look bold and realistic on the pitch,
   * using each fighter's actual skin tone, hair style, jersey colors, shaded muscles,
   * socks/shin guards, cleats with studs, and detailed metallic held weapon.
   */
  private drawSideFighter(ctx: CanvasRenderingContext2D, slot: 0 | 1, scale: number) {
    const f = this.matchState.fighters[slot];
    const setupDef = slot === 0 ? this.homeSetup.def : this.awaySetup.def;
    const fs = scale * 1.38; // Bigger realistic visual fighter scale!
    const x = f.x * scale;
    const y = -f.y * scale;
    const dir = Math.cos(f.facing) >= 0 ? 1 : -1;
    const skinTone = setupDef?.skinTone || (slot === 0 ? '#e0ac69' : '#c68b59');
    const hairStyle = setupDef?.hairStyle || 'fade';
    const teamColor = slot === 0 ? '#f59e0b' : '#38bdf8';
    const accentColor = setupDef?.accentColor || teamColor;

    // Ground contact shadow right on the turf baseline
    const shScale = Math.max(0.32, 1 - f.y * 0.12);
    const shGrad = ctx.createRadialGradient(x, 0.06 * scale, 0.05 * fs, x, 0.06 * scale, 0.95 * fs * shScale);
    shGrad.addColorStop(0, 'rgba(0,0,0,0.52)');
    shGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(x, 0.08 * scale, 0.95 * fs * shScale, 0.2 * fs * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);

    // Special Ready Golden Aura behind player
    if (f.energy >= 100) {
      const pulse = 1 + Math.sin(this.elapsed * 9) * 0.1;
      const aura = ctx.createRadialGradient(0, -1.35 * fs, 0.2 * fs, 0, -1.35 * fs, 1.55 * fs * pulse);
      aura.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
      aura.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(0, -1.35 * fs, 1.3 * fs * pulse, 1.7 * fs * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Apply Knockdown tumble or Tackle lunge + facing flip
    ctx.save();
    ctx.scale(dir, 1);

    if (f.action === 'knockdown') {
      ctx.translate(0, -0.45 * fs);
      ctx.rotate(-1.42);
      ctx.translate(0, 0.45 * fs);
    } else if (f.action === 'tackle') {
      ctx.rotate(0.68);
    } else if (f.action === 'kick') {
      ctx.rotate(-0.14);
    }

    const speed = Math.abs(f.vx);
    const cyc = this.elapsed * (9 + speed * 0.9);
    let legL = 0;
    let legR = 0;
    let armBack = 0;
    let armFront = 0;
    let bob = 0;

    if (f.action === 'run') {
      legL = Math.sin(cyc) * 0.72;
      legR = -Math.sin(cyc) * 0.72;
      armBack = -Math.sin(cyc) * 0.58;
      armFront = Math.sin(cyc) * 0.58;
      bob = Math.abs(Math.cos(cyc)) * 0.13;
    } else if (f.action === 'jump') {
      legL = 0.48;
      legR = -0.35;
      armBack = -0.7;
      armFront = -0.9;
    } else if (f.action === 'kick') {
      legL = -0.25;
      legR = -1.28;
      armBack = 0.52;
      armFront = -0.72;
    } else if (f.action === 'tackle') {
      legL = -0.92;
      legR = -1.12;
      armBack = 0.6;
      armFront = -0.9;
    } else if (f.action === 'weapon') {
      armFront = -1.35;
      legL = -0.22;
      legR = 0.25;
    } else if (f.action === 'celebrate') {
      armBack = -2.42;
      armFront = -2.5;
      bob = Math.abs(Math.sin(this.elapsed * 12)) * 0.18;
    } else {
      bob = Math.sin(this.elapsed * 3.5) * 0.04;
    }

    const bodyY = -bob * fs;

    // --- Back Arm (shaded darker for depth) ---
    this.drawLimb(ctx, -0.06 * fs, -1.68 * fs + bodyY, armBack, 0.72 * fs, 0.22 * fs, skinTone, f.primaryColor, true);

    // --- Back Leg + Sock + Cleat ---
    this.drawLeg(ctx, -0.1 * fs, -0.84 * fs + bodyY, legL, fs, f.secondaryColor, skinTone, f.bootColor, f.primaryColor, true);

    // --- Athletic Torso / Jersey with V-Neck, Shading & Fabric Depth ---
    const torsoGrad = ctx.createLinearGradient(-0.46 * fs, -1.86 * fs + bodyY, 0.46 * fs, -0.8 * fs + bodyY);
    torsoGrad.addColorStop(0, f.primaryColor);
    torsoGrad.addColorStop(0.55, f.primaryColor);
    torsoGrad.addColorStop(1, '#090d16');
    ctx.fillStyle = torsoGrad;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = Math.max(1.4, 0.06 * fs);
    ctx.beginPath();
    ctx.roundRect(-0.46 * fs, -1.88 * fs + bodyY, 0.92 * fs, 1.08 * fs, 0.22 * fs);
    ctx.fill();
    ctx.stroke();

    // Jersey athletic shoulder highlight stripe
    ctx.fillStyle = accentColor;
    ctx.fillRect(-0.42 * fs, -1.82 * fs + bodyY, 0.84 * fs, 0.11 * fs);
    ctx.fillRect(-0.43 * fs, -1.04 * fs + bodyY, 0.86 * fs, 0.12 * fs);

    // Subtle chest fabric fold highlight
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(-0.3 * fs, -1.7 * fs + bodyY, 0.34 * fs, 0.56 * fs, 0.1 * fs);
    ctx.fill();

    // Bold readable jersey number
    ctx.save();
    ctx.scale(dir, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.font = `800 ${Math.max(11, Math.round(0.56 * fs))}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(f.jerseyNumber), 0.03 * fs, -1.36 * fs + bodyY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(f.jerseyNumber), 0, -1.39 * fs + bodyY);
    ctx.restore();

    // Athletic Shorts base with side trim
    ctx.fillStyle = f.secondaryColor || '#1e293b';
    ctx.fillRect(-0.44 * fs, -0.9 * fs + bodyY, 0.88 * fs, 0.32 * fs);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0.26 * fs, -0.9 * fs + bodyY, 0.09 * fs, 0.32 * fs);

    // --- Front Leg + Sock + Cleat ---
    this.drawLeg(ctx, 0.12 * fs, -0.84 * fs + bodyY, legR, fs, f.secondaryColor, skinTone, f.bootColor, f.primaryColor, false);

    // Neck cylinder connecting shoulders to head
    ctx.fillStyle = skinTone;
    ctx.fillRect(-0.12 * fs, -2.06 * fs + bodyY, 0.28 * fs, 0.24 * fs);

    // --- REALISTIC EXPRESSIVE HEAD & FACE (or Uploaded Custom Portrait!) ---
    const headY = -2.38 * fs + bodyY;
    const headR = 0.5 * fs;

    // Head base with warm shading gradient
    const skinGrad = ctx.createRadialGradient(0.2 * fs, headY - 0.12 * fs, headR * 0.15, 0.04 * fs, headY, headR * 1.1);
    skinGrad.addColorStop(0, skinTone);
    skinGrad.addColorStop(1, '#5c3c24');
    ctx.fillStyle = skinGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.4, 0.06 * fs);
    ctx.beginPath();
    ctx.arc(0.05 * fs, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const customImg = this.portraitImages.get(f.playerId);
    if (customImg && customImg.complete && customImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0.05 * fs, headY, headR * 0.94, 0, Math.PI * 2);
      ctx.clip();
      ctx.scale(dir, 1);
      ctx.drawImage(customImg, -headR, headY - headR, headR * 2, headR * 2);
      ctx.restore();
    } else {
      // Ear
      ctx.fillStyle = skinTone;
      ctx.beginPath();
      ctx.arc(-0.34 * fs, headY + 0.02 * fs, 0.1 * fs, 0, Math.PI * 2);
      ctx.fill();

      // Distinct Hair Styles per Fighter!
      ctx.fillStyle = '#18181b';
      if (hairStyle === 'mohawk') {
        ctx.beginPath();
        ctx.moveTo(-0.34 * fs, headY - 0.25 * fs);
        ctx.lineTo(-0.08 * fs, headY - 0.68 * fs);
        ctx.lineTo(0.24 * fs, headY - 0.62 * fs);
        ctx.lineTo(0.42 * fs, headY - 0.28 * fs);
        ctx.closePath();
        ctx.fill();
      } else if (hairStyle === 'spiky') {
        ctx.beginPath();
        ctx.arc(0.02 * fs, headY - 0.16 * fs, headR * 0.95, Math.PI * 1.05, Math.PI * 1.98);
        ctx.lineTo(0.32 * fs, headY - 0.64 * fs);
        ctx.lineTo(0.06 * fs, headY - 0.48 * fs);
        ctx.lineTo(-0.18 * fs, headY - 0.65 * fs);
        ctx.closePath();
        ctx.fill();
      } else if (hairStyle === 'braids') {
        ctx.beginPath();
        ctx.arc(0.0 * fs, headY - 0.16 * fs, headR * 0.98, Math.PI * 0.92, Math.PI * 2.0);
        ctx.fill();
        ctx.fillRect(-0.46 * fs, headY - 0.16 * fs, 0.14 * fs, 0.46 * fs);
      } else {
        ctx.beginPath();
        ctx.arc(0.0 * fs, headY - 0.16 * fs, headR * 0.97, Math.PI * 1.02, Math.PI * 2.0);
        ctx.fill();
      }

      // Athletic Headband
      if (hairStyle === 'headband' || slot === 0) {
        ctx.fillStyle = accentColor;
        ctx.fillRect(-0.44 * fs, headY - 0.23 * fs, 0.95 * fs, 0.13 * fs);
      }

      // Nose bridge hint
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.moveTo(0.44 * fs, headY - 0.02 * fs);
      ctx.lineTo(0.56 * fs, headY + 0.1 * fs);
      ctx.lineTo(0.44 * fs, headY + 0.12 * fs);
      ctx.closePath();
      ctx.fill();

      // White sclera + dark iris + bright eye glint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0.3 * fs, headY - 0.03 * fs, 0.11 * fs, 0.08 * fs, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0.33 * fs, headY - 0.03 * fs, 0.06 * fs, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0.35 * fs, headY - 0.055 * fs, 0.022 * fs, 0, Math.PI * 2);
      ctx.fill();

      // Fierce Eyebrow
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.5, 0.055 * fs);
      ctx.beginPath();
      ctx.moveTo(0.18 * fs, headY - 0.15 * fs);
      ctx.lineTo(0.43 * fs, headY - 0.09 * fs);
      ctx.stroke();

      // Cheek highlight
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(0.2 * fs, headY + 0.1 * fs, 0.12 * fs, 0.06 * fs, 0, 0, Math.PI * 2);
      ctx.fill();

      // Mouth expression
      if (f.action === 'celebrate' || f.action === 'special') {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(0.29 * fs, headY + 0.22 * fs, 0.14 * fs, 0.09 * fs, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.action === 'knockdown') {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.4, 0.05 * fs);
        ctx.beginPath();
        ctx.arc(0.3 * fs, headY + 0.28 * fs, 0.1 * fs, Math.PI, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.4, 0.05 * fs);
        ctx.beginPath();
        ctx.moveTo(0.2 * fs, headY + 0.22 * fs);
        ctx.lineTo(0.42 * fs, headY + 0.18 * fs);
        ctx.stroke();
      }
    }

    // --- Front Arm + Detailed Metallic Held Weapon! ---
    this.drawFrontArmAndWeapon(ctx, 0.18 * fs, -1.64 * fs + bodyY, armFront, fs, skinTone, f.primaryColor, f.weaponId, f.action === 'weapon');

    ctx.restore(); // end facing/rotation

    // Active Volt Shield Energy Bubble
    if (f.shieldTimer > 0) {
      const pulse = 1 + Math.sin(this.elapsed * 12) * 0.05;
      const sg = ctx.createRadialGradient(0, -1.4 * fs, 0.4 * fs, 0, -1.4 * fs, 1.65 * fs * pulse);
      sg.addColorStop(0, 'rgba(16, 185, 129, 0.08)');
      sg.addColorStop(1, 'rgba(52, 211, 153, 0.36)');
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = Math.max(2.5, 0.11 * fs);
      ctx.beginPath();
      ctx.ellipse(0, -1.4 * fs, 1.25 * fs * pulse, 1.65 * fs * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Frost Net slow lattice overlay
    if (f.slowTimer > 0) {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = Math.max(2, 0.08 * fs);
      ctx.strokeRect(-0.75 * fs, -2.5 * fs, 1.5 * fs, 2.3 * fs);
      ctx.beginPath();
      ctx.moveTo(-0.75 * fs, -2.5 * fs);
      ctx.lineTo(0.75 * fs, -0.2 * fs);
      ctx.moveTo(0.75 * fs, -2.5 * fs);
      ctx.lineTo(-0.75 * fs, -0.2 * fs);
      ctx.stroke();
    }

    // Dizzy stars + red 10-second knockdown countdown badge
    if (f.stunTimer > 0) {
      for (let i = 0; i < 3; i++) {
        const a = this.elapsed * 7 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 0.72 * fs, -2.18 * fs + Math.sin(a) * 0.2 * fs, 0.12 * fs, 0, Math.PI * 2);
        ctx.fill();
      }
      if (f.stunTimer > 0.2) {
        const secs = Math.ceil(f.stunTimer);
        ctx.fillStyle = 'rgba(220, 38, 38, 0.94)';
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-0.56 * fs, -2.85 * fs, 1.12 * fs, 0.5 * fs, 0.12 * fs);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(11, Math.round(0.36 * fs))}px "Barlow Condensed", "Cairo", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${secs}s`, 0, -2.6 * fs);
      }
    }

    // Clean Overhead Name Tag & Team Marker
    const tagY = -3.22 * fs;
    ctx.fillStyle = teamColor;
    ctx.beginPath();
    ctx.moveTo(0, tagY + 0.28 * fs);
    ctx.lineTo(-0.13 * fs, tagY + 0.11 * fs);
    ctx.lineTo(0.13 * fs, tagY + 0.11 * fs);
    ctx.closePath();
    ctx.fill();

    const pillH = Math.max(17, 0.44 * fs);
    const labelW = Math.max(60, f.name.length * 8.2);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.84)';
    ctx.beginPath();
    ctx.roundRect(-labelW / 2, tagY - pillH, labelW, pillH, 4);
    ctx.fill();
    ctx.strokeStyle = slot === 0 ? 'rgba(245,158,11,0.7)' : 'rgba(56,189,248,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = slot === 0 ? '#fde68a' : '#bae6fd';
    ctx.font = `700 ${Math.max(10, Math.round(0.32 * fs))}px "Cairo", "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.name.slice(0, 12), 0, tagY - pillH / 2);

    ctx.restore();
  }

  private drawLimb(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    angle: number,
    length: number,
    thickness: number,
    skin: string,
    sleeve: string,
    isBack: boolean
  ) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    if (isBack) ctx.globalAlpha = 0.82;
    ctx.fillStyle = sleeve;
    ctx.beginPath();
    ctx.roundRect(-thickness / 2, 0, thickness, length * 0.46, thickness * 0.3);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.roundRect(-thickness * 0.42, length * 0.4, thickness * 0.84, length * 0.56, thickness * 0.3);
    ctx.fill();
    // Subtle bicep highlight
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-thickness * 0.25, length * 0.45, thickness * 0.16, length * 0.36);
    ctx.restore();
  }

  private drawLeg(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    angle: number,
    scale: number,
    shortsColor: string,
    skin: string,
    bootColor: string,
    sockColor: string,
    isBack: boolean
  ) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    if (isBack) ctx.globalAlpha = 0.84;

    // Muscular Thigh / Shorts leg
    ctx.fillStyle = shortsColor || '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-0.17 * scale, 0, 0.34 * scale, 0.34 * scale, 0.08 * scale);
    ctx.fill();
    // Knee / lower thigh skin
    ctx.fillStyle = skin;
    ctx.fillRect(-0.13 * scale, 0.28 * scale, 0.26 * scale, 0.18 * scale);
    // Athletic Sock + shin guard stripe
    ctx.fillStyle = sockColor || '#f8fafc';
    ctx.fillRect(-0.13 * scale, 0.44 * scale, 0.26 * scale, 0.24 * scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-0.13 * scale, 0.44 * scale, 0.26 * scale, 0.05 * scale);
    // Detailed Soccer Cleat with white midsole & studs
    ctx.fillStyle = bootColor || '#111827';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(0.8, 0.03 * scale);
    ctx.beginPath();
    ctx.roundRect(-0.14 * scale, 0.65 * scale, 0.52 * scale, 0.21 * scale, 0.07 * scale);
    ctx.fill();
    ctx.stroke();
    // Cleat studs
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-0.08 * scale, 0.85 * scale, 0.06 * scale, 0.05 * scale);
    ctx.fillRect(0.1 * scale, 0.85 * scale, 0.06 * scale, 0.05 * scale);
    ctx.fillRect(0.28 * scale, 0.85 * scale, 0.06 * scale, 0.05 * scale);
    ctx.restore();
  }

  private drawFrontArmAndWeapon(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    angle: number,
    scale: number,
    skin: string,
    sleeve: string,
    weaponId: string,
    swinging: boolean
  ) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle + (swinging ? -0.35 : 0));

    ctx.fillStyle = sleeve;
    ctx.beginPath();
    ctx.roundRect(-0.12 * scale, 0, 0.24 * scale, 0.34 * scale, 0.08 * scale);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.roundRect(-0.11 * scale, 0.3 * scale, 0.22 * scale, 0.4 * scale, 0.08 * scale);
    ctx.fill();

    ctx.translate(0.05 * scale, 0.68 * scale);
    if (weaponId === 'gloves') {
      const gg = ctx.createRadialGradient(0.02 * scale, 0, 0.04 * scale, 0.08 * scale, 0.06 * scale, 0.25 * scale);
      gg.addColorStop(0, '#fca5a5');
      gg.addColorStop(0.55, '#dc2626');
      gg.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = gg;
      ctx.strokeStyle = '#fef2f2';
      ctx.lineWidth = Math.max(1, 0.04 * scale);
      ctx.beginPath();
      ctx.arc(0.08 * scale, 0.06 * scale, 0.23 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (weaponId === 'bat') {
      ctx.rotate(-0.6);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-0.08 * scale, -0.07 * scale, 0.3 * scale, 0.14 * scale);
      const bg = ctx.createLinearGradient(0.2 * scale, -0.14 * scale, 0.2 * scale, 0.14 * scale);
      bg.addColorStop(0, '#fef08a');
      bg.addColorStop(0.5, '#f59e0b');
      bg.addColorStop(1, '#78350f');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = Math.max(1, 0.04 * scale);
      ctx.beginPath();
      ctx.roundRect(0.2 * scale, -0.14 * scale, 0.9 * scale, 0.28 * scale, 0.12 * scale);
      ctx.fill();
      ctx.stroke();
    } else if (weaponId === 'hammer') {
      ctx.rotate(-0.4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-0.06 * scale, -0.06 * scale, 1.05 * scale, 0.12 * scale);
      const hg = ctx.createLinearGradient(0.8 * scale, -0.38 * scale, 1.2 * scale, 0.38 * scale);
      hg.addColorStop(0, '#fed7aa');
      hg.addColorStop(0.5, '#ea580c');
      hg.addColorStop(1, '#431407');
      ctx.fillStyle = hg;
      ctx.strokeStyle = '#ffedd5';
      ctx.lineWidth = Math.max(1, 0.04 * scale);
      ctx.fillRect(0.8 * scale, -0.38 * scale, 0.42 * scale, 0.76 * scale);
      ctx.strokeRect(0.8 * scale, -0.38 * scale, 0.42 * scale, 0.76 * scale);
    } else if (weaponId === 'net') {
      ctx.fillStyle = '#0369a1';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = Math.max(1, 0.04 * scale);
      ctx.fillRect(-0.05 * scale, -0.14 * scale, 0.75 * scale, 0.28 * scale);
      ctx.strokeRect(-0.05 * scale, -0.14 * scale, 0.75 * scale, 0.28 * scale);
    } else if (weaponId === 'bolt') {
      ctx.rotate(-0.5);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-0.05 * scale, -0.05 * scale, 1.15 * scale, 0.1 * scale);
      const og = ctx.createRadialGradient(1.12 * scale, 0, 0.04 * scale, 1.12 * scale, 0, 0.26 * scale);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.5, '#facc15');
      og.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(1.12 * scale, 0, 0.26 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else if (weaponId === 'shield') {
      ctx.fillStyle = '#059669';
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = Math.max(1.5, 0.06 * scale);
      ctx.beginPath();
      ctx.arc(0.18 * scale, 0, 0.36 * scale, -1.2, 1.2);
      ctx.lineTo(0.02 * scale, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (swinging) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = Math.max(2.5, 0.13 * scale);
      ctx.beginPath();
      ctx.arc(0.2 * scale, 0, 1.05 * scale, -1.1, 1.1);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, scale: number) {
    const list = this.matchState.projectiles;
    if (!list || list.length === 0) return;

    for (const p of list) {
      const px = p.x * scale;
      const py = -p.z * scale; // z holds Y height in 2D side-view!
      const dir = p.vx >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(dir, 1);

      if (p.kind === 'net') {
        const sz = 0.65 * scale;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = Math.max(2, 0.11 * scale);
        ctx.beginPath();
        ctx.moveTo(sz, 0);
        ctx.lineTo(0, sz * 0.9);
        ctx.lineTo(-sz, 0);
        ctx.lineTo(0, -sz * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-sz * 0.5, -sz * 0.45);
        ctx.lineTo(sz * 0.5, sz * 0.45);
        ctx.moveTo(-sz * 0.5, sz * 0.45);
        ctx.lineTo(sz * 0.5, -sz * 0.45);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
        ctx.beginPath();
        ctx.ellipse(-0.35 * scale, 0, 1.0 * scale, 0.34 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = Math.max(2.5, 0.16 * scale);
        ctx.beginPath();
        ctx.moveTo(-0.85 * scale, -0.18 * scale);
        ctx.lineTo(-0.2 * scale, 0.16 * scale);
        ctx.lineTo(0.25 * scale, -0.16 * scale);
        ctx.lineTo(0.85 * scale, 0);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawBall(ctx: CanvasRenderingContext2D, scale: number) {
    const b = this.matchState.ball;
    const x = b.x * scale;
    const y = -b.y * scale;
    const r = PITCH_CONFIG.ballRadius * scale * 1.64;

    // Ground contact shadow directly underneath the ball
    const shScale = Math.max(0.3, 1 - b.y * 0.1);
    const shGrad = ctx.createRadialGradient(x, 0.06 * scale, r * 0.1, x, 0.06 * scale, r * 1.15 * shScale);
    shGrad.addColorStop(0, 'rgba(0,0,0,0.48)');
    shGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(x, 0.08 * scale, r * 1.1 * shScale, 0.16 * scale * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);

    if (b.superCharged) {
      const sg = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.85);
      sg.addColorStop(0, 'rgba(250, 204, 21, 0.75)');
      sg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
      ctx.fill();
    }

    const palettes: Record<BallSkin, { base: string; shade: string; panel: string; stroke: string }> = {
      classic: { base: '#ffffff', shade: '#94a3b8', panel: '#0f172a', stroke: '#0f172a' },
      gold: { base: '#fde68a', shade: '#b45309', panel: '#78350f', stroke: '#fef08a' },
      lava: { base: '#3f3f46', shade: '#09090b', panel: '#ea580c', stroke: '#facc15' },
      cobalt: { base: '#e0f2fe', shade: '#0284c7', panel: '#0c4a6e', stroke: '#0369a1' },
      carbon: { base: '#64748b', shade: '#0f172a', panel: '#1e293b', stroke: '#f59e0b' },
    };
    const p = palettes[this.currentBallSkin] || palettes.classic;

    // 3D spherical lighting gradient
    const ballGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.1, 0, 0, r);
    ballGrad.addColorStop(0, p.base);
    ballGrad.addColorStop(0.75, p.base);
    ballGrad.addColorStop(1, p.shade);
    ctx.fillStyle = ballGrad;
    ctx.strokeStyle = p.stroke;
    ctx.lineWidth = Math.max(1.5, 0.06 * scale);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Clip stitched pentagon panels inside sphere
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(b.x * 1.25);

    ctx.fillStyle = p.panel;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const px = Math.cos(a) * r * 0.44;
      const py = Math.sin(a) * r * 0.44;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Outer panel arcs
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.32;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp glossy stadium light specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.38, r * 0.28, r * 0.14, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, scale: number) {
    for (const p of this.particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'ring') {
        const rad = (0.5 + (1 - ratio) * 3.8) * scale;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = ratio * 0.85;
        ctx.lineWidth = Math.max(2, 0.16 * scale * ratio);
        ctx.beginPath();
        ctx.arc(p.x * scale, -p.y * scale, rad, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = ratio;
        const sz = p.size * scale * (0.4 + ratio * 0.8);
        ctx.fillRect(p.x * scale - sz / 2, -p.y * scale - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
  }

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.removeEventListener('resize', this.resizeHandler);
    this.sound.dispose();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}

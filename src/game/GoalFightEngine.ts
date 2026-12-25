import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { ArticulatedFighterRig, buildFighterRig, updateFighterRig } from './models';
import { computeAiInput, createMatchState, emptyInput, FighterSetup, stepMatchPhysics } from './physics';
import { applyStadiumLighting, buildStadium, BuiltStadium } from './stadiums';
import { createBallTexture, createContactShadowTexture } from './textures';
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
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (state: MatchState) => void;
  onMatchFinished: (state: MatchState) => void;
  onBannerEvent: (type: 'goal' | 'takedown' | 'special', slot: 0 | 1) => void;
}

// Reusable module-scope math temporaries (zero per-frame GC allocations)
const _v3 = new THREE.Vector3();
const _v3Target = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _m4Offset = new THREE.Matrix4();

export class GoalFightEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private stadium: BuiltStadium | null = null;
  private fighters: [ArticulatedFighterRig, ArticulatedFighterRig] | null = null;
  private ballMesh: THREE.Mesh;
  private ballMat: THREE.MeshStandardMaterial;
  private ballShadow: THREE.Mesh;
  private superBallGlow: THREE.Mesh;
  private trainingRing: THREE.Mesh;
  private particles: Particle[] = [];
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private sound = new SoundEngine();

  private matchState: MatchState;
  private homeSetup: FighterSetup;
  private awaySetup: FighterSetup;
  private currentTheme: StadiumTheme = 'pro_arena';
  private currentLighting: LightingMode = 'night';
  private currentBallSkin: BallSkin = 'classic';
  private currentCameraMode: CameraMode = 'broadcast';
  private aiDifficulty: 'easy' | 'medium' | 'hard' = 'medium';
  private adBannerText = 'GOAL FIGHT';

  private isDemoMode = true;
  private isOnlineMode = false;
  private localSlot: 0 | 1 = 0;
  private localInput: InputState = emptyInput();
  private callbacks: EngineCallbacks;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private hudAccumulator = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private crowdExcitement = 0;
  private finishReported = false;
  private resizeHandler: () => void;
  private contextLostHandler: (e: Event) => void;
  private contextRestoredHandler: () => void;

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

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();

    // Studio RoomEnvironment reflection map for realistic metallic goalposts & boots
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.5,
      260
    );
    this.camera.position.set(0, 14, 24);
    this.camera.lookAt(0, 0, 0);

    // Build initial soccer ball + glow + grounded shadow
    const ballTex = createBallTexture(this.currentBallSkin, this.maxAnisotropy);
    this.ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.35,
      metalness: 0.08,
    });
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(PITCH_CONFIG.ballRadius, 22, 18),
      this.ballMat
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    this.superBallGlow = new THREE.Mesh(
      new THREE.SphereGeometry(PITCH_CONFIG.ballRadius * 1.45, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.ballMesh.add(this.superBallGlow);

    const shadowTex = createContactShadowTexture();
    this.ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.02;
    this.scene.add(this.ballShadow);

    // Training mode target bullseye ring inside the right goal
    this.trainingRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.09, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    this.trainingRing.rotation.y = Math.PI / 2;
    this.trainingRing.visible = false;
    this.scene.add(this.trainingRing);

    // Build initial stadium and fighter rigs
    this.rebuildStadium(this.currentTheme, this.currentLighting);
    this.matchState = createMatchState('quick', false, 90, home, away);
    this.matchState.phase = 'playing';
    this.rebuildFighters(home, away);

    // Pre-compile shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeHandler = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this.resizeHandler);

    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      window.cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
    };
    this.contextRestoredHandler = () => {
      this.startLoop();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.contextRestoredHandler);

    this.lastTime = performance.now();
    this.startLoop();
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
    if (this.currentBallSkin === skin) return;
    this.currentBallSkin = skin;
    const oldMap = this.ballMat.map;
    this.ballMat.map = createBallTexture(skin, this.maxAnisotropy);
    this.ballMat.needsUpdate = true;
    oldMap?.dispose();
  }

  public setAdBannerText(text: string) {
    if (!text || text === this.adBannerText) return;
    this.adBannerText = text.slice(0, 32).toUpperCase();
    this.rebuildStadium(this.currentTheme, this.currentLighting);
  }

  public setStadium(theme: StadiumTheme, lighting: LightingMode) {
    if (theme === this.currentTheme && lighting !== this.currentLighting && this.stadium) {
      this.currentLighting = lighting;
      applyStadiumLighting(this.scene, this.stadium, lighting);
      return;
    }
    this.currentTheme = theme;
    this.currentLighting = lighting;
    this.rebuildStadium(theme, lighting);
  }

  private rebuildStadium(theme: StadiumTheme, lighting: LightingMode) {
    if (this.stadium) {
      this.stadium.dispose();
    }
    this.stadium = buildStadium(this.scene, theme, lighting, this.maxAnisotropy, this.adBannerText);
  }

  private rebuildFighters(home: FighterSetup, away: FighterSetup) {
    if (this.fighters) {
      this.scene.remove(this.fighters[0].root);
      this.scene.remove(this.fighters[1].root);
    }
    const r0 = buildFighterRig(home.def, 0, home.primaryColor, home.bootColor);
    const r1 = buildFighterRig(away.def, 1, away.primaryColor, away.bootColor);
    this.fighters = [r0, r1];
    this.scene.add(r0.root, r1.root);
  }

  public startDemoMode() {
    this.isDemoMode = true;
    this.isOnlineMode = false;
    this.finishReported = false;
    this.localSlot = 0;
    this.trainingRing.visible = false;
    this.matchState = createMatchState('quick', this.currentTheme === 'closed_dome', 120, this.homeSetup, this.awaySetup);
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
    this.setStadium(theme, lighting);
    this.rebuildFighters(home, away);
    this.matchState = createMatchState(mode, theme === 'closed_dome', durationSec, home, away);
    this.trainingRing.visible = mode === 'training';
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
    this.setStadium(theme, lighting);
    this.rebuildFighters(home, away);
    this.trainingRing.visible = false;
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

  public updateLoadoutPreview(home: FighterSetup, away: FighterSetup) {
    this.homeSetup = home;
    this.awaySetup = away;
    this.rebuildFighters(home, away);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      this.update(dt, now * 0.001);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = window.requestAnimationFrame(tick);
      }
    };
    this.frameId = window.requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number, elapsed: number) {
    // Run physics locally for Demo, Quick, Tournament, Training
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
        // Gentle fireworks in demo
        this.spawnFireworks(this.matchState.ball.x, 2, this.matchState.ball.z);
        this.crowdExcitement = 1;
      }
      if (this.isDemoMode && this.matchState.phase === 'finished') {
        this.matchState = createMatchState('quick', this.currentTheme === 'closed_dome', 120, this.homeSetup, this.awaySetup);
        this.matchState.phase = 'playing';
      }
      if (!this.isDemoMode && this.matchState.phase === 'finished' && !this.finishReported) {
        this.finishReported = true;
        this.callbacks.onMatchFinished(this.matchState);
      }
    }

    // Update fighter 3D rigs
    if (this.fighters) {
      updateFighterRig(this.fighters[0], this.matchState.fighters[0], dt);
      updateFighterRig(this.fighters[1], this.matchState.fighters[1], dt);
    }

    // Update ball mesh, spin, shadow, and super-charged aura
    const b = this.matchState.ball;
    this.ballMesh.position.set(b.x, b.y, b.z);
    this.ballMesh.rotation.z -= b.vx * dt * 2.2;
    this.ballMesh.rotation.x += b.vz * dt * 2.2;
    this.ballShadow.position.set(b.x, 0.025, b.z);
    const shScale = Math.max(0.45, 1 - b.y * 0.14);
    this.ballShadow.scale.set(shScale, shScale, 1);

    const glowMat = this.superBallGlow.material as THREE.MeshBasicMaterial;
    if (b.superCharged) {
      glowMat.opacity = 0.65 + Math.sin(elapsed * 22) * 0.25;
      if (Math.random() < 0.6) {
        this.spawnBurst(b.x, b.y, b.z, 0xf59e0b, 1, 2.2);
      }
    } else {
      glowMat.opacity = 0;
    }

    // Training bullseye ring
    if (this.trainingRing.visible) {
      this.trainingRing.position.set(
        this.matchState.trainingTargetPos.x,
        1.55 + Math.sin(elapsed * 3) * 0.25,
        this.matchState.trainingTargetPos.z
      );
      this.trainingRing.rotation.x = elapsed * 1.4;
    }

    // Animate stadium crowd bounce & corner flags
    if (this.stadium) {
      this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.38);
      const count = this.stadium.crowdBaseMatrices.length;
      const bounceAmp = 0.08 + this.crowdExcitement * 0.48;
      for (let i = 0; i < count; i++) {
        const yOff = Math.abs(Math.sin(elapsed * (2.6 + this.crowdExcitement * 6) + this.stadium.crowdPhases[i])) * bounceAmp;
        _m4Offset.makeTranslation(0, yOff, 0);
        _m4.copy(this.stadium.crowdBaseMatrices[i]).multiply(_m4Offset);
        this.stadium.crowdMesh.setMatrixAt(i, _m4);
      }
      this.stadium.crowdMesh.instanceMatrix.needsUpdate = true;

      this.stadium.flags.forEach((flag, idx) => {
        flag.rotation.y = Math.sin(elapsed * 4.5 + idx) * 0.26;
      });
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const s = p.life / p.maxLife;
      p.mesh.scale.setScalar(s);
    }

    // Smooth cinematic / gameplay camera update
    this.updateCamera(dt, elapsed);

    // Push throttled HUD snapshot to React overlay (~15 Hz)
    this.hudAccumulator += dt;
    if (!this.isDemoMode && this.hudAccumulator >= 0.066) {
      this.hudAccumulator = 0;
      this.callbacks.onHudUpdate(this.matchState);
    }
  }

  private updateCamera(dt: number, elapsed: number) {
    const b = this.matchState.ball;
    const localF = this.matchState.fighters[this.localSlot];

    if (this.isDemoMode) {
      // Sweeping broadcast hero orbit behind the live stadium duel
      const radius = 26;
      const angle = Math.sin(elapsed * 0.22) * 0.65;
      _v3.set(Math.sin(angle) * radius * 0.65, 11.5 + Math.sin(elapsed * 0.35) * 1.4, Math.cos(angle) * radius);
      _v3Target.set(b.x * 0.35, 1.4, b.z * 0.25);
    } else if (this.currentCameraMode === 'chase') {
      const dir = this.localSlot === 0 ? -1 : 1;
      _v3.set(localF.x + dir * 10.5, 6.2, localF.z * 0.65 + 7.5);
      _v3Target.set(b.x * 0.6 + localF.x * 0.4, 1.1, b.z * 0.6 + localF.z * 0.4);
    } else if (this.currentCameraMode === 'tactical') {
      _v3.set(b.x * 0.38, 25, 17);
      _v3Target.set(b.x * 0.38, 0, b.z * 0.25);
    } else if (this.currentCameraMode === 'dynamic') {
      const focusX = localF.x * 0.45 + b.x * 0.55;
      const focusZ = localF.z * 0.4 + b.z * 0.6;
      _v3.set(focusX * 0.72, 10.8, 17.5 + focusZ * 0.25);
      _v3Target.set(focusX * 0.88, 1.0, focusZ * 0.55);
    } else {
      // Broadcast TV camera (crisp full-pitch sightlines for mobile & desktop)
      _v3.set(b.x * 0.48, 13.8, 22.8);
      _v3Target.set(b.x * 0.56, 0.8, b.z * 0.28);
    }

    // Subtle impact screen shake on tackles/goals/specials
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      _v3.x += (Math.random() - 0.5) * this.shakeIntensity;
      _v3.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    const damp = 1 - Math.exp(-5.5 * dt);
    this.camera.position.lerp(_v3, damp);
    this.camera.lookAt(_v3Target);

    // Subtle FOV widen while dashing or during super-charged shot
    const targetFov = localF.dashTimer > 0 || b.superCharged ? 50 : 46;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * damp;
      this.camera.updateProjectionMatrix();
    }
  }

  private handleEvents(events: MatchEvent[]) {
    for (const ev of events) {
      switch (ev.type) {
        case 'kick':
          this.sound.playKick(ev.intensity || 0.6);
          this.spawnBurst(ev.x || 0, ev.y || 0.4, ev.z || 0, 0xf8fafc, 5, 4);
          break;
        case 'power_shot':
          this.sound.playPowerShot();
          this.triggerShake(0.18, 0.35);
          this.spawnBurst(ev.x || 0, ev.y || 0.5, ev.z || 0, 0xf59e0b, 12, 7);
          break;
        case 'pass':
          this.sound.playKick(0.35);
          break;
        case 'tackle_hit':
          this.sound.playTackleHit(ev.intensity || 1);
          this.triggerShake(0.26, 0.55);
          this.spawnBurst(ev.x || 0, ev.y || 0.9, ev.z || 0, 0xfacc15, 14, 7.5);
          this.crowdExcitement = Math.max(this.crowdExcitement, 0.55);
          if (ev.slot !== undefined) this.callbacks.onBannerEvent('takedown', ev.slot);
          break;
        case 'special':
          this.sound.playSpecial();
          this.triggerShake(0.38, 0.72);
          this.spawnBurst(ev.x || 0, ev.y || 1.0, ev.z || 0, 0xf59e0b, 26, 11);
          this.crowdExcitement = Math.max(this.crowdExcitement, 0.75);
          if (ev.slot !== undefined) this.callbacks.onBannerEvent('special', ev.slot);
          break;
        case 'goal':
          this.sound.playGoalCheer();
          this.triggerShake(0.45, 0.65);
          this.spawnFireworks(ev.x || 0, 2.2, ev.z || 0);
          this.crowdExcitement = 1.0;
          if (ev.slot !== undefined) this.callbacks.onBannerEvent('goal', ev.slot);
          break;
        case 'post':
          this.sound.playPostClang();
          this.spawnBurst(ev.x || 0, ev.y || 2, ev.z || 0, 0xe2e8f0, 8, 5);
          break;
        case 'whistle':
          this.sound.playWhistle();
          break;
        case 'jump':
          this.sound.playJump();
          break;
        case 'dash':
          this.sound.playDash();
          this.spawnBurst(ev.x || 0, 0.2, ev.z || 0, 0x86efac, 4, 3);
          break;
        default:
          break;
      }
    }
  }

  private triggerShake(duration: number, intensity: number) {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, speed: number) {
    if (this.particles.length > 140) return;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 2 + Math.random() * speed * 0.9,
        vz: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  }

  private spawnFireworks(x: number, y: number, z: number) {
    const colors = [0xf59e0b, 0xef4444, 0x38bdf8, 0x22c55e, 0xfef08a];
    colors.forEach((c) => {
      this.spawnBurst(x, y, z, c, 8, 9.5);
    });
  }

  public dispose() {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.contextRestoredHandler);
    this.stadium?.dispose();
    this.sound.dispose();
    this.particleGeo.dispose();
    this.ballMat.map?.dispose();
    this.ballMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

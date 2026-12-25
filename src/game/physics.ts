import {
  BallState,
  CelebrationStyle,
  FighterState,
  GameMode,
  InputState,
  MatchEvent,
  MatchState,
  PITCH_CONFIG,
  PlayerDefinition,
  ProjectileState,
  WeaponId,
} from './types';

export const WEAPON_COOLDOWNS: Record<WeaponId, number> = {
  gloves: 2.2,
  bat: 3.2,
  net: 4.0,
  shield: 6.0,
  hammer: 4.5,
  bolt: 3.8,
};

let nextProjectileId = 1;

// Side-view physics tuning: movement strictly on X (forward/back) + Y (jump/gravity).
const SIDE_GRAVITY = 24;
const JUMP_VELOCITY = 12.2;
const CROSSBAR_HEIGHT = 4.6;
const ROOF_HEIGHT = 11.5;
const FIGHTER_WIDTH_HALF = 0.65;
const FIGHTER_HEIGHT = 2.65;

export interface FighterSetup {
  id: string;
  name: string;
  def: PlayerDefinition;
  primaryColor?: string;
  bootColor?: string;
  celebration?: CelebrationStyle;
  weaponId?: WeaponId;
}

export function emptyInput(): InputState {
  return {
    moveX: 0,
    moveZ: 0,
    shoot: false,
    pass: false,
    jump: false,
    tackle: false,
    dash: false,
    special: false,
    weapon: false,
    lob: false,
  };
}

function makeFighter(slot: 0 | 1, setup: FighterSetup): FighterState {
  const startX = slot === 0 ? -7.5 : 7.5;
  return {
    id: setup.id,
    slot,
    name: setup.name,
    playerId: setup.def.id,
    primaryColor: setup.primaryColor && setup.primaryColor !== 'default' ? setup.primaryColor : setup.def.primaryColor,
    secondaryColor: setup.def.secondaryColor,
    bootColor: setup.bootColor || '#111827',
    celebration: setup.celebration || 'roar',
    jerseyNumber: setup.def.jerseyNumber,
    x: startX,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: slot === 0 ? 0 : Math.PI, // 0 = Right (+X), PI = Left (-X)
    energy: 35,
    stamina: 100,
    action: 'idle',
    actionTimer: 0,
    stunTimer: 0,
    dashTimer: 0,
    kickCooldown: 0,
    tackleCooldown: 0,
    weaponId: setup.weaponId || 'gloves',
    weaponCooldown: 0,
    weaponMaxCooldown: WEAPON_COOLDOWNS[setup.weaponId || 'gloves'] || 3.0,
    shieldTimer: 0,
    slowTimer: 0,
    hasBall: false,
    stats: {
      speed: setup.def.speed,
      strength: setup.def.strength,
      shooting: setup.def.shooting,
      dribbling: setup.def.dribbling,
    },
    takedowns: 0,
    goals: 0,
  };
}

export function createMatchState(
  mode: GameMode,
  enclosed: boolean,
  durationSec: number,
  home: FighterSetup,
  away: FighterSetup
): MatchState {
  return {
    phase: mode === 'training' ? 'playing' : 'countdown',
    mode,
    enclosed,
    timeRemaining: mode === 'training' ? 999 : durationSec,
    durationSec,
    countdownTimer: mode === 'training' ? 0 : 2.6,
    goalTimer: 0,
    lastScorerSlot: null,
    winnerSlot: null,
    score: [0, 0],
    ball: createFreshBall(),
    fighters: [makeFighter(0, home), makeFighter(1, away)],
    projectiles: [],
    events: [],
    trainingTargetHits: 0,
    trainingTargetPos: { x: PITCH_CONFIG.halfLength - 0.8, z: 2.3 }, // z stores Y height for target in 2D side-view
    disconnectedSlot: null,
    reconnectDeadline: 0,
  };
}

export function createFreshBall(): BallState {
  return {
    x: 0,
    y: 2.8,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinX: 0,
    spinZ: 0,
    ownerSlot: null,
    lastTouchSlot: null,
    superCharged: false,
    superTimer: 0,
  };
}

export function resetKickoffPositions(state: MatchState) {
  const [f0, f1] = state.fighters;
  f0.x = -7.5;
  f0.y = 0;
  f0.z = 0;
  f0.vx = 0;
  f0.vy = 0;
  f0.vz = 0;
  f0.facing = 0;
  f0.action = 'idle';
  f0.actionTimer = 0;
  f0.stunTimer = 0;
  f0.shieldTimer = 0;
  f0.slowTimer = 0;
  f0.weaponCooldown = Math.min(f0.weaponCooldown, 0.5);
  f0.hasBall = false;
  f0.stamina = 100;

  f1.x = state.mode === 'training' ? 11.5 : 7.5;
  f1.y = 0;
  f1.z = 0;
  f1.vx = 0;
  f1.vy = 0;
  f1.vz = 0;
  f1.facing = Math.PI;
  f1.action = 'idle';
  f1.actionTimer = 0;
  f1.stunTimer = 0;
  f1.shieldTimer = 0;
  f1.slowTimer = 0;
  f1.weaponCooldown = Math.min(f1.weaponCooldown, 0.5);
  f1.hasBall = false;
  f1.stamina = 100;

  state.projectiles = [];
  state.ball = createFreshBall();
  if (state.mode === 'training') {
    state.ball.x = -3;
    state.ball.y = 1.6;
  }
}

function fighterDir(f: FighterState): 1 | -1 {
  return Math.cos(f.facing) >= 0 ? 1 : -1;
}

function releaseBall(ball: BallState) {
  ball.ownerSlot = null;
}

export function stepMatchPhysics(
  state: MatchState,
  inputs: [InputState, InputState],
  dtRaw: number
): MatchEvent[] {
  const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
  const events: MatchEvent[] = [];
  state.events = events;

  if (state.phase === 'paused' || state.phase === 'finished') {
    return events;
  }

  // Countdown phase
  if (state.phase === 'countdown') {
    state.countdownTimer -= dt;
    for (const f of state.fighters) {
      f.action = 'idle';
      f.z = 0;
    }
    if (state.countdownTimer <= 0) {
      state.phase = 'playing';
      events.push({ type: 'whistle' });
    }
    return events;
  }

  // Goal celebration phase
  if (state.phase === 'goal') {
    state.goalTimer -= dt;
    for (const f of state.fighters) {
      if (state.lastScorerSlot === f.slot) {
        f.action = 'celebrate';
        f.actionTimer += dt;
        // Little celebratory hop!
        if (f.y <= 0.01) {
          f.vy = 6.2;
        }
      } else {
        f.action = 'idle';
      }
      if (f.y > 0 || f.vy !== 0) {
        f.vy -= SIDE_GRAVITY * dt;
        f.y += f.vy * dt;
        if (f.y <= 0) {
          f.y = 0;
          f.vy = 0;
        }
      }
    }
    stepBallFreePhysics(state, dt, events, false);
    if (state.goalTimer <= 0) {
      resetKickoffPositions(state);
      if (state.mode === 'training') {
        state.phase = 'playing';
      } else if (state.timeRemaining <= 0 && state.score[0] !== state.score[1]) {
        finishMatch(state, events);
      } else {
        state.phase = 'countdown';
        state.countdownTimer = 1.6;
      }
    }
    return events;
  }

  // Active play clock
  if (state.mode !== 'training') {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
    if (state.timeRemaining <= 0 && state.score[0] !== state.score[1]) {
      finishMatch(state, events);
      return events;
    }
  }

  // Step both fighters strictly along X (forward/back) + Y (jump)
  for (let i = 0; i < 2; i++) {
    const slot = i as 0 | 1;
    const f = state.fighters[slot];
    const opp = state.fighters[slot === 0 ? 1 : 0];
    const inp = inputs[slot];
    stepFighter(state, f, opp, inp, dt, events);
  }

  // Horizontal & vertical fighter collision + sports-wrestling takedown
  resolveFighterCollision(state, events);

  // Side-view weapon projectiles (Frost Net & Bolt Staff)
  stepProjectiles(state, dt, events);

  // Ball ownership, dribbling & 2D gravity physics
  stepBall(state, dt, events);

  // Goals & training bullseye
  checkGoals(state, events);

  return events;
}

function finishMatch(state: MatchState, events: MatchEvent[]) {
  state.phase = 'finished';
  if (state.score[0] > state.score[1]) state.winnerSlot = 0;
  else if (state.score[1] > state.score[0]) state.winnerSlot = 1;
  else state.winnerSlot = 'draw';
  events.push({ type: 'whistle' });
}

function stepFighter(
  state: MatchState,
  f: FighterState,
  opp: FighterState,
  inp: InputState,
  dt: number,
  events: MatchEvent[]
) {
  const { halfLength } = PITCH_CONFIG;
  const ball = state.ball;

  // Enforce strict 2D side-view plane (no depth)
  f.z = 0;
  f.vz = 0;

  // Cooldowns & timers
  f.kickCooldown = Math.max(0, f.kickCooldown - dt);
  f.tackleCooldown = Math.max(0, f.tackleCooldown - dt);
  f.weaponCooldown = Math.max(0, f.weaponCooldown - dt);
  f.shieldTimer = Math.max(0, f.shieldTimer - dt);
  f.slowTimer = Math.max(0, f.slowTimer - dt);
  f.dashTimer = Math.max(0, f.dashTimer - dt);
  f.energy = Math.min(100, f.energy + dt * 3.8);
  if (f.actionTimer > 0) f.actionTimer = Math.max(0, f.actionTimer - dt);

  // Knockdown / stun state
  if (f.stunTimer > 0) {
    f.stunTimer = Math.max(0, f.stunTimer - dt);
    f.action = 'knockdown';
    f.vx *= Math.exp(-4.2 * dt);
    f.x += f.vx * dt;
    if (f.y > 0 || f.vy !== 0) {
      f.vy -= SIDE_GRAVITY * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
      }
    }
    f.x = Math.max(-halfLength + FIGHTER_WIDTH_HALF, Math.min(halfLength - FIGHTER_WIDTH_HALF, f.x));
    if (f.stunTimer <= 0) f.action = 'idle';
    return;
  }

  // Forward / Backward input ONLY
  const mx = Math.max(-1, Math.min(1, inp.moveX));
  const moving = Math.abs(mx) > 0.08;

  const baseMaxSpeed = 7.4 + (f.stats.speed / 100) * 3.0;
  const dribbleFactor = f.hasBall ? 0.92 + (f.stats.dribbling / 100) * 0.06 : 1;

  // Dash boost
  let dashMultiplier = 1;
  if (inp.dash && f.stamina > 8 && moving) {
    if (f.dashTimer <= 0) {
      events.push({ type: 'dash', slot: f.slot, x: f.x, y: f.y + 0.4, z: 0 });
    }
    f.dashTimer = 0.14;
    f.stamina = Math.max(0, f.stamina - dt * 36);
    dashMultiplier = 1.45;
  } else {
    f.stamina = Math.min(100, f.stamina + dt * 22);
  }

  const slowFactor = f.slowTimer > 0 ? 0.42 : 1;
  const shieldBoost = f.shieldTimer > 0 ? 1.18 : 1;
  const targetVx = mx * baseMaxSpeed * dribbleFactor * dashMultiplier * slowFactor * shieldBoost;

  if (f.action === 'tackle' && f.actionTimer > 0.12) {
    f.vx *= Math.exp(-1.5 * dt);
  } else if (f.action === 'special' && f.actionTimer > 0.2) {
    f.vx *= Math.exp(-2.2 * dt);
  } else {
    const accel = f.y > 0.05 ? 10 : 20;
    f.vx += (targetVx - f.vx) * Math.min(1, accel * dt);
  }

  // Snap facing strictly Right (0) or Left (PI)
  if (moving && f.action !== 'tackle' && f.action !== 'special') {
    f.facing = mx > 0 ? 0 : Math.PI;
  }

  const dir = fighterDir(f);

  // Jump (allows headers, dodging tackles & leaping over projectiles!)
  if (inp.jump && f.y <= 0.02 && f.action !== 'tackle') {
    f.vy = JUMP_VELOCITY;
    f.action = 'jump';
    f.actionTimer = 0.42;
    events.push({ type: 'jump', slot: f.slot, x: f.x, y: 0.1, z: 0 });
  }

  // Special Move (100% Energy!)
  if (inp.special && f.energy >= 100 && f.action !== 'knockdown') {
    f.energy = 0;
    f.action = 'special';
    f.actionTimer = 0.55;
    const attackDir = f.slot === 0 ? 1 : -1;
    const ballDist = Math.hypot(f.x - ball.x, f.y + 1.0 - ball.y);

    if (f.hasBall || ballDist < 2.9) {
      // Meteor Strike Shot straight into opponent goal!
      releaseBall(ball);
      f.hasBall = false;
      const power = 26 + (f.stats.shooting / 100) * 7;
      ball.vx = attackDir * power;
      ball.vy = 5.4;
      ball.spinZ = attackDir * 12;
      ball.lastTouchSlot = f.slot;
      ball.superCharged = true;
      ball.superTimer = 2.0;
      f.vx = attackDir * 6;
    } else {
      const oppDir = opp.x >= f.x ? 1 : -1;
      f.vx = oppDir * 17;
      f.facing = oppDir === 1 ? 0 : Math.PI;
    }

    // Shockwave push on nearby opponent
    if (Math.abs(f.x - opp.x) < 5.0 && Math.abs(f.y - opp.y) < 3.2 && opp.shieldTimer <= 0) {
      const pushDir = opp.x >= f.x ? 1 : -1;
      opp.vx = pushDir * 13;
      opp.vy = 6.8;
      opp.stunTimer = 1.15;
      opp.action = 'knockdown';
      opp.hasBall = false;
      if (ball.ownerSlot === opp.slot) releaseBall(ball);
      f.takedowns += 1;
    }

    events.push({ type: 'special', slot: f.slot, x: f.x, y: f.y + 1.2, z: 0, intensity: 1.0 });
  }

  // Shoot (ground rocket or jumping header/volley!)
  if (inp.shoot && f.kickCooldown <= 0 && f.action !== 'tackle' && f.action !== 'special') {
    const dx = Math.abs(f.x - ball.x);
    const dy = Math.abs(f.y + 1.1 - ball.y);
    if (f.hasBall || (dx < 2.55 && dy < 2.15)) {
      f.kickCooldown = 0.3;
      f.action = 'kick';
      f.actionTimer = 0.3;
      releaseBall(ball);
      f.hasBall = false;

      const isVolley = f.y > 0.35;
      const speedBonus = f.dashTimer > 0 ? 4.2 : 0;
      const power = 17.5 + (f.stats.shooting / 100) * 7.5 + speedBonus + (isVolley ? 3.2 : 0);

      ball.vx = dir * power;
      ball.vy = isVolley ? 4.4 : 6.4 + Math.random() * 1.4;
      ball.spinZ = dir * 5;
      ball.lastTouchSlot = f.slot;
      ball.superCharged = power > 24.5;
      ball.superTimer = ball.superCharged ? 1.1 : 0;

      f.energy = Math.min(100, f.energy + 10);
      events.push({
        type: power > 22 ? 'power_shot' : 'kick',
        slot: f.slot,
        x: ball.x,
        y: ball.y,
        z: 0,
        intensity: Math.min(1, power / 27),
      });
    } else {
      f.kickCooldown = 0.24;
      f.action = 'kick';
      f.actionTimer = 0.22;
    }
  }

  // Pass / Low Chip forward or backward
  if (inp.pass && f.kickCooldown <= 0 && f.action !== 'tackle' && f.action !== 'special') {
    const dx = Math.abs(f.x - ball.x);
    const dy = Math.abs(f.y + 0.9 - ball.y);
    if (f.hasBall || (dx < 2.4 && dy < 1.9)) {
      f.kickCooldown = 0.26;
      f.action = 'kick';
      f.actionTimer = 0.22;
      releaseBall(ball);
      f.hasBall = false;
      ball.vx = dir * (12.5 + (f.stats.dribbling / 100) * 3.0);
      ball.vy = 2.8;
      ball.lastTouchSlot = f.slot;
      f.energy = Math.min(100, f.energy + 6);
      events.push({ type: 'pass', slot: f.slot, x: ball.x, y: ball.y, z: 0 });
    }
  }

  // High Lob Shot (arcs sharply up over the rival toward the goal!)
  if (inp.lob && f.kickCooldown <= 0 && f.action !== 'tackle' && f.action !== 'special') {
    const dx = Math.abs(f.x - ball.x);
    const dy = Math.abs(f.y + 1.0 - ball.y);
    if (f.hasBall || (dx < 2.55 && dy < 2.15)) {
      f.kickCooldown = 0.34;
      f.action = 'kick';
      f.actionTimer = 0.32;
      releaseBall(ball);
      f.hasBall = false;

      const speedBonus = f.dashTimer > 0 ? 2.5 : 0;
      const vxPower = 13.5 + (f.stats.shooting / 100) * 5.5 + speedBonus;
      ball.vx = dir * vxPower;
      ball.vy = 14.2 + (f.stats.shooting / 100) * 1.4;
      ball.spinZ = dir * 3.5;
      ball.lastTouchSlot = f.slot;
      ball.superCharged = true;
      ball.superTimer = 0.75;

      f.energy = Math.min(100, f.energy + 10);
      events.push({
        type: 'power_shot',
        slot: f.slot,
        x: ball.x,
        y: ball.y,
        z: 0,
        intensity: 0.9,
      });
    } else {
      f.kickCooldown = 0.24;
      f.action = 'kick';
      f.actionTimer = 0.22;
    }
  }

  // Tackle (Forward/Back horizontal wrestling lunge!)
  if (inp.tackle && f.tackleCooldown <= 0 && f.y <= 0.2 && f.action !== 'special') {
    f.tackleCooldown = 0.92;
    f.action = 'tackle';
    f.actionTimer = 0.42;
    let lungeDir = dir;
    if (Math.abs(opp.x - f.x) < 5.0 && opp.stunTimer <= 0) {
      lungeDir = opp.x >= f.x ? 1 : -1;
      f.facing = lungeDir === 1 ? 0 : Math.PI;
    }
    const lungeSpeed = 14.5 + (f.stats.strength / 100) * 3.8;
    f.vx = lungeDir * lungeSpeed;
    if (f.hasBall) {
      releaseBall(ball);
      f.hasBall = false;
    }
  }

  // In-Match Sports Combat Weapon (F / R / سلاح button)
  if (inp.weapon && f.weaponCooldown <= 0 && f.action !== 'special') {
    const wId: WeaponId = f.weaponId || 'gloves';
    const maxCd = WEAPON_COOLDOWNS[wId] || 3.0;
    f.weaponCooldown = maxCd;
    f.weaponMaxCooldown = maxCd;
    f.action = 'weapon';
    f.actionTimer = 0.34;
    const oppDx = Math.abs(opp.x - f.x);
    const oppDy = Math.abs(opp.y - f.y);
    const bDx = Math.abs(ball.x - f.x);
    const bDy = Math.abs(ball.y - (f.y + 1.0));

    events.push({ type: 'weapon_use', slot: f.slot, weaponId: wId, x: f.x, y: f.y + 1.2, z: 0 });

    if (wId === 'gloves') {
      if (oppDx < 3.4 && oppDy < 2.2) {
        const pushDir = opp.x >= f.x ? 1 : -1;
        if (opp.shieldTimer <= 0) {
          opp.vx = pushDir * 11;
          opp.vy = 4.5;
          opp.stunTimer = Math.max(opp.stunTimer, 10.0);
          opp.action = 'knockdown';
          opp.hasBall = false;
          if (ball.ownerSlot === opp.slot) {
            ball.ownerSlot = f.slot;
            f.hasBall = true;
            ball.lastTouchSlot = f.slot;
          }
          f.takedowns += 1;
          events.push({ type: 'weapon_hit', slot: f.slot, weaponId: wId, x: opp.x, y: opp.y + 1.2, z: 0, intensity: 0.8 });
        }
      }
      f.vx += dir * 5;
    } else if (wId === 'bat') {
      if (oppDx < 4.4 && oppDy < 2.5 && opp.shieldTimer <= 0) {
        const pushDir = opp.x >= f.x ? 1 : -1;
        opp.vx = pushDir * 13.5;
        opp.vy = 6.0;
        opp.stunTimer = Math.max(opp.stunTimer, 10.0);
        opp.action = 'knockdown';
        opp.hasBall = false;
        if (ball.ownerSlot === opp.slot) releaseBall(ball);
        f.takedowns += 1;
        events.push({ type: 'weapon_hit', slot: f.slot, weaponId: wId, x: opp.x, y: opp.y + 1.2, z: 0, intensity: 1.0 });
      }
      if (f.hasBall || (bDx < 3.8 && bDy < 2.5)) {
        releaseBall(ball);
        f.hasBall = false;
        ball.vx = dir * 23.5;
        ball.vy = 6.5;
        ball.superCharged = true;
        ball.superTimer = 0.9;
        ball.lastTouchSlot = f.slot;
      }
    } else if (wId === 'hammer') {
      if (oppDx < 4.9 && oppDy < 2.8 && opp.shieldTimer <= 0) {
        const pushDir = opp.x >= f.x ? 1 : -1;
        opp.vx = pushDir * 15;
        opp.vy = 8.2;
        opp.stunTimer = Math.max(opp.stunTimer, 10.0);
        opp.action = 'knockdown';
        opp.hasBall = false;
        if (ball.ownerSlot === opp.slot) releaseBall(ball);
        f.takedowns += 1;
        events.push({ type: 'weapon_hit', slot: f.slot, weaponId: wId, x: opp.x, y: opp.y + 1.3, z: 0, intensity: 1.1 });
      }
      if (bDx < 4.6 && bDy < 3.0) {
        const bDir = ball.x >= f.x ? 1 : -1;
        releaseBall(ball);
        f.hasBall = false;
        ball.vx = bDir * 19;
        ball.vy = 7.4;
        ball.lastTouchSlot = f.slot;
      }
    } else if (wId === 'shield') {
      f.shieldTimer = 3.2;
    } else if (wId === 'net' || wId === 'bolt') {
      // Projectile flies strictly along X at chest height (z field stores Y height!)
      const projSpeed = wId === 'bolt' ? 23 : 16.5;
      const proj: ProjectileState = {
        id: nextProjectileId++,
        kind: wId,
        ownerSlot: f.slot,
        x: f.x + dir * 1.15,
        z: f.y + 1.25, // Y height in 2D side-view!
        vx: dir * projSpeed,
        vz: 0,
        life: wId === 'bolt' ? 1.55 : 1.9,
      };
      state.projectiles.push(proj);
    }
    f.energy = Math.min(100, f.energy + 8);
  }

  // Integrate X position & vertical gravity Y
  f.x += f.vx * dt;
  if (f.y > 0 || f.vy !== 0) {
    f.vy -= SIDE_GRAVITY * dt;
    f.y += f.vy * dt;
    if (f.y <= 0) {
      f.y = 0;
      f.vy = 0;
    }
  }

  // Keep inside left/right pitch walls
  f.x = Math.max(-halfLength + FIGHTER_WIDTH_HALF, Math.min(halfLength - FIGHTER_WIDTH_HALF, f.x));

  // Action animation state
  if (f.actionTimer <= 0 && f.stunTimer <= 0) {
    if (f.y > 0.1) f.action = 'jump';
    else if (Math.abs(f.vx) > 0.6) f.action = 'run';
    else f.action = 'idle';
  }
}

function resolveFighterCollision(state: MatchState, events: MatchEvent[]) {
  const [f0, f1] = state.fighters;
  const dx = f1.x - f0.x;
  const absX = Math.abs(dx);
  const absY = Math.abs(f0.y - f1.y);
  const minDist = FIGHTER_WIDTH_HALF * 2.05;

  // Players can cleanly leap over each other!
  if (absX < minDist && absY < 1.85) {
    const nx = dx >= 0 ? 1 : -1;
    const overlap = minDist - absX;
    f0.x -= nx * overlap * 0.5;
    f1.x += nx * overlap * 0.5;

    const f0Tackling = (f0.action === 'tackle' && f0.actionTimer > 0.06) || f0.action === 'special';
    const f1Tackling = (f1.action === 'tackle' && f1.actionTimer > 0.06) || f1.action === 'special';

    if (f0Tackling && f1.stunTimer <= 0 && !f1Tackling) {
      applyTakedown(state, f0, f1, nx, events);
    } else if (f1Tackling && f0.stunTimer <= 0 && !f0Tackling) {
      applyTakedown(state, f1, f0, -nx, events);
    } else if (f0Tackling && f1Tackling) {
      f0.vx = -nx * 7.5;
      f1.vx = nx * 7.5;
      f0.vy = 3.2;
      f1.vy = 3.2;
      f0.energy = Math.min(100, f0.energy + 8);
      f1.energy = Math.min(100, f1.energy + 8);
      events.push({ type: 'tackle_hit', x: (f0.x + f1.x) * 0.5, y: 1.0, z: 0, intensity: 0.7 });
    } else {
      const push = 2.8;
      const w0 = f0.stats.strength / (f0.stats.strength + f1.stats.strength);
      f0.vx -= nx * push * (1 - w0);
      f1.vx += nx * push * w0;
    }
  }
}

function applyTakedown(
  state: MatchState,
  attacker: FighterState,
  victim: FighterState,
  nx: number,
  events: MatchEvent[]
) {
  if (victim.shieldTimer > 0) {
    attacker.vx = -nx * 8.0;
    attacker.vy = 3.5;
    events.push({
      type: 'weapon_hit',
      slot: victim.slot,
      weaponId: 'shield',
      x: (attacker.x + victim.x) * 0.5,
      y: victim.y + 1.2,
      z: 0,
      intensity: 0.65,
    });
    return;
  }

  const powerRatio = 0.8 + (attacker.stats.strength / 100) * 0.45;
  victim.vx = nx * 9.8 * powerRatio;
  victim.vy = 6.2;
  victim.stunTimer = 0.95 + (attacker.stats.strength / 100) * 0.25;
  victim.action = 'knockdown';
  victim.hasBall = false;

  attacker.energy = Math.min(100, attacker.energy + 20);
  attacker.takedowns += 1;

  if (state.ball.ownerSlot === victim.slot) {
    state.ball.ownerSlot = attacker.slot;
    attacker.hasBall = true;
    state.ball.lastTouchSlot = attacker.slot;
  } else {
    const b = state.ball;
    if (Math.abs(victim.x - b.x) < 2.4 && Math.abs(victim.y - b.y) < 2.2) {
      b.vx = -nx * 4.0;
      b.vy = 4.2;
      b.lastTouchSlot = attacker.slot;
    }
  }

  events.push({
    type: 'tackle_hit',
    slot: attacker.slot,
    x: (attacker.x + victim.x) * 0.5,
    y: 1.1,
    z: 0,
    intensity: 1.0,
  });
}

function stepProjectiles(state: MatchState, dt: number, events: MatchEvent[]) {
  const { halfLength } = PITCH_CONFIG;
  if (!state.projectiles) state.projectiles = [];

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.life -= dt;
    p.x += p.vx * dt;

    if (p.life <= 0 || Math.abs(p.x) > halfLength + 2.0) {
      state.projectiles.splice(i, 1);
      continue;
    }

    const opp = state.fighters[p.ownerSlot === 0 ? 1 : 0];
    const owner = state.fighters[p.ownerSlot];
    const projY = p.z; // Y height stored in z
    const hitX = Math.abs(p.x - opp.x) < FIGHTER_WIDTH_HALF + 0.65;
    const hitY = projY >= opp.y - 0.1 && projY <= opp.y + FIGHTER_HEIGHT + 0.2;

    if (hitX && hitY) {
      state.projectiles.splice(i, 1);
      if (opp.shieldTimer > 0) {
        events.push({
          type: 'weapon_hit',
          slot: opp.slot,
          weaponId: 'shield',
          x: opp.x,
          y: opp.y + 1.2,
          z: 0,
          intensity: 0.6,
        });
        continue;
      }

      if (p.kind === 'net') {
        const dirX = Math.sign(p.vx || 1);
        opp.slowTimer = Math.max(opp.slowTimer, 10.0);
        opp.stunTimer = Math.max(opp.stunTimer, 10.0);
        opp.action = 'knockdown';
        opp.vx = dirX * 5.0;
        opp.vy = 3.5;
        opp.hasBall = false;
        if (state.ball.ownerSlot === opp.slot) {
          releaseBall(state.ball);
          state.ball.vx = dirX * 5.5;
          state.ball.vy = 4.2;
          state.ball.lastTouchSlot = owner.slot;
        }
        owner.takedowns += 1;
      } else {
        const dirX = Math.sign(p.vx || 1);
        opp.vx = dirX * 9.5;
        opp.vy = 5.0;
        opp.stunTimer = Math.max(opp.stunTimer, 10.0);
        opp.action = 'knockdown';
        opp.hasBall = false;
        if (state.ball.ownerSlot === opp.slot) {
          releaseBall(state.ball);
          state.ball.vx = dirX * 7.5;
          state.ball.vy = 5.2;
          state.ball.lastTouchSlot = owner.slot;
        }
        owner.takedowns += 1;
      }

      events.push({
        type: 'weapon_hit',
        slot: owner.slot,
        weaponId: p.kind,
        x: opp.x,
        y: opp.y + 1.2,
        z: 0,
        intensity: 1.0,
      });
    }
  }
}

function stepBall(state: MatchState, dt: number, events: MatchEvent[]) {
  const ball = state.ball;
  ball.z = 0;
  ball.vz = 0;

  if (ball.superTimer > 0) {
    ball.superTimer = Math.max(0, ball.superTimer - dt);
    if (ball.superTimer <= 0) ball.superCharged = false;
  }

  // Owned ball hugs the player's front cleat
  if (ball.ownerSlot !== null) {
    const owner = state.fighters[ball.ownerSlot];
    if (owner.stunTimer > 0) {
      releaseBall(ball);
      owner.hasBall = false;
    } else {
      const dir = fighterDir(owner);
      const lead = owner.dashTimer > 0 ? 1.15 : 0.95;
      const targetX = owner.x + dir * lead;
      const targetY = PITCH_CONFIG.ballRadius + owner.y * 0.85 + Math.abs(Math.sin(Date.now() * 0.012)) * (Math.abs(owner.vx) > 0.8 ? 0.14 : 0);
      ball.x += (targetX - ball.x) * Math.min(1, 22 * dt);
      ball.y += (targetY - ball.y) * Math.min(1, 20 * dt);
      ball.vx = owner.vx;
      ball.vy = 0;
      ball.lastTouchSlot = owner.slot;
      owner.hasBall = true;
      return;
    }
  }

  stepBallFreePhysics(state, dt, events, true);

  // Check pickups / head bounces
  for (const f of state.fighters) {
    f.hasBall = false;
    if (f.stunTimer > 0 || f.kickCooldown > 0.14 || f.action === 'special') continue;
    const dx = Math.abs(f.x - ball.x);
    const feetClose = ball.y >= f.y - 0.1 && ball.y <= f.y + 1.55;
    const headClose = ball.y > f.y + 1.55 && ball.y <= f.y + FIGHTER_HEIGHT + 0.45;
    const speed = Math.hypot(ball.vx, ball.vy);

    if (dx < 1.15 && feetClose) {
      if (speed < 19.5) {
        ball.ownerSlot = f.slot;
        ball.lastTouchSlot = f.slot;
        ball.superCharged = false;
        f.hasBall = true;
        break;
      } else {
        ball.vx *= -0.45;
        ball.vy = Math.max(ball.vy, 4.2);
        ball.lastTouchSlot = f.slot;
        events.push({ type: 'bounce', x: ball.x, y: ball.y, z: 0 });
      }
    } else if (dx < 0.95 && headClose) {
      // Fun arcade header bounce!
      const dir = fighterDir(f);
      ball.vx = dir * Math.max(9.5, Math.abs(ball.vx) * 0.7 + 4.5);
      ball.vy = Math.max(6.2, Math.abs(ball.vy) * 0.65 + 2.8);
      ball.lastTouchSlot = f.slot;
      f.energy = Math.min(100, f.energy + 6);
      events.push({ type: 'kick', slot: f.slot, x: ball.x, y: ball.y, z: 0, intensity: 0.55 });
    }
  }
}

function stepBallFreePhysics(
  state: MatchState,
  dt: number,
  events: MatchEvent[],
  checkPosts: boolean
) {
  const ball = state.ball;
  const { halfLength, goalDepth, ballRadius } = PITCH_CONFIG;

  ball.vy -= SIDE_GRAVITY * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z = 0;
  ball.vz = 0;

  const airDrag = Math.exp(-0.22 * dt);
  ball.vx *= airDrag;
  ball.spinZ *= Math.exp(-1.5 * dt);

  // Turf bounce
  if (ball.y < ballRadius) {
    ball.y = ballRadius;
    if (Math.abs(ball.vy) > 1.8) {
      ball.vy = -ball.vy * 0.72;
      events.push({ type: 'bounce', x: ball.x, y: ball.y, z: 0, intensity: Math.min(1, Math.abs(ball.vy) / 10) });
    } else {
      ball.vy = 0;
    }
    ball.vx *= Math.exp(-1.6 * dt);
  }

  // Ceiling / sky upper bounce so ball always stays in frame
  const ceiling = state.enclosed ? ROOF_HEIGHT - 1.2 : ROOF_HEIGHT;
  if (ball.y > ceiling - ballRadius) {
    ball.y = ceiling - ballRadius;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }

  // Crossbar bounce on left & right goals
  if (checkPosts) {
    for (const side of [-1, 1]) {
      const gx = side * halfLength;
      const dx = ball.x - gx;
      const dy = ball.y - CROSSBAR_HEIGHT;
      const dist = Math.hypot(dx, dy);
      if (dist < ballRadius + 0.22) {
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        ball.x = gx + nx * (ballRadius + 0.23);
        ball.y = CROSSBAR_HEIGHT + ny * (ballRadius + 0.23);
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx -= 1.78 * dot * nx;
        ball.vy -= 1.78 * dot * ny;
        events.push({ type: 'post', x: gx, y: CROSSBAR_HEIGHT, z: 0 });
      }
    }
  }

  const belowCrossbar = ball.y < CROSSBAR_HEIGHT - ballRadius * 0.3;
  if (!belowCrossbar) {
    // Bounce off upper arena walls above the crossbar so every high shot stays in play!
    if (ball.x < -halfLength + ballRadius) {
      ball.x = -halfLength + ballRadius;
      ball.vx = Math.abs(ball.vx) * 0.78;
      events.push({ type: 'bounce', x: ball.x, y: ball.y, z: 0 });
    } else if (ball.x > halfLength - ballRadius) {
      ball.x = halfLength - ballRadius;
      ball.vx = -Math.abs(ball.vx) * 0.78;
      events.push({ type: 'bounce', x: ball.x, y: ball.y, z: 0 });
    }
  } else {
    // Inside the net tunnel!
    const maxNetX = halfLength + goalDepth - ballRadius;
    if (ball.x < -maxNetX) {
      ball.x = -maxNetX;
      ball.vx = Math.abs(ball.vx) * 0.25;
    } else if (ball.x > maxNetX) {
      ball.x = maxNetX;
      ball.vx = -Math.abs(ball.vx) * 0.25;
    }
    if (Math.abs(ball.x) > halfLength) {
      ball.vx *= Math.exp(-3.5 * dt);
      if (ball.y > CROSSBAR_HEIGHT - ballRadius) {
        ball.y = CROSSBAR_HEIGHT - ballRadius;
        ball.vy = -Math.abs(ball.vy) * 0.3;
      }
    }
  }
}

function checkGoals(state: MatchState, events: MatchEvent[]) {
  const { halfLength } = PITCH_CONFIG;
  const ball = state.ball;

  if (ball.y < CROSSBAR_HEIGHT) {
    if (ball.x > halfLength + 0.35) {
      scoreGoal(state, 0, events);
    } else if (ball.x < -halfLength - 0.35 && state.mode !== 'training') {
      scoreGoal(state, 1, events);
    }
  }

  // Training target inside right goal (z holds target Y height)
  if (state.mode === 'training') {
    const t = state.trainingTargetPos;
    if (Math.hypot(ball.x - t.x, ball.y - t.z) < 1.65) {
      state.trainingTargetHits += 1;
      state.trainingTargetPos = {
        x: halfLength - 0.8,
        z: 1.0 + Math.random() * 2.8,
      };
      state.fighters[0].energy = Math.min(100, state.fighters[0].energy + 30);
      events.push({ type: 'goal', slot: 0, x: ball.x, y: ball.y, z: 0 });
    }
  }
}

function scoreGoal(state: MatchState, scorer: 0 | 1, events: MatchEvent[]) {
  if (state.phase === 'goal') return;
  state.score[scorer] += 1;
  state.fighters[scorer].goals += 1;
  state.fighters[scorer].energy = Math.min(100, state.fighters[scorer].energy + 25);
  state.lastScorerSlot = scorer;
  state.phase = 'goal';
  state.goalTimer = state.mode === 'training' ? 1.5 : 2.9;
  state.ball.ownerSlot = null;
  state.fighters[0].hasBall = false;
  state.fighters[1].hasBall = false;
  events.push({ type: 'goal', slot: scorer, x: state.ball.x, y: state.ball.y, z: 0 });
}

/**
 * Pure 2D Side-View AI (moves ONLY Forward/Back + Jump/Actions).
 */
export function computeAiInput(
  state: MatchState,
  slot: 0 | 1,
  difficulty: 'easy' | 'medium' | 'hard'
): InputState {
  const inp = emptyInput();
  if (state.phase !== 'playing') return inp;

  const f = state.fighters[slot];
  const opp = state.fighters[slot === 0 ? 1 : 0];
  const ball = state.ball;
  const attackDir = slot === 0 ? 1 : -1;
  const targetGoalX = attackDir * PITCH_CONFIG.halfLength;
  const ownGoalX = -targetGoalX;

  if (state.mode === 'training' && slot === 1) {
    const dx = 11.5 - f.x;
    inp.moveX = Math.max(-0.4, Math.min(0.4, dx * 0.35));
    if (ball.y > 2.6 && Math.abs(ball.x - f.x) < 3.0) inp.jump = true;
    return inp;
  }

  const reactGain = difficulty === 'easy' ? 0.42 : difficulty === 'medium' ? 0.65 : 0.85;
  const distOpp = Math.abs(f.x - opp.x);
  const distBallX = ball.x - f.x;

  // Dodge incoming projectile by jumping only on hard
  if (difficulty === 'hard' && state.projectiles?.some((p) => p.ownerSlot !== slot && Math.abs(p.x - f.x) < 3.4)) {
    inp.jump = true;
  }

  if (f.hasBall) {
    inp.moveX = attackDir * reactGain;
    const distToGoal = Math.abs(targetGoalX - f.x);

    if (distOpp < 3.2 && difficulty === 'hard') {
      inp.dash = true;
      if (Math.random() < 0.02) inp.jump = true;
    }

    if (f.energy >= 100 && distToGoal < 16 && difficulty === 'hard') {
      inp.special = true;
    } else if (distToGoal < (difficulty === 'easy' ? 9.5 : difficulty === 'medium' ? 12.0 : 15.0)) {
      if (difficulty === 'easy' ? Math.random() < 0.06 : Math.random() < 0.22) {
        inp.shoot = true;
      }
    }
  } else {
    let targetX = ball.x;
    if (opp.hasBall && Math.abs(ball.x - ownGoalX) < 10) {
      targetX = (ball.x + ownGoalX) * 0.56;
    }
    const dx = targetX - f.x;
    if (Math.abs(dx) > (difficulty === 'easy' ? 1.2 : 0.55)) {
      inp.moveX = Math.sign(dx) * reactGain;
    }
    if (Math.abs(distBallX) > 9.0 && difficulty === 'hard') {
      inp.dash = true;
    }
    // Jump to header high balls mainly on medium/hard
    if (
      difficulty !== 'easy' &&
      ball.y > 2.3 &&
      Math.abs(distBallX) < 2.2 &&
      f.y <= 0.05 &&
      Math.random() < (difficulty === 'hard' ? 0.45 : 0.12)
    ) {
      inp.jump = true;
    }
    const tackleChance = difficulty === 'easy' ? 0.004 : difficulty === 'medium' ? 0.018 : 0.045;
    if (distOpp < 3.2 && opp.stunTimer <= 0 && opp.y < 1.0 && Math.random() < tackleChance) {
      inp.tackle = true;
    }
    if (f.energy >= 100 && distOpp < 4.0 && difficulty === 'hard') {
      inp.special = true;
    }
    if (
      difficulty !== 'easy' &&
      f.weaponCooldown <= 0 &&
      distOpp < (f.weaponId === 'net' || f.weaponId === 'bolt' ? 10.5 : 3.6) &&
      Math.random() < (difficulty === 'hard' ? 0.025 : 0.01)
    ) {
      inp.weapon = true;
    }
  }

  return inp;
}

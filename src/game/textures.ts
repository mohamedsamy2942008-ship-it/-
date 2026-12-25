import * as THREE from 'three';
import { BallSkin, StadiumTheme } from './types';

function configureTexture(canvas: HTMLCanvasElement, maxAnisotropy: number, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp procedural pitch albedo texture with mowed grass stripes & official markings
 */
export function createPitchTexture(theme: StadiumTheme, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (theme === 'closed_dome') {
    // Sleek synthetic arena turf with luminous geometric center accents
    ctx.fillStyle = '#0d4f3d';
    ctx.fillRect(0, 0, w, h);
    const stripes = 14;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#0f5c47' : '#0b4737';
      ctx.fillRect(i * sw, 0, sw, h);
    }
  } else if (theme === 'championship') {
    // Rich emerald diagonal stripes
    ctx.fillStyle = '#1b6e33';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    for (let i = -20; i < 30; i++) {
      if (i % 2 === 0) {
        ctx.fillStyle = '#227e3b';
        ctx.beginPath();
        ctx.moveTo(i * 64, 0);
        ctx.lineTo(i * 64 + 64, 0);
        ctx.lineTo(i * 64 - 160 + 64, h);
        ctx.lineTo(i * 64 - 160, h);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  } else {
    // Pro Arena classic mowed stripes
    const stripes = 12;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1f7a38' : '#18672e';
      ctx.fillRect(i * sw, 0, sw, h);
    }
  }

  // Subtle turf blade grain noise
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp field lines
  const padX = 52;
  const padY = 44;
  const fw = w - padX * 2;
  const fh = h - padY * 2;

  ctx.strokeStyle = theme === 'closed_dome' ? 'rgba(125,249,255,0.78)' : 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 6;
  ctx.strokeRect(padX, padY, fw, fh);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(w / 2, padY);
  ctx.lineTo(w / 2, padY + fh);
  ctx.stroke();

  // Center circle & GOAL FIGHT ring emblem
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = theme === 'championship' ? 'rgba(245,158,11,0.16)' : 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 8, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes
  const boxW = 148;
  const boxH = 290;
  ctx.strokeRect(padX, (h - boxH) / 2, boxW, boxH);
  ctx.strokeRect(w - padX - boxW, (h - boxH) / 2, boxW, boxH);

  // 6-yard boxes
  const sixW = 58;
  const sixH = 140;
  ctx.strokeRect(padX, (h - sixH) / 2, sixW, sixH);
  ctx.strokeRect(w - padX - sixW, (h - sixH) / 2, sixW, sixH);

  // Penalty arcs
  ctx.beginPath();
  ctx.arc(padX + 108, h / 2, 60, -0.78, 0.78);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - padX - 108, h / 2, 60, Math.PI - 0.78, Math.PI + 0.78);
  ctx.stroke();

  // Corner arcs
  const cr = 20;
  ctx.beginPath(); ctx.arc(padX, padY, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(w - padX, padY, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(w - padX, h - padY, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(padX, h - padY, cr, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

  return configureTexture(canvas, maxAnisotropy, true);
}

/**
 * Generates soccer ball skin texture based on equipped shop ball
 */
export function createBallTexture(skin: BallSkin, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<BallSkin, { base: string; panel: string; seam: string }> = {
    classic: { base: '#f8fafc', panel: '#111827', seam: '#94a3b8' },
    gold: { base: '#f59e0b', panel: '#451a03', seam: '#fef08a' },
    lava: { base: '#18181b', panel: '#ea580c', seam: '#facc15' },
    cobalt: { base: '#e0f2fe', panel: '#0369a1', seam: '#38bdf8' },
    carbon: { base: '#1e293b', panel: '#0f172a', seam: '#f59e0b' },
  };
  const p = palettes[skin] || palettes.classic;

  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = p.seam;
  ctx.lineWidth = 4;

  // Draw bold hex/pentagon-style athletic pattern
  const drawPoly = (cx: number, cy: number, r: number, sides: number, rot: number) => {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = p.panel;
    ctx.fill();
    ctx.stroke();
  };

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const cx = col * 102 + (row % 2) * 51 + 26;
      const cy = row * 85 + 42;
      drawPoly(cx, cy, 24, 5, Math.PI / 10);
    }
  }

  return configureTexture(canvas, maxAnisotropy, true);
}

/**
 * Generates perimeter LED stadium advertising board texture
 */
export function createAdBoardTexture(text: string, theme: StadiumTheme, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  if (theme === 'championship') {
    grad.addColorStop(0, '#090d16');
    grad.addColorStop(0.5, '#78350f');
    grad.addColorStop(1, '#090d16');
  } else if (theme === 'closed_dome') {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#075985');
    grad.addColorStop(1, '#0f172a');
  } else {
    grad.addColorStop(0, '#0b1220');
    grad.addColorStop(0.5, '#991b1b');
    grad.addColorStop(1, '#0b1220');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, w, 6);
  ctx.fillRect(0, h - 6, w, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Barlow Condensed", "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w * 0.25, h / 2);
  ctx.fillText(text, w * 0.75, h / 2);

  return configureTexture(canvas, maxAnisotropy, true);
}

/**
 * Generates goal net mesh alpha texture
 */
export function createNetTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(241,245,249,0.88)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= s; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates soft contact shadow plane texture beneath players and ball
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.6)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Generates jersey front/back number texture
 */
export function createJerseyNumberTexture(bgHex: string, number: number): THREE.CanvasTexture {
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, s, s);

  // Subtle shoulder diagonal accent stripe
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(42, 0);
  ctx.lineTo(0, 56);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 66px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), s / 2, s / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

import React, { useRef, useState } from 'react';
import { ControlsConfig, InputState, Language } from '../game/types';
import { getT } from '../i18n/translations';

interface Props {
  lang: Language;
  config: ControlsConfig;
  energy: number;
  weaponCooldown?: number;
  weaponMaxCooldown?: number;
  onInputChange: (partial: Partial<InputState>) => void;
  editMode?: boolean;
  selectedKey?: keyof Omit<ControlsConfig, 'opacity' | 'alwaysShowTouch'>;
  onSelectKey?: (key: keyof Omit<ControlsConfig, 'opacity' | 'alwaysShowTouch'>) => void;
  onUpdateButton?: (
    key: keyof Omit<ControlsConfig, 'opacity' | 'alwaysShowTouch'>,
    delta: { x?: number; y?: number; scale?: number }
  ) => void;
}

type BtnKey = keyof Omit<ControlsConfig, 'opacity' | 'alwaysShowTouch'>;

export function MobileControls({
  lang,
  config,
  energy,
  weaponCooldown = 0,
  onInputChange,
  editMode = false,
  selectedKey,
  onSelectKey,
  onUpdateButton,
}: Props) {
  const t = getT(lang);
  const [knobX, setKnobX] = useState(0);
  const [activeBtns, setActiveBtns] = useState<Record<string, boolean>>({});
  const joyPointerId = useRef<number | null>(null);
  const joyCenterX = useRef(0);
  const dragState = useRef<{ key: BtnKey; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const updateJoy = (clientX: number) => {
    const maxR = 46;
    let dx = clientX - joyCenterX.current;
    if (dx > maxR) dx = maxR;
    if (dx < -maxR) dx = -maxR;
    setKnobX(dx);
    onInputChange({
      moveX: Number((dx / maxR).toFixed(3)),
      moveZ: 0,
    });
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (editMode) {
      onSelectKey?.('joystick');
      dragState.current = {
        key: 'joystick',
        startX: e.clientX,
        startY: e.clientY,
        origX: config.joystick.x,
        origY: config.joystick.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    joyPointerId.current = e.pointerId;
    joyCenterX.current = rect.left + rect.width / 2;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoy(e.clientX);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editMode && dragState.current?.key === 'joystick') {
      const dx = e.clientX - dragState.current.startX;
      const dy = e.clientY - dragState.current.startY;
      onUpdateButton?.('joystick', {
        x: Math.round(dragState.current.origX + dx),
        y: Math.round(dragState.current.origY + dy),
      });
      return;
    }
    if (joyPointerId.current === e.pointerId) {
      updateJoy(e.clientX);
    }
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editMode && dragState.current?.key === 'joystick') {
      dragState.current = null;
      return;
    }
    if (joyPointerId.current === e.pointerId) {
      joyPointerId.current = null;
      setKnobX(0);
      onInputChange({ moveX: 0, moveZ: 0 });
    }
  };

  const bindAction = (key: Exclude<BtnKey, 'joystick'>) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      if (editMode) {
        onSelectKey?.(key);
        dragState.current = {
          key,
          startX: e.clientX,
          startY: e.clientY,
          origX: config[key].x,
          origY: config[key].y,
        };
        return;
      }
      setActiveBtns((prev) => ({ ...prev, [key]: true }));
      onInputChange({ [key]: true } as Partial<InputState>);
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (editMode && dragState.current?.key === key) {
        const dx = e.clientX - dragState.current.startX;
        const dy = e.clientY - dragState.current.startY;
        onUpdateButton?.(key, {
          x: Math.round(dragState.current.origX + dx),
          y: Math.round(dragState.current.origY + dy),
        });
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (editMode && dragState.current?.key === key) {
        dragState.current = null;
        return;
      }
      setActiveBtns((prev) => ({ ...prev, [key]: false }));
      onInputChange({ [key]: false } as Partial<InputState>);
    },
    onPointerCancel: () => {
      if (editMode) {
        dragState.current = null;
        return;
      }
      setActiveBtns((prev) => ({ ...prev, [key]: false }));
      onInputChange({ [key]: false } as Partial<InputState>);
    },
  });

  const specialReady = energy >= 100;
  const weaponReady = weaponCooldown <= 0.05;

  const btnStyle = (key: BtnKey, baseRight: number, baseBottom: number, size: number) => {
    const cfg = config[key];
    return {
      right: `${baseRight}px`,
      bottom: `${baseBottom}px`,
      width: `${size}px`,
      height: `${size}px`,
      transform: `translate(${cfg.x}px, ${cfg.y}px) scale(${cfg.scale})`,
      opacity: config.opacity,
    } as React.CSSProperties;
  };

  const renderBtn = (
    key: Exclude<BtnKey, 'joystick'>,
    label: string,
    sub: string,
    baseRight: number,
    baseBottom: number,
    size: number,
    colorClass: string,
    extraSub?: string
  ) => {
    const isSel = editMode && selectedKey === key;
    const isActive = Boolean(activeBtns[key]);
    return (
      <button
        key={key}
        type="button"
        style={btnStyle(key, baseRight, baseBottom, size)}
        className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 font-display font-extrabold text-white transition-transform touch-none-select ${colorClass} ${
          isActive ? 'scale-95 brightness-125' : ''
        } ${isSel ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-slate-950' : ''}`}
        {...bindAction(key)}
      >
        <span className="text-[12px] sm:text-[13px] leading-none tracking-wide">{label}</span>
        {extraSub ? (
          <span className="mt-0.5 text-[10px] font-bold tabular-nums opacity-95 leading-none">{extraSub}</span>
        ) : (
          lang === 'ar' && sub !== label && (
            <span className="mt-0.5 text-[10px] font-semibold opacity-90 leading-none">{sub}</span>
          )
        )}
      </button>
    );
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 select-none"
      dir="ltr"
      aria-label="Touch Controls"
    >
      {/* Left Side: Horizontal Analog Joystick (Forward / Back) */}
      <div
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        style={{
          left: '26px',
          bottom: '28px',
          width: '132px',
          height: '132px',
          transform: `translate(${config.joystick.x}px, ${config.joystick.y}px) scale(${config.joystick.scale})`,
          opacity: config.opacity,
        }}
        className={`pointer-events-auto absolute flex items-center justify-center rounded-full border-2 border-white/35 bg-slate-950/65 touch-none-select ${
          editMode && selectedKey === 'joystick' ? 'ring-2 ring-amber-300' : ''
        }`}
      >
        {/* Subtle Horizontal Axis Track */}
        <div className="h-2.5 w-24 rounded-full bg-white/15" />
        {/* Inner Thumb Stick */}
        <div
          style={{ transform: `translateX(${knobX}px)` }}
          className="absolute flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-500/90 shadow-lg"
        >
          <div className="h-5 w-5 rounded-full bg-white/85" />
        </div>
      </div>

      {/* Right Side: Action Buttons (Shoot, Pass, Tackle, Jump, Dash, Special, Weapon) */}
      {renderBtn(
        'shoot',
        t.hud.shoot,
        t.hud.shootAr,
        28,
        36,
        78,
        'border-amber-300 bg-amber-600/85 shadow-lg'
      )}
      {renderBtn(
        'pass',
        t.hud.pass,
        t.hud.passAr,
        118,
        26,
        64,
        'border-sky-300 bg-sky-700/80'
      )}
      {renderBtn(
        'tackle',
        t.hud.tackle,
        t.hud.tackleAr,
        118,
        102,
        66,
        'border-red-300 bg-red-700/85'
      )}
      {renderBtn(
        'jump',
        t.hud.jump,
        t.hud.jumpAr,
        26,
        126,
        62,
        'border-emerald-300 bg-emerald-700/80'
      )}
      {renderBtn(
        'dash',
        t.hud.dash,
        t.hud.dashAr,
        196,
        42,
        58,
        'border-slate-300 bg-slate-800/85'
      )}
      {renderBtn(
        'special',
        t.hud.special,
        t.hud.specialAr,
        196,
        116,
        64,
        specialReady
          ? 'border-yellow-200 bg-orange-500 shadow-[0_0_24px_rgba(251,191,36,0.75)]'
          : 'border-white/25 bg-slate-900/75 opacity-60'
      )}
      {renderBtn(
        'weapon',
        t.hud.weapon,
        t.hud.weaponAr,
        118,
        180,
        60,
        weaponReady
          ? 'border-purple-200 bg-purple-600/90 shadow-[0_0_18px_rgba(168,85,247,0.7)]'
          : 'border-white/25 bg-slate-900/75 opacity-60',
        weaponReady ? undefined : `${weaponCooldown.toFixed(1)}s`
      )}
      {renderBtn(
        'lob',
        t.hud.lob,
        t.hud.lobAr,
        28,
        198,
        58,
        'border-cyan-200 bg-cyan-600/90 shadow-md'
      )}
    </div>
  );
}

import { Camera, Pause, Play, RotateCcw, Home } from 'lucide-react';
import { CameraMode, Language, MatchState } from '../game/types';
import { getT } from '../i18n/translations';

interface Props {
  lang: Language;
  state: MatchState;
  localSlot: 0 | 1;
  cameraMode: CameraMode;
  banner: { text: string; key: number } | null;
  opponentDisconnected: boolean;
  onCycleCamera: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onExit: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function MatchHud({
  lang,
  state,
  localSlot,
  cameraMode,
  banner,
  opponentDisconnected,
  onCycleCamera,
  onTogglePause,
  onRestart,
  onExit,
}: Props) {
  const t = getT(lang);
  const f0 = state.fighters[0];
  const f1 = state.fighters[1];
  const isTraining = state.mode === 'training';
  const myScore = state.score[localSlot];
  const oppScore = state.score[localSlot === 0 ? 1 : 0];
  const won = state.winnerSlot === localSlot;
  const draw = state.winnerSlot === 'draw';

  const camLabels: Record<CameraMode, string> = {
    broadcast: t.hud.camBroadcast,
    dynamic: t.hud.camDynamic,
    chase: t.hud.camChase,
    tactical: t.hud.camTactical,
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4 select-none">
      {/* Top Broadcast Scoreboard Bar (compact so pitch stays wide open) */}
      <div className="flex items-start justify-between gap-2">
        {/* Left Control Actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePause}
            className="flex h-10 w-10 items-center justify-center border border-white/15 bg-[#090d16]/85 text-white hover:bg-slate-800"
            aria-label={t.hud.paused}
          >
            {state.phase === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onCycleCamera}
            className="flex h-10 items-center gap-1.5 border border-white/15 bg-[#090d16]/85 px-2.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Camera className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline">{camLabels[cameraMode]}</span>
          </button>
        </div>

        {/* Center Score & Energy Bar */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center border border-white/15 bg-[#090d16]/90 text-white shadow-lg" dir="ltr">
            {/* Home Fighter */}
            <div className="flex items-center gap-2 px-3 py-1.5">
              <div className="text-right">
                <div className="text-[11px] font-bold text-amber-400 max-w-[76px] truncate">{f0.name}</div>
                <div className="mt-0.5 h-1.5 w-16 overflow-hidden bg-slate-800">
                  <div
                    className={`h-full transition-all duration-100 ${f0.energy >= 100 ? 'bg-yellow-300' : 'bg-amber-500'}`}
                    style={{ width: `${Math.round(f0.energy)}%` }}
                  />
                </div>
              </div>
              <span className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">
                {state.score[0]}
              </span>
            </div>

            {/* Clock */}
            <div className="flex min-w-[64px] flex-col items-center border-x border-white/10 bg-[#111827] px-2.5 py-1.5">
              <span className="font-display text-lg font-bold tabular-nums leading-none text-white">
                {isTraining ? 'TRN' : formatClock(state.timeRemaining)}
              </span>
              {isTraining && (
                <span className="text-[10px] text-amber-300 tabular-nums">
                  {state.trainingTargetHits}
                </span>
              )}
            </div>

            {/* Away Fighter */}
            <div className="flex items-center gap-2 px-3 py-1.5">
              <span className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">
                {state.score[1]}
              </span>
              <div className="text-left">
                <div className="text-[11px] font-bold text-sky-400 max-w-[76px] truncate">{f1.name}</div>
                <div className="mt-0.5 h-1.5 w-16 overflow-hidden bg-slate-800">
                  <div
                    className={`h-full transition-all duration-100 ${f1.energy >= 100 ? 'bg-yellow-300' : 'bg-sky-400'}`}
                    style={{ width: `${Math.round(f1.energy)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {state.fighters[localSlot].energy >= 100 && state.phase === 'playing' && (
            <div className="bg-amber-500 px-3 py-0.5 text-[11px] font-extrabold text-slate-950 tracking-wide">
              {t.hud.specialReady}
            </div>
          )}
        </div>

        {/* Right Exit Spacer / Training Reset */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            className="flex h-10 w-10 items-center justify-center border border-white/15 bg-[#090d16]/85 text-white hover:bg-slate-800"
            aria-label={t.hud.exitToMenu}
          >
            <Home className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Disconnect Notification */}
      {opponentDisconnected && (
        <div className="mx-auto border border-amber-400/50 bg-[#090d16]/95 px-5 py-2.5 text-sm font-bold text-amber-300">
          {t.hud.reconnecting}
        </div>
      )}

      {/* Center Action / Countdown / Goal Banner */}
      <div className="flex flex-col items-center justify-center">
        {state.phase === 'countdown' && (
          <div className="font-display text-7xl sm:text-8xl font-extrabold text-amber-400 drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] tabular-nums">
            {state.countdownTimer > 0.6 ? Math.ceil(state.countdownTimer - 0.5) : t.hud.kickoff}
          </div>
        )}
        {banner && state.phase !== 'countdown' && state.phase !== 'finished' && (
          <div
            key={banner.key}
            className="bg-[#090d16]/85 border-y-2 border-amber-400 px-10 py-2 font-display text-5xl sm:text-6xl font-extrabold tracking-wide text-white drop-shadow-2xl"
          >
            {banner.text}
          </div>
        )}
      </div>

      {/* Spacer for touch zone */}
      <div className="h-8" />

      {/* Pause Overlay */}
      {state.phase === 'paused' && !opponentDisconnected && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#04070d]/80 p-4">
          <div className="w-full max-w-xs border border-white/15 bg-[#0f172a] p-6 text-center text-white">
            <h2 className="font-display text-3xl font-extrabold text-amber-400">{t.hud.paused}</h2>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="flex h-11 items-center justify-center gap-2 bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-4 w-4" />
                {t.hud.resume}
              </button>
              {state.mode !== 'online' && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex h-11 items-center justify-center gap-2 border border-white/15 bg-slate-800 text-sm font-bold text-white hover:bg-slate-700"
                >
                  <RotateCcw className="h-4 w-4" />
                  {t.hud.restart}
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="flex h-11 items-center justify-center gap-2 border border-white/15 text-sm font-semibold text-slate-300 hover:bg-white/10"
              >
                <Home className="h-4 w-4" />
                {t.hud.exitToMenu}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Time Result Overlay */}
      {state.phase === 'finished' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#04070d]/85 p-4">
          <div className="w-full max-w-md border border-white/15 bg-[#0f172a] p-6 text-center text-white shadow-2xl">
            <div className="text-xs font-semibold text-slate-400">{t.hud.fullTime}</div>
            <h2
              className={`mt-1 font-display text-5xl font-extrabold ${
                draw ? 'text-slate-200' : won ? 'text-amber-400' : 'text-red-400'
              }`}
            >
              {draw ? t.hud.draw : won ? t.hud.victory : t.hud.defeat}
            </h2>

            <div className="mt-5 flex items-center justify-center gap-6 border-y border-white/10 py-4" dir="ltr">
              <div>
                <div className="text-xs text-slate-400">{t.hud.home}</div>
                <div className="font-display text-5xl font-extrabold tabular-nums text-amber-400">{myScore}</div>
              </div>
              <span className="font-display text-3xl text-slate-500">—</span>
              <div>
                <div className="text-xs text-slate-400">{t.hud.away}</div>
                <div className="font-display text-5xl font-extrabold tabular-nums text-sky-400">{oppScore}</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="border border-white/10 bg-[#080c14] p-3">
                <div className="text-slate-400">{t.hud.takedowns}</div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums text-white">
                  {state.fighters[localSlot].takedowns}
                </div>
              </div>
              <div className="border border-white/10 bg-[#080c14] p-3">
                <div className="text-slate-400">{t.hud.coinsEarned}</div>
                <div className="mt-1 font-display text-2xl font-bold tabular-nums text-amber-400">
                  +{draw ? 60 : won ? 120 : 35}
                </div>
              </div>
            </div>

            <div className="mt-5 flex gap-3">
              {state.mode !== 'online' && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="h-11 flex-1 bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  {t.hud.restart}
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="h-11 flex-1 border border-white/20 bg-slate-800 text-sm font-bold text-white hover:bg-slate-700"
              >
                {t.hud.exitToMenu}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

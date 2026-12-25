import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Language } from '../game/types';
import { getT } from '../i18n/translations';
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../firebase/auth';

interface Props {
  lang: Language;
  onClose: () => void;
  onGuestPlay: () => void;
  onAuthenticated: () => void;
}

export function AuthModal({ lang, onClose, onGuestPlay, onAuthenticated }: Props) {
  const t = getT(lang);
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await signInWithGoogle();
      onAuthenticated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
      setError(msg.includes('popup-closed') ? (lang === 'ar' ? 'تم إغلاق نافذة تسجيل الدخول.' : 'Sign-in popup was closed.') : msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onAuthenticated();
      } else if (mode === 'signup') {
        await signUpWithEmail(email, password, name);
        onAuthenticated();
      } else {
        await requestPasswordReset(email);
        setInfo(t.resetSent);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('configuration-not-found')) {
        setError(t.emailDisabledNote);
      } else {
        setError(msg.replace('Firebase: ', '').slice(0, 140));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070d]/85 p-4">
      <div className="w-full max-w-md border border-white/15 bg-[#0f172a] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">{t.authTitle}</h2>
            <p className="mt-0.5 text-xs text-slate-400">{t.authHint}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center border border-white/10 text-slate-300 hover:bg-white/10"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Google Sign-In (Primary) */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="mt-5 flex h-12 w-full items-center justify-center gap-3 bg-white text-sm font-bold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          <span>{t.googleSignIn}</span>
        </button>

        {/* Mode Tabs */}
        <div className="mt-5 grid grid-cols-3 border border-white/10 bg-[#080c14] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 whitespace-nowrap ${mode === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
          >
            {t.signIn}
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`py-2 whitespace-nowrap ${mode === 'signup' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
          >
            {t.signUp}
          </button>
          <button
            type="button"
            onClick={() => setMode('reset')}
            className={`py-2 whitespace-nowrap ${mode === 'reset' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}
          >
            {t.resetPassword}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="mb-1 block text-xs text-slate-300">{t.displayName}</label>
              <input
                type="text"
                required
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-11 w-full border border-white/15 bg-[#080c14] px-3 text-sm text-white outline-none focus:border-amber-400"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-slate-300">{t.email}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 w-full border border-white/15 bg-[#080c14] px-3 text-sm text-white outline-none focus:border-amber-400"
            />
          </div>
          {mode !== 'reset' && (
            <div>
              <label className="mb-1 block text-xs text-slate-300">{t.password}</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full border border-white/15 bg-[#080c14] px-3 text-sm text-white outline-none focus:border-amber-400"
              />
            </div>
          )}

          {error && <p className="border border-red-500/40 bg-red-950/60 p-2.5 text-xs text-red-200">{error}</p>}
          {info && <p className="border border-emerald-500/40 bg-emerald-950/60 p-2.5 text-xs text-emerald-200">{info}</p>}

          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full bg-amber-500 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
          >
            {busy ? t.loading : mode === 'login' ? t.signIn : mode === 'signup' ? t.signUp : t.resetPassword}
          </button>
        </form>

        <button
          type="button"
          onClick={onGuestPlay}
          className="mt-4 h-11 w-full border border-white/15 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10"
        >
          {t.guestPlay}
        </button>
      </div>
    </div>
  );
}

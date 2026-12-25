import { useState, useEffect } from 'react';
import { Download, Smartphone, X, WifiOff } from 'lucide-react';
import { Language } from '../game/types';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ lang, compact = false }: { lang: Language; compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const isAr = lang === 'ar';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center gap-1.5 border border-emerald-400/60 bg-emerald-500/90 text-slate-950 font-bold hover:bg-emerald-400 transition-colors whitespace-nowrap ${
          compact ? 'h-10 px-3 text-xs' : 'h-11 px-4 text-xs'
        }`}
      >
        <Download className="h-4 w-4" />
        <span>{isAr ? 'تثبيت على الهاتف' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070d]/85 p-4">
          <div className="w-full max-w-md border border-amber-400/40 bg-[#0f172a] p-5 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 font-display text-xl font-bold text-amber-400">
                <Smartphone className="h-5 w-5" />
                <span>{isAr ? 'تثبيت GOAL FIGHT على هاتفك' : 'Install GOAL FIGHT'}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-8 w-8 items-center justify-center border border-white/15 hover:bg-white/10"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-200 list-decimal list-inside">
                <li>
                  {isAr
                    ? 'افتح الرابط في متصفح Safari واضغط زر المشاركة (Share).'
                    : 'Open this link in Safari and tap the Share button.'}
                </li>
                <li>
                  {isAr
                    ? 'اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                    : 'Select "Add to Home Screen".'}
                </li>
                <li>
                  {isAr
                    ? 'اضغط إضافة لتظهر أيقونة اللعبة على هاتفك وتعمل بشاشة كاملة.'
                    : 'Tap Add to launch GOAL FIGHT fullscreen from your home screen.'}
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-200">
                <p className="font-semibold text-emerald-300">
                  {isAr ? 'التثبيت المباشر على Android (الأسرع):' : 'Direct Android Install (Fastest):'}
                </p>
                <ol className="space-y-2 list-decimal list-inside text-slate-300">
                  <li>
                    {isAr
                      ? 'افتح رابط اللعبة المشترك في متصفح Google Chrome على الهاتف.'
                      : 'Open the shared game link in Google Chrome on your phone.'}
                  </li>
                  <li>
                    {isAr
                      ? 'اضغط قائمة النقاط الثلاث (⋮) أعلى المتصفح.'
                      : 'Tap the three-dot menu (⋮) in the browser toolbar.'}
                  </li>
                  <li>
                    {isAr
                      ? 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
                      : 'Tap "Install app" or "Add to Home screen".'}
                  </li>
                </ol>
                <div className="border-t border-white/10 pt-3 text-xs text-slate-400">
                  {isAr
                    ? 'وللحصول على ملف APK منفصل للمشاركة: صدّر المشروع عبر زر GitHub وسيتم بناء GOAL-FIGHT-Android-APK تلقائياً داخل تبويب Actions.'
                    : 'For a standalone APK file: export to GitHub and download GOAL-FIGHT-Android-APK from the Actions tab.'}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 h-10 w-full bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              {isAr ? 'فهمت' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-3 start-3 z-50 flex items-center gap-2 border border-amber-400/50 bg-[#090d16]/95 px-3 py-1.5 text-xs font-bold text-amber-300 shadow-lg">
      <WifiOff className="h-3.5 w-3.5" />
      <span>{lang === 'ar' ? 'بدون إنترنت — وضع اللعب المحلي' : 'Offline — Local mode active'}</span>
    </div>
  );
}

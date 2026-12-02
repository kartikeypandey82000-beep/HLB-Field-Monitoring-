import React, { useState } from 'react';
import { MonitorSmartphone, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] text-xs font-semibold text-[#0F3D6E] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <MonitorSmartphone className="w-4 h-4 shrink-0" />
        <span>Install as App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-blue-50 text-[#0F3D6E] flex items-center justify-center">
                  <MonitorSmartphone className="w-5 h-5" />
                </span>
                <div>
                  <h3 id="pwa-guide-title" className="text-base font-semibold text-slate-900">
                    Install as App
                  </h3>
                  <p className="text-xs text-slate-500">HLB Report · Offline Ready</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                aria-label="Close install guide"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-sm text-slate-700 space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <p className="font-semibold text-slate-900">Install on iPhone / iPad (Safari):</p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm">
                  <li className="flex items-center gap-1.5">
                    <span>1. Tap the</span>
                    <Share className="w-3.5 h-3.5 text-blue-700 inline shrink-0" />
                    <strong>Share</strong>
                    <span>button in Safari.</span>
                  </li>
                  <li>2. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>3. Tap <strong>Add</strong> in the top-right corner.</li>
                </ol>
              </div>
            ) : (
              <div className="text-sm text-slate-700 space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <p className="font-semibold text-slate-900">
                  Install on Android Chrome / Desktop Browser:
                </p>
                <ol className="space-y-1.5 text-xs sm:text-sm">
                  <li>
                    1. Open your browser&apos;s top-right menu (<strong>⋮</strong>) or address bar
                    install icon.
                  </li>
                  <li>
                    2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    3. If viewing inside an embedded preview frame, open the app URL directly in
                    Chrome/Edge to trigger the one-tap install banner.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] text-xs font-semibold text-white bg-[#0F3D6E] hover:bg-[#0B2E54] rounded-xl transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

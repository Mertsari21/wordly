import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'card'
            ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors whitespace-nowrap shrink-0 min-h-[44px]'
            : 'w-full flex items-center justify-center gap-2 rounded-xl border border-[#1D5CE5]/30 bg-[#EAF1FF] px-3 py-2.5 text-xs font-semibold text-[#1446B8] hover:bg-[#DCE8FC]/60 transition-colors whitespace-nowrap min-h-[44px]'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Uygulamayı Yükle</span>
      </button>
    );
  }

  if (isIOS || variant === 'card') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#EEF3FB] transition-colors whitespace-nowrap shrink-0 min-h-[44px]'
              : 'w-full flex items-center justify-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#EEF3FB] transition-colors whitespace-nowrap min-h-[44px]'
          }
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Ana Ekrana Ekle</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/40 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 border border-[#E3ECF8] shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#0F172A]">Ana Ekrana Ekle</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Kapat"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FB]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                Wordly&apos;yi telefonunuza uygulama olarak kurmak için:
              </p>
              <ol className="mt-3 space-y-2.5 text-sm text-[#0F172A]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#1D5CE5] mt-0.5">01</span>
                  <span>
                    Safari veya tarayıcı menüsündeki{' '}
                    <span className="inline-flex items-center gap-1 font-semibold">
                      Paylaş <Share className="w-3.5 h-3.5 inline" />
                    </span>{' '}
                    simgesine dokunun.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#1D5CE5] mt-0.5">02</span>
                  <span>
                    Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> veya{' '}
                    <strong>Uygulamayı Yükle</strong> seçeneğini seçin.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#1D5CE5] py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px]"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

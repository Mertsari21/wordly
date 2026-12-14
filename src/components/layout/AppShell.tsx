import React from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  FolderKanban,
  Home,
  Layers,
  Plus,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import type { AppView } from '../../types/vocab';
import { OfflineIndicator } from '../pwa/OfflineIndicator';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface AppShellProps {
  children: React.ReactNode;
}

const DESKTOP_NAV: { id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Ana Sayfa', icon: Home },
  { id: 'words', label: 'Kelime Defteri', icon: BookOpen },
  { id: 'bank', label: '1000 Kelime', icon: Sparkles },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'categories', label: 'Kategoriler', icon: FolderKanban },
  { id: 'stats', label: 'İstatistikler', icon: BarChart3 },
  { id: 'settings', label: 'Ayarlar', icon: Settings },
];

const MOBILE_NAV: { id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Ana Sayfa', icon: Home },
  { id: 'words', label: 'Kelimeler', icon: BookOpen },
  { id: 'flashcards', label: 'Çalış', icon: Layers },
  { id: 'categories', label: 'Kategoriler', icon: FolderKanban },
  { id: 'stats', label: 'İstatistikler', icon: BarChart3 },
];

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    activeView,
    setActiveView,
    openAddWordModal,
    profile,
    operationError,
    clearOperationError,
  } = useVocab();

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const effectiveMobileView: AppView = activeView === 'bank' ? 'words' : activeView;

  return (
    <div className="relative min-h-screen bg-[#F5F8FD] text-[#0F172A] flex flex-col md:flex-row overflow-x-clip">
      {/* Subtle Ambient Corner Waves (matching luminous ice-blue panel backdrop) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <svg
          className="absolute -top-12 -right-12 w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] text-[#E4EEFE]/85"
          viewBox="0 0 400 400"
          fill="none"
        >
          <path
            d="M150 -20C140 72 196 136 258 176C312 211 372 224 420 218V-20H150Z"
            fill="currentColor"
          />
          <path
            d="M235 -10C236 52 282 104 334 134C366 152 396 158 420 156V-10H235Z"
            fill="#D4E4FD"
            fillOpacity="0.65"
          />
        </svg>

        <svg
          className="absolute -bottom-16 -left-16 w-[320px] h-[320px] sm:w-[420px] sm:h-[420px] text-[#E6EFFD]/75"
          viewBox="0 0 400 400"
          fill="none"
        >
          <path
            d="M-20 180C56 184 128 220 172 278C204 320 216 368 214 420H-20V180Z"
            fill="currentColor"
          />
        </svg>
      </div>

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white/95 backdrop-blur-md border-r border-[#E3ECF8] z-30">
        <div className="px-5 pt-6 pb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#1D5CE5] rounded-lg"
          >
            <img
              src="/icon.svg"
              alt="Wordly"
              className="w-9 h-9 rounded-xl shrink-0 shadow-[0_4px_12px_-2px_rgba(29,92,229,0.28)]"
            />
            <span className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
              Wordly
            </span>
          </button>
        </div>

        <div className="px-4 pb-4">
          <button
            type="button"
            onClick={() => openAddWordModal()}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#1D5CE5] to-[#2B6EF2] px-4 py-2.5 text-sm font-semibold text-white hover:from-[#164BC4] hover:to-[#1D5CE5] transition-all shadow-[0_6px_16px_-4px_rgba(29,92,229,0.4)] min-h-[44px]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Hızlı Kelime Ekle</span>
          </button>
        </div>

        <nav aria-label="Ana menü" className="flex-1 px-3 space-y-1 overflow-y-auto">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[44px] ${
                  isActive
                    ? 'bg-[#EAF1FF] text-[#1446B8] font-semibold'
                    : 'text-[#475569] hover:bg-[#F5F8FD] hover:text-[#0F172A]'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-[#1D5CE5]' : 'text-[#64748B]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E3ECF8] space-y-3">
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            className="w-full flex items-center gap-3 rounded-xl p-2 text-left hover:bg-[#F5F8FD] transition-colors min-h-[44px]"
          >
            <div className="w-9 h-9 rounded-full bg-[#EAF1FF] text-[#1D5CE5] flex items-center justify-center text-sm font-semibold shrink-0">
              {profile.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#0F172A] truncate">{profile.name}</p>
              <p className="text-xs text-[#64748B] truncate">Günlük hedef: {profile.dailyGoal}</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Airy Top Header (matches mockup: Wordly book brand + quick add + Settings medallion) */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-[#F5F8FD]/75 backdrop-blur-md">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="flex items-center gap-2.5 min-h-[44px]"
        >
          <img
            src="/icon.svg"
            alt="Wordly"
            className="w-8 h-8 rounded-xl shrink-0 shadow-[0_4px_12px_-2px_rgba(29,92,229,0.28)]"
          />
          <span className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
            Wordly
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openAddWordModal()}
            aria-label="Hızlı kelime ekle"
            className="w-10 h-10 rounded-full bg-white/95 border border-[#E3ECF8] text-[#1D5CE5] shadow-[0_2px_10px_rgba(23,67,165,0.08)] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Plus className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            aria-label="Ayarlar ve Profil"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-95 ${
              activeView === 'settings'
                ? 'bg-[#1D5CE5] text-white shadow-[0_4px_12px_rgba(29,92,229,0.35)]'
                : 'bg-[#EAF1FF] text-[#1D5CE5] hover:bg-[#DCE8FC]'
            }`}
          >
            {activeView === 'settings' ? (
              <User className="w-5 h-5" />
            ) : (
              <Settings className="w-5 h-5" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 md:pl-64 pb-28 md:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-4 sm:py-8">
          {operationError && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-[#BE123C]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="font-medium break-words">{operationError}</span>
              </div>
              <button
                type="button"
                onClick={clearOperationError}
                aria-label="Uyarıyı kapat"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#FFE4E6] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {children}
        </div>
      </main>

      {/* Mobile Fixed Floating Bottom Navigation */}
      <nav
        aria-label="Mobil alt menü"
        className="md:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-3 z-40"
      >
        <div className="relative mx-auto max-w-md h-[68px] rounded-[28px] bg-white/95 backdrop-blur-md border border-[#E3ECF8] shadow-[0_10px_28px_rgba(23,67,165,0.12)] px-1.5">
          <div className="grid grid-cols-5 h-full items-end">
            {MOBILE_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = effectiveMobileView === item.id;

              if (item.id === 'flashcards') {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className="relative z-10 flex flex-col items-center justify-end gap-1 h-full pb-2.5 min-w-0 px-0.5 select-none active:scale-95 transition-transform focus-visible:outline-none"
                  >
                    <span
                      className={`absolute -top-6 w-[54px] h-[54px] rounded-full flex items-center justify-center ring-[5px] ring-[#F5F8FD] transition-all duration-200 ${
                        isActive
                          ? 'bg-[#1D5CE5] text-white shadow-[0_8px_20px_rgba(29,92,229,0.38)]'
                          : 'bg-[#EAF1FF] text-[#1D5CE5] border border-[#BFD4FA] shadow-[0_6px_16px_rgba(23,67,165,0.12)]'
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </span>
                    <span
                      className={`text-[10px] sm:text-[11px] leading-none tracking-tight truncate max-w-full transition-colors duration-200 ${
                        isActive
                          ? 'font-semibold text-[#1D5CE5]'
                          : 'font-medium text-[#64748B]'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative z-10 flex flex-col items-center justify-end gap-1 h-full pb-2.5 pt-1 min-w-0 px-0.5 select-none active:scale-95 transition-transform focus-visible:outline-none"
                >
                  <span
                    className={`flex items-center justify-center w-6 h-6 transition-colors duration-200 ${
                      isActive ? 'text-[#1D5CE5]' : 'text-[#64748B]'
                    }`}
                  >
                    <Icon className="w-[21px] h-[21px]" />
                  </span>
                  <span
                    className={`text-[10px] sm:text-[11px] leading-none tracking-tight truncate max-w-full transition-colors duration-200 ${
                      isActive
                        ? 'font-semibold text-[#1D5CE5]'
                        : 'font-medium text-[#64748B]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};

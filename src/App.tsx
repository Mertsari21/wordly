import React from 'react';
import { AppShell } from './components/layout/AppShell';
import { WordFormModal } from './components/modals/WordFormModal';
import { CategoriesView } from './components/views/CategoriesView';
import { DashboardView } from './components/views/DashboardView';
import { FlashcardsView } from './components/views/FlashcardsView';
import { NotebookView } from './components/views/NotebookView';
import { SettingsView } from './components/views/SettingsView';
import { StatsView } from './components/views/StatsView';
import { TagsView } from './components/views/TagsView';
import { WordBank1000View } from './components/views/WordBank1000View';
import { VocabProvider, useVocab } from './context/VocabContext';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F8FD] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white border border-[#E3ECF8] p-6 text-center shadow-lg space-y-4">
            <img
              src="/icon.svg"
              alt="Wordly"
              className="w-11 h-11 rounded-2xl mx-auto shadow-[0_6px_20px_rgba(29,92,229,0.28)]"
            />
            <h1 className="font-display text-xl font-bold text-[#0F172A]">
              Beklenmeyen bir hata oluştu
            </h1>
            <p className="text-sm text-[#475569]">
              Verilerin güvende. Uygulamayı yenileyerek kaldığın yerden devam edebilirsin.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-xl bg-[#1D5CE5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] min-h-[44px]"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function WordlyRouter() {
  const { activeView, isLoading } = useVocab();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F8FD] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <img src="/icon.svg" alt="Wordly" className="w-11 h-11 rounded-2xl mx-auto animate-pulse shadow-[0_6px_20px_rgba(29,92,229,0.28)]" />
          <p className="text-sm font-medium text-[#475569]">Wordly yükleniyor...</p>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      {activeView === 'dashboard' && <DashboardView />}
      {activeView === 'words' && <NotebookView />}
      {activeView === 'bank' && <WordBank1000View />}
      {activeView === 'flashcards' && <FlashcardsView />}
      {activeView === 'categories' && <CategoriesView />}
      {activeView === 'tags' && <TagsView />}
      {activeView === 'stats' && <StatsView />}
      {activeView === 'settings' && <SettingsView />}
      <WordFormModal />
    </AppShell>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <VocabProvider>
        <WordlyRouter />
      </VocabProvider>
    </AppErrorBoundary>
  );
}

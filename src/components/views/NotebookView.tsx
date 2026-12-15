import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CheckSquare,
  Edit3,
  FolderKanban,
  Layers,
  Package,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { isPackCategory } from '../../data/wordPacks';
import {
  LEARNING_STATUS_LABELS,
  WORD_TYPES,
  type LearningStatus,
  type Word,
  type WordType,
} from '../../types/vocab';
import { formatNextReviewLabel, formatShortTurkishDate } from '../../utils/srs';
import { speakEnglish } from '../../utils/speech';
import { useActiveSpeech } from '../../hooks/useActiveSpeech';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { ConfirmDialog } from '../modals/ConfirmDialog';
import { MyPacksSection, PacksCatalogSection } from './WordPacksView';

type SortOption = 'newest' | 'az' | 'za' | 'due';
type NotebookTab = 'notebook' | 'my-packs' | 'packs';
type PendingBulkAssign =
  | { kind: 'category'; categoryId: string | null; label: string }
  | { kind: 'wordType'; wordType: WordType; label: string };
const NOTEBOOK_PAGE_SIZE = 50;

interface NotebookViewProps {
  initialTab?: NotebookTab;
}

export const NotebookView: React.FC<NotebookViewProps> = ({
  initialTab = 'notebook',
}) => {
  const {
    words,
    categories,
    storageMode,
    activeView,
    setActiveView,
    notebookFilterCategoryId,
    setNotebookFilterCategoryId,
    openAddWordModal,
    openEditWordModal,
    updateWord,
    deleteWord,
    clearOperationError,
  } = useVocab();
  const activeSpeechText = useActiveSpeech();
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<NotebookTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LearningStatus>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [wordToDelete, setWordToDelete] = useState<Word | null>(null);
  const [visibleCount, setVisibleCount] = useState(NOTEBOOK_PAGE_SIZE);

  // Bulk selection & assignment state
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pickerKind, setPickerKind] = useState<'category' | 'wordType' | null>(null);
  const [pendingAssign, setPendingAssign] = useState<PendingBulkAssign | null>(null);
  const [isBulkAssigning, setIsBulkAssigning] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const packCategoryIdSet = useMemo(
    () => new Set(categories.filter(isPackCategory).map((c) => c.id)),
    [categories]
  );

  const userCategories = useMemo(
    () => categories.filter((c) => !isPackCategory(c)),
    [categories]
  );

  const personalWords = useMemo(
    () => words.filter((w) => !w.categoryId || !packCategoryIdSet.has(w.categoryId)),
    [words, packCategoryIdSet]
  );

  const downloadedPacksCount = useMemo(
    () =>
      categories.filter(
        (c) => isPackCategory(c) && words.some((w) => w.categoryId === c.id)
      ).length,
    [categories, words]
  );

  const categoryMap = useMemo(
    () => new Map(userCategories.map((c) => [c.id, c])),
    [userCategories]
  );

  useEffect(() => {
    if (
      notebookFilterCategoryId !== 'all' &&
      packCategoryIdSet.has(notebookFilterCategoryId)
    ) {
      setNotebookFilterCategoryId('all');
    }
  }, [notebookFilterCategoryId, packCategoryIdSet, setNotebookFilterCategoryId]);

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = personalWords.filter((word) => {
      if (statusFilter !== 'all' && word.status !== statusFilter) return false;
      if (notebookFilterCategoryId !== 'all' && word.categoryId !== notebookFilterCategoryId) {
        return false;
      }

      if (q) {
        const haystack = [
          word.english,
          word.turkish,
          word.exampleEn,
          word.exampleTr,
          word.note,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'az') return a.english.localeCompare(b.english, 'en');
      if (sortBy === 'za') return b.english.localeCompare(a.english, 'en');
      if (sortBy === 'due') {
        return new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    personalWords,
    searchQuery,
    statusFilter,
    notebookFilterCategoryId,
    sortBy,
  ]);

  const visibleWords = useMemo(
    () => filteredWords.slice(0, visibleCount),
    [filteredWords, visibleCount]
  );

  const hasMoreWords = filteredWords.length > visibleCount;

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    notebookFilterCategoryId !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setNotebookFilterCategoryId('all');
    setVisibleCount(NOTEBOOK_PAGE_SIZE);
  };

  const selectedWords = useMemo(
    () => personalWords.filter((w) => selectedIds.has(w.id)),
    [personalWords, selectedIds]
  );

  const allVisibleSelected =
    visibleWords.length > 0 && visibleWords.every((w) => selectedIds.has(w.id));

  const toggleWordSelection = (wordId: string) => {
    if (isBulkAssigning) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(wordId)) {
        next.delete(wordId);
      } else {
        next.add(wordId);
      }
      return next;
    });
  };

  const selectAllVisible = () => {
    if (isBulkAssigning || visibleWords.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const word of visibleWords) {
        next.add(word.id);
      }
      return next;
    });
  };

  const clearSelection = () => {
    if (isBulkAssigning) return;
    setSelectedIds(new Set());
  };

  const cancelSelectionMode = () => {
    if (isBulkAssigning) return;
    setIsSelectionMode(false);
    setSelectedIds(new Set());
    setPickerKind(null);
    setPendingAssign(null);
  };

  const handleToggleSelectionMode = () => {
    if (isBulkAssigning) return;
    setBulkFeedback(null);
    if (isSelectionMode) {
      cancelSelectionMode();
    } else {
      setIsSelectionMode(true);
    }
  };

  const isOfflineInSupabase =
    storageMode === 'supabase' &&
    (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));

  const showOfflineBulkError = (targetCount: number) => {
    clearOperationError();
    setBulkFeedback({
      type: 'error',
      message: `İnternet bağlantısı yok. Çevrimdışıyken bulut verilerinde toplu atama yapılamaz. 0 / ${targetCount} kelime güncellendi. Seçimin korundu.`,
    });
  };

  const handleOpenPicker = (kind: 'category' | 'wordType') => {
    if (isBulkAssigning) return;
    if (isOfflineInSupabase) {
      showOfflineBulkError(selectedWords.length);
      return;
    }
    setPickerKind(kind);
  };

  const handleConfirmBulkAssign = async () => {
    if (!pendingAssign || isBulkAssigning) return;
    const targets = personalWords.filter((w) => selectedIds.has(w.id));
    if (targets.length === 0) {
      setPendingAssign(null);
      return;
    }

    if (isOfflineInSupabase) {
      setPendingAssign(null);
      showOfflineBulkError(targets.length);
      return;
    }

    setIsBulkAssigning(true);
    setBulkFeedback(null);
    clearOperationError();
    let updatedCount = 0;

    try {
      for (const word of targets) {
        await updateWord(word.id, {
          english: word.english,
          turkish: word.turkish,
          wordType:
            pendingAssign.kind === 'wordType'
              ? pendingAssign.wordType
              : word.wordType,
          exampleEn: word.exampleEn,
          exampleTr: word.exampleTr,
          note: word.note,
          categoryId:
            pendingAssign.kind === 'category'
              ? pendingAssign.categoryId
              : word.categoryId,
          status: word.status,
        });
        updatedCount += 1;
      }

      const assignedLabel = pendingAssign.label;
      const assignedKind = pendingAssign.kind;
      setPendingAssign(null);
      setSelectedIds(new Set());
      setIsSelectionMode(false);
      setBulkFeedback({
        type: 'success',
        message:
          assignedKind === 'category'
            ? `${updatedCount} kelime "${assignedLabel}" kategorisine atandı.`
            : `${updatedCount} kelimenin türü "${assignedLabel}" olarak güncellendi.`,
      });
    } catch (err) {
      clearOperationError();
      setPendingAssign(null);
      const reason = err instanceof Error ? err.message : 'Bilinmeyen bir hata oluştu.';
      setBulkFeedback({
        type: 'error',
        message: `Atama tamamlanamadı (${reason}). ${updatedCount} / ${targets.length} kelime güncellendi. Seçimin korundu.`,
      });
    } finally {
      setIsBulkAssigning(false);
    }
  };

  const handleSelectTab = (tab: NotebookTab) => {
    setActiveTab(tab);
    if (tab !== 'packs' && activeView === 'bank') {
      setActiveView('words');
    }
  };

  const sectionTabs = (
    <div
      role="tablist"
      aria-label="Kelimeler bölümleri"
      className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-2xl bg-white border border-[#E3ECF8] shadow-[0_1px_3px_rgba(23,67,165,0.05)]"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'notebook'}
        onClick={() => handleSelectTab('notebook')}
        className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2 sm:px-4 py-2 text-[11px] sm:text-sm font-semibold transition-colors min-h-[40px] min-w-0 ${
          activeTab === 'notebook'
            ? 'bg-[#EAF1FF] text-[#1446B8]'
            : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD]'
        }`}
      >
        <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 hidden min-[400px]:inline-block" />
        <span className="truncate">Kelime Defterim ({personalWords.length})</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'my-packs'}
        onClick={() => handleSelectTab('my-packs')}
        className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2 sm:px-4 py-2 text-[11px] sm:text-sm font-semibold transition-colors min-h-[40px] min-w-0 ${
          activeTab === 'my-packs'
            ? 'bg-[#EAF1FF] text-[#1446B8]'
            : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD]'
        }`}
      >
        <Package className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 hidden min-[400px]:inline-block" />
        <span className="truncate">
          Paketlerim{downloadedPacksCount > 0 ? ` (${downloadedPacksCount})` : ''}
        </span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'packs'}
        onClick={() => handleSelectTab('packs')}
        className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-2 sm:px-4 py-2 text-[11px] sm:text-sm font-semibold transition-colors min-h-[40px] min-w-0 ${
          activeTab === 'packs'
            ? 'bg-[#EAF1FF] text-[#1446B8]'
            : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD]'
        }`}
      >
        <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 hidden min-[400px]:inline-block" />
        <span className="truncate">Paketler</span>
      </button>
    </div>
  );

  if (activeTab === 'my-packs') {
    return (
      <div className="space-y-5">
        {sectionTabs}
        <MyPacksSection
          onBrowsePacks={() => handleSelectTab('packs')}
          onOpenNotebook={() => handleSelectTab('notebook')}
        />
      </div>
    );
  }

  if (activeTab === 'packs') {
    return (
      <div className="space-y-5">
        {sectionTabs}
        <PacksCatalogSection
          onOpenMyPacks={() => handleSelectTab('my-packs')}
          onOpenNotebook={() => handleSelectTab('notebook')}
        />
      </div>
    );
  }

  return (
    <div
      className={`space-y-5 ${
        selectedWords.length > 0
          ? isOnline
            ? 'pb-44 md:pb-24'
            : 'pb-56 md:pb-24'
          : ''
      }`}
    >
      {sectionTabs}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Kelime Defteri
          </h1>
          <p className="text-sm text-[#475569] mt-1 tabular-nums">
            Toplam {personalWords.length} kelimeden {filteredWords.length} tanesi gösteriliyor.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={personalWords.length === 0 || isBulkAssigning}
            onClick={handleToggleSelectionMode}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap disabled:opacity-50 ${
              isSelectionMode
                ? 'border-[#1D5CE5] bg-[#EAF1FF] text-[#1446B8]'
                : 'border-[#E3ECF8] bg-white text-[#0F172A] hover:bg-[#F5F8FD]'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>{isSelectionMode ? 'Seçimi Kapat' : 'Seç'}</span>
          </button>

          <button
            type="button"
            disabled={isBulkAssigning}
            onClick={() =>
              openAddWordModal({
                categoryId:
                  notebookFilterCategoryId !== 'all' ? notebookFilterCategoryId : undefined,
              })
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px] whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Kelime Ekle</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Panel */}
      <section className="rounded-2xl bg-white border border-[#E3ECF8] p-3.5 sm:p-4 space-y-3 shadow-[0_1px_3px_rgba(23,67,165,0.05)]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3">
          {/* Search Input + Mobile Filter Toggle */}
          <div className="md:col-span-5 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(NOTEBOOK_PAGE_SIZE);
                }}
                placeholder="İngilizce veya Türkçe ara..."
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] pl-10 pr-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              aria-label="Filtreleri aç/kapat"
              className={`md:hidden inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold min-h-[44px] shrink-0 transition-colors ${
                showMobileFilters || notebookFilterCategoryId !== 'all'
                  ? 'border-[#1D5CE5] bg-[#EAF1FF] text-[#1446B8]'
                  : 'border-[#E3ECF8] bg-[#F5F8FD] text-[#0F172A]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filtre</span>
            </button>
          </div>

          {/* Category Select */}
          <div className={`md:col-span-4 ${showMobileFilters ? 'block' : 'hidden md:block'}`}>
            <select
              aria-label="Kategoriye göre filtrele"
              value={notebookFilterCategoryId}
              onChange={(e) => {
                setNotebookFilterCategoryId(e.target.value);
                setVisibleCount(NOTEBOOK_PAGE_SIZE);
              }}
              className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
            >
              <option value="all">Tüm Kategoriler</option>
              {userCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Select */}
          <div className={`md:col-span-3 ${showMobileFilters ? 'block' : 'hidden md:block'}`}>
            <select
              aria-label="Sıralama"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setVisibleCount(NOTEBOOK_PAGE_SIZE);
              }}
              className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
            >
              <option value="newest">En Son Eklenen</option>
              <option value="az">Alfabetik (A → Z)</option>
              <option value="za">Alfabetik (Z → A)</option>
              <option value="due">Tekrar Zamanı</option>
            </select>
          </div>
        </div>

        {/* Status Segmented Tabs + Clear Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 bg-[#F5F8FD] border border-[#E3ECF8] rounded-xl overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: 'Tümü' },
                { id: 'new', label: 'Yeni' },
                { id: 'learning', label: 'Öğreniliyor' },
                { id: 'learned', label: 'Öğrenildi' },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setVisibleCount(NOTEBOOK_PAGE_SIZE);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                    active
                      ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D5CE5] hover:text-[#1446B8] px-2.5 py-1.5 rounded-lg hover:bg-[#EAF1FF] min-h-[36px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Filtreleri Temizle</span>
            </button>
          )}
        </div>
        {/* Selection Mode Helper Controls */}
        {isSelectionMode && (
          <div className="pt-3 border-t border-[#E6EEF9] flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-xs font-semibold text-[#1446B8] tabular-nums">
              {selectedWords.length} kelime seçili
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBulkAssigning || visibleWords.length === 0 || allVisibleSelected}
                onClick={selectAllVisible}
                className="rounded-lg border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#EAF1FF] hover:text-[#1446B8] disabled:opacity-50 transition-colors min-h-[36px]"
              >
                Görünenlerin tümünü seç
              </button>
              <button
                type="button"
                disabled={isBulkAssigning || selectedWords.length === 0}
                onClick={clearSelection}
                className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD] disabled:opacity-50 transition-colors min-h-[36px]"
              >
                Seçimi temizle
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Bulk Assignment Result Feedback */}
      {bulkFeedback && (
        <div
          role={bulkFeedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm ${
            bulkFeedback.type === 'error'
              ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
          }`}
        >
          <span className="font-medium break-words">{bulkFeedback.message}</span>
          <button
            type="button"
            onClick={() => setBulkFeedback(null)}
            aria-label="Bildirimi kapat"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Words List */}
      {filteredWords.length > 0 ? (
        <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5">
          {visibleWords.map((word) => {
            const category = word.categoryId ? categoryMap.get(word.categoryId) : undefined;
            const isSelected = isSelectionMode && selectedIds.has(word.id);

            const statusTextClass =
              word.status === 'learned'
                ? 'text-[#16A34A]'
                : word.status === 'learning'
                  ? 'text-[#D97706]'
                  : 'text-[#1D5CE5]';

            return (
              <article
                key={word.id}
                onClick={isSelectionMode ? () => toggleWordSelection(word.id) : undefined}
                role={isSelectionMode ? 'button' : undefined}
                tabIndex={isSelectionMode ? 0 : undefined}
                aria-pressed={isSelectionMode ? isSelected : undefined}
                onKeyDown={
                  isSelectionMode
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleWordSelection(word.id);
                        }
                      }
                    : undefined
                }
                className={`rounded-2xl border p-4 sm:p-5 shadow-[0_1px_3px_rgba(23,67,165,0.05)] transition-colors ${
                  isSelectionMode ? 'cursor-pointer select-none' : ''
                } ${
                  isSelected
                    ? 'bg-[#F5F8FF] border-[#1D5CE5] ring-1 ring-[#1D5CE5]/20'
                    : 'bg-white border-[#E3ECF8] hover:border-[#D3CFC4]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  {isSelectionMode && (
                    <span
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-[#64748B]"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-[#1D5CE5]" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    {/* Word + Audio + Turkish */}
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <h3 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] break-words [overflow-wrap:anywhere]">
                        {word.english}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void speakEnglish(word.english, { mode: 'word' });
                        }}
                        aria-label={`${word.english} telaffuzunu dinle`}
                        className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors align-middle shrink-0 ${
                          activeSpeechText === word.english.replace(/\s+/g, ' ').trim()
                            ? 'bg-[#1D5CE5] text-white'
                            : 'text-[#616E7C] hover:text-[#1D5CE5] hover:bg-[#EAF1FF]'
                        }`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <span className="text-base font-medium text-[#323F4B] break-words [overflow-wrap:anywhere]">
                        {word.turkish}
                      </span>
                    </div>

                    {/* Clean Unboxed Metadata Line (Zero-Pill Rule) */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569]">
                      {word.wordType !== 'Other' && (
                        <>
                          <span className="font-medium text-[#3E4C59]">{word.wordType}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      {category && (
                        <>
                          <span>{category.name}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span className={`font-semibold ${statusTextClass}`}>
                        {LEARNING_STATUS_LABELS[word.status]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatNextReviewLabel(word)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatShortTurkishDate(word.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isBulkAssigning}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditWordModal(word);
                      }}
                      aria-label={`${word.english} kelimesini düzenle`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#1D5CE5] hover:bg-[#EAF1FF] transition-colors disabled:opacity-50"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isBulkAssigning}
                      onClick={(e) => {
                        e.stopPropagation();
                        setWordToDelete(word);
                      }}
                      aria-label={`${word.english} kelimesini sil`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#E11D48] hover:bg-[#FFF1F2] transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Example Sentence */}
                {(word.exampleEn || word.exampleTr) && (
                  <div className="mt-3 pt-3 border-t border-[#E6EEF9] space-y-1">
                    {word.exampleEn && (
                      <p className="text-sm text-[#0F172A] leading-relaxed break-words [overflow-wrap:anywhere]">
                        &ldquo;{word.exampleEn}&rdquo;
                      </p>
                    )}
                    {word.exampleTr && (
                      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed break-words [overflow-wrap:anywhere]">
                        {word.exampleTr}
                      </p>
                    )}
                  </div>
                )}

                {/* Personal Note */}
                {word.note && (
                  <p className="mt-2.5 text-xs text-[#475569] bg-[#F5F8FD] rounded-xl px-3 py-2 break-words [overflow-wrap:anywhere]">
                    <span className="font-semibold text-[#0F172A]">Not:</span> {word.note}
                  </p>
                )}

              </article>
            );
          })}
        </div>
        {hasMoreWords && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + NOTEBOOK_PAGE_SIZE)}
              className="rounded-xl border border-[#E3ECF8] bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#1D5CE5] hover:bg-[#EAF1FF] transition-colors min-h-[44px]"
            >
              Daha Fazla Göster ({filteredWords.length - visibleWords.length} kelime daha)
            </button>
          </div>
        )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-10 text-center">
          <p className="text-base font-semibold text-[#0F172A]">
            {hasActiveFilters
              ? 'Arama veya filtrelere uygun kelime bulunamadı.'
              : 'Kelime defterin henüz boş.'}
          </p>
          <p className="text-sm text-[#475569] mt-1">
            {hasActiveFilters
              ? 'Farklı bir anahtar kelime deneyebilir veya filtreleri sıfırlayabilirsin.'
              : 'İlk İngilizce kelimeni ekleyerek kişisel sözlüğünü oluşturmaya başla.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#F5F8FD] min-h-[44px]"
              >
                Filtreleri Temizle
              </button>
            )}
            <button
              type="button"
              onClick={() => openAddWordModal()}
              className="rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] min-h-[44px]"
            >
              Yeni Kelime Ekle
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(wordToDelete)}
        title="Kelimeyi Sil"
        description={
          wordToDelete
            ? `"${wordToDelete.english}" kelimesini ve çalışma geçmişini kalıcı olarak silmek istiyor musun?`
            : ''
        }
        confirmLabel="Evet, Sil"
        onConfirm={async () => {
          if (wordToDelete) {
            const deletedId = wordToDelete.id;
            await deleteWord(deletedId);
            setSelectedIds((prev) => {
              if (!prev.has(deletedId)) return prev;
              const next = new Set(prev);
              next.delete(deletedId);
              return next;
            });
            setWordToDelete(null);
          }
        }}
        onCancel={() => setWordToDelete(null)}
      />

      {/* Floating Bulk Action Bar */}
      {isSelectionMode && selectedWords.length > 0 && (
        <div
          className={`fixed ${
            isOnline ? 'bottom-[106px]' : 'bottom-[152px]'
          } md:bottom-5 inset-x-3 md:left-64 md:right-0 md:px-6 z-30 pointer-events-none`}
        >
          <div className="max-w-3xl mx-auto pointer-events-auto rounded-2xl bg-white/95 backdrop-blur-md border border-[#BFD4FA] px-4 py-3 shadow-[0_12px_32px_rgba(15,23,42,0.16)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs sm:text-sm font-semibold text-[#0F172A] tabular-nums">
              {selectedWords.length} kelime seçili
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBulkAssigning}
                onClick={() => handleOpenPicker('category')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D5CE5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] disabled:opacity-60 transition-colors min-h-[40px]"
              >
                <FolderKanban className="w-3.5 h-3.5 shrink-0" />
                <span>Kategoriye ata</span>
              </button>

              <button
                type="button"
                disabled={isBulkAssigning}
                onClick={() => handleOpenPicker('wordType')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EAF1FF] px-3.5 py-2 text-xs font-semibold text-[#1446B8] hover:bg-[#DCE8FC] disabled:opacity-60 transition-colors min-h-[40px]"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Kelime türüne ata</span>
              </button>

              <button
                type="button"
                disabled={isBulkAssigning}
                onClick={cancelSelectionMode}
                className="inline-flex items-center justify-center rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD] disabled:opacity-50 transition-colors min-h-[40px]"
              >
                İptal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category or WordType Picker Modal */}
      {pickerKind &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9998] flex items-end sm:items-center justify-center bg-[#0F172A]/45 backdrop-blur-xs sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isBulkAssigning) {
                setPickerKind(null);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="bulk-picker-title"
              className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-[#E3ECF8] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#E3ECF8] shrink-0">
                <div>
                  <h2 id="bulk-picker-title" className="text-base font-semibold text-[#0F172A]">
                    {pickerKind === 'category' ? 'Kategoriye Ata' : 'Kelime Türüne Ata'}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                    {selectedWords.length} kelime için hedef seç
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBulkAssigning}
                  onClick={() => setPickerKind(null)}
                  aria-label="Kapat"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FB]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
                {pickerKind === 'category' ? (
                  <>
                    {userCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={isBulkAssigning}
                        onClick={() => {
                          setPickerKind(null);
                          setPendingAssign({
                            kind: 'category',
                            categoryId: cat.id,
                            label: cat.name,
                          });
                        }}
                        className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-4 py-3 text-left text-sm font-medium text-[#0F172A] hover:border-[#1D5CE5] hover:bg-[#EAF1FF] transition-colors min-h-[44px]"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="truncate">{cat.name}</span>
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={isBulkAssigning}
                      onClick={() => {
                        setPickerKind(null);
                        setPendingAssign({
                          kind: 'category',
                          categoryId: null,
                          label: 'Kategorisiz',
                        });
                      }}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#E3ECF8] bg-white px-4 py-3 text-left text-sm font-medium text-[#475569] hover:border-[#1D5CE5] hover:text-[#0F172A] transition-colors min-h-[44px]"
                    >
                      <span>Kategorisiz</span>
                    </button>
                    {userCategories.length === 0 && (
                      <p className="text-xs text-[#64748B] text-center py-2">
                        Henüz kategori oluşturulmamış.
                      </p>
                    )}
                  </>
                ) : (
                  WORD_TYPES.map((wt) => (
                    <button
                      key={wt.value}
                      type="button"
                      disabled={isBulkAssigning}
                      onClick={() => {
                        setPickerKind(null);
                        setPendingAssign({
                          kind: 'wordType',
                          wordType: wt.value,
                          label: wt.label,
                        });
                      }}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-4 py-3 text-left text-sm font-medium text-[#0F172A] hover:border-[#1D5CE5] hover:bg-[#EAF1FF] transition-colors min-h-[44px]"
                    >
                      <span>{wt.label}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Bulk Assignment Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingAssign)}
        tone="primary"
        title={
          pendingAssign?.kind === 'category'
            ? 'Toplu Kategori Atama'
            : 'Toplu Kelime Türü Atama'
        }
        description={
          pendingAssign
            ? pendingAssign.kind === 'category'
              ? `${selectedWords.length} kelime "${pendingAssign.label}" kategorisine atanacak. Kelimelerin anlam, örnek cümle ve öğrenme ilerlemeleri korunacak. Onaylıyor musun?`
              : `${selectedWords.length} kelimenin türü "${pendingAssign.label}" olarak güncellenecek. Kelimelerin anlam, örnek cümle, kategori ve öğrenme ilerlemeleri korunacak. Onaylıyor musun?`
            : ''
        }
        confirmLabel="Evet, Ata"
        cancelLabel="Vazgeç"
        onConfirm={handleConfirmBulkAssign}
        onCancel={() => {
          if (!isBulkAssigning) setPendingAssign(null);
        }}
      />
    </div>
  );
};

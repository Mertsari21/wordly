import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  Package,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useVocab, type WordInput } from '../../context/VocabContext';
import { type CommonWordEntry, type CommonWordLevel } from '../../data/top1000Words';
import {
  WORD_PACKS,
  buildPackNotebookNote,
  getPackDisplayName,
  isPackCategory,
  isWordAddedFromPack,
  type WordPackDefinition,
} from '../../data/wordPacks';
import { useActiveSpeech } from '../../hooks/useActiveSpeech';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { LEARNING_STATUS_LABELS, WORD_TYPES, type Word, type WordType } from '../../types/vocab';
import { formatNextReviewLabel, formatShortTurkishDate } from '../../utils/srs';
import { speakEnglish } from '../../utils/speech';
import { ConfirmDialog } from '../modals/ConfirmDialog';

const PAGE_SIZE = 50;

const LEVEL_FILTERS: { id: 'all' | CommonWordLevel; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'A1', label: 'A1 · 1-250' },
  { id: 'A2', label: 'A2 · 251-500' },
  { id: 'B1', label: 'B1 · 501-750' },
  { id: 'B2', label: 'B2 · 751-1000' },
];

interface MyPacksSectionProps {
  onBrowsePacks: () => void;
  onOpenNotebook: () => void;
}

export const MyPacksSection: React.FC<MyPacksSectionProps> = ({
  onBrowsePacks,
  onOpenNotebook,
}) => {
  const {
    categories,
    words,
    storageMode,
    addWordsBulk,
    deleteWord,
    deleteWordsBulk,
    launchFlashcards,
    clearOperationError,
  } = useVocab();
  const activeSpeechText = useActiveSpeech();
  const isOnline = useOnlineStatus();

  const [selectedPackCatId, setSelectedPackCatId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedWordIds, setSelectedWordIds] = useState<Set<string>>(() => new Set());
  const [wordToDelete, setWordToDelete] = useState<Word | null>(null);
  const [bulkConfirm, setBulkConfirm] = useState<
    | { type: 'notebook-remove'; words: Word[]; mode: 'selected' | 'all' }
    | { type: 'pack-remove'; words: Word[] }
    | null
  >(null);
  const [isAddingToNotebook, setIsAddingToNotebook] = useState(false);
  const [notebookFeedback, setNotebookFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const packCategoryIdSet = useMemo(
    () => new Set(categories.filter(isPackCategory).map((c) => c.id)),
    [categories]
  );

  const personalWordsByKey = useMemo(() => {
    const map = new Map<string, Word[]>();
    for (const w of words) {
      if (!w.categoryId || !packCategoryIdSet.has(w.categoryId)) {
        const key = w.english.trim().toLowerCase();
        const list = map.get(key) || [];
        list.push(w);
        map.set(key, list);
      }
    }
    return map;
  }, [words, packCategoryIdSet]);

  const packDefinitionByCategoryName = useMemo(
    () => new Map(WORD_PACKS.map((p, index) => [p.categoryName, { pack: p, order: index }])),
    []
  );

  const downloadedPacks = useMemo(() => {
    const wordsByCategory = new Map<string, Word[]>();
    for (const w of words) {
      if (!w.categoryId) continue;
      const list = wordsByCategory.get(w.categoryId) || [];
      list.push(w);
      wordsByCategory.set(w.categoryId, list);
    }

    return categories
      .filter((c) => isPackCategory(c) && (wordsByCategory.get(c.id)?.length || 0) > 0)
      .map((category) => {
        const packWords = wordsByCategory.get(category.id) || [];
        const learnedCount = packWords.filter((w) => w.status === 'learned').length;
        const meta = packDefinitionByCategoryName.get(category.name);
        return {
          category,
          displayName: getPackDisplayName(category.name),
          description: meta?.pack.description || category.description,
          order: meta?.order ?? 999,
          words: packWords,
          learnedCount,
        };
      })
      .sort((a, b) => a.order - b.order || a.displayName.localeCompare(b.displayName, 'tr'));
  }, [categories, words, packDefinitionByCategoryName]);

  const activePack = useMemo(
    () => downloadedPacks.find((p) => p.category.id === selectedPackCatId) || null,
    [downloadedPacks, selectedPackCatId]
  );

  const filteredPackWords = useMemo(() => {
    if (!activePack) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? activePack.words.filter((w) =>
          [w.english, w.turkish, w.exampleEn, w.exampleTr]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : activePack.words;

    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [activePack, searchQuery]);

  const visibleWords = useMemo(
    () => filteredPackWords.slice(0, visibleCount),
    [filteredPackWords, visibleCount]
  );

  const handleAddPackWordsToNotebook = async (targetWords: Word[]) => {
    if (!activePack || isAddingToNotebook || targetWords.length === 0) return;

    const toAdd = targetWords.filter(
      (w) => !personalWordsByKey.has(w.english.trim().toLowerCase())
    );
    if (toAdd.length === 0) {
      setNotebookFeedback({
        type: 'error',
        message: 'Seçilen kelimeler zaten Kelime Defterinde bulunuyor.',
      });
      return;
    }

    const isOfflineInSupabase =
      storageMode === 'supabase' &&
      (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));
    if (isOfflineInSupabase) {
      clearOperationError();
      setNotebookFeedback({
        type: 'error',
        message: 'İnternet bağlantısı yok. Çevrimdışıyken kelime eklenemez.',
      });
      return;
    }

    setIsAddingToNotebook(true);
    setNotebookFeedback(null);
    clearOperationError();

    try {
      const inputs: WordInput[] = toAdd.map((w) => ({
        english: w.english,
        turkish: w.turkish,
        wordType: w.wordType,
        exampleEn: w.exampleEn,
        exampleTr: w.exampleTr,
        note: buildPackNotebookNote(activePack.displayName, w.note),
        categoryId: null,
        status: 'new',
      }));
      const addedCount = await addWordsBulk(inputs);
      setSelectedWordIds((prev) => {
        const next = new Set(prev);
        for (const w of toAdd) {
          next.delete(w.id);
        }
        return next;
      });
      setNotebookFeedback({
        type: 'success',
        message:
          addedCount > 0
            ? `${addedCount} kelime Kelime Defterine eklendi.`
            : 'Seçilen kelimeler zaten Kelime Defterinde bulunuyor.',
      });
    } catch (err) {
      clearOperationError();
      setNotebookFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Kelimeler deftere eklenemedi. Lütfen tekrar dene.',
      });
    } finally {
      setIsAddingToNotebook(false);
    }
  };

  const handleRemovePackWordsFromNotebook = async (
    targetWords: Word[],
    mode: 'single' | 'selected' | 'all'
  ) => {
    if (!activePack || isAddingToNotebook || targetWords.length === 0) return;

    const idsToRemove: string[] = [];
    const seenIds = new Set<string>();
    for (const w of targetWords) {
      const matches = personalWordsByKey.get(w.english.trim().toLowerCase()) || [];
      for (const personalWord of matches) {
        if (
          isWordAddedFromPack(personalWord, activePack.displayName) &&
          !seenIds.has(personalWord.id)
        ) {
          seenIds.add(personalWord.id);
          idsToRemove.push(personalWord.id);
        }
      }
    }

    if (idsToRemove.length === 0) {
      setNotebookFeedback({
        type: 'error',
        message: 'Bu paketten Kelime Defterine eklenmiş kelime bulunamadı (elle eklenen kelimelere dokunulmaz).',
      });
      return;
    }

    const isOfflineInSupabase =
      storageMode === 'supabase' &&
      (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));
    if (isOfflineInSupabase) {
      clearOperationError();
      setNotebookFeedback({
        type: 'error',
        message: 'İnternet bağlantısı yok. Çevrimdışıyken defterden kaldırma yapılamaz.',
      });
      return;
    }

    setIsAddingToNotebook(true);
    setNotebookFeedback(null);
    clearOperationError();

    try {
      const removedCount = await deleteWordsBulk(idsToRemove);
      if (mode === 'selected' || mode === 'all') {
        setSelectedWordIds((prev) => {
          if (mode === 'all') return new Set();
          const next = new Set(prev);
          for (const w of targetWords) next.delete(w.id);
          return next;
        });
      }
      setNotebookFeedback({
        type: 'success',
        message:
          removedCount === 1
            ? `"${targetWords[0].english}" Kelime Defterinden geri alındı.`
            : `${removedCount} kelime Kelime Defterinden geri alındı.`,
      });
    } catch (err) {
      clearOperationError();
      setNotebookFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Kelimeler defterden geri alınamadı. Lütfen tekrar dene.',
      });
    } finally {
      setIsAddingToNotebook(false);
    }
  };

  const handleRemoveWordsFromPack = async (targetWords: Word[]) => {
    if (isAddingToNotebook || targetWords.length === 0) return;

    const isOfflineInSupabase =
      storageMode === 'supabase' &&
      (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));
    if (isOfflineInSupabase) {
      clearOperationError();
      setNotebookFeedback({
        type: 'error',
        message: 'İnternet bağlantısı yok. Çevrimdışıyken paketten silme yapılamaz.',
      });
      return;
    }

    setIsAddingToNotebook(true);
    setNotebookFeedback(null);
    clearOperationError();

    try {
      const ids = targetWords.map((w) => w.id);
      const removedCount = await deleteWordsBulk(ids);
      setSelectedWordIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      setNotebookFeedback({
        type: 'success',
        message: `${removedCount} kelime bu paketten kaldırıldı.`,
      });
    } catch (err) {
      clearOperationError();
      setNotebookFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Kelimeler paketten kaldırılamadı. Lütfen tekrar dene.',
      });
    } finally {
      setIsAddingToNotebook(false);
    }
  };

  const toggleWordIdSelection = (wordId: string) => {
    if (isAddingToNotebook) return;
    setSelectedWordIds((prev) => {
      const next = new Set(prev);
      if (next.has(wordId)) next.delete(wordId);
      else next.add(wordId);
      return next;
    });
  };

  if (activePack) {
    const isAddedFromActivePack = (english: string) => {
      const matches = personalWordsByKey.get(english.trim().toLowerCase()) || [];
      return matches.some((personalWord) =>
        isWordAddedFromPack(personalWord, activePack.displayName)
      );
    };

    const wordsNotInNotebook = activePack.words.filter(
      (w) => !personalWordsByKey.has(w.english.trim().toLowerCase())
    );
    const wordsInNotebook = activePack.words.filter((w) =>
      isAddedFromActivePack(w.english)
    );
    const selectedActiveWords = activePack.words.filter((w) =>
      selectedWordIds.has(w.id)
    );
    const selectedWordsToNotebook = selectedActiveWords.filter(
      (w) => !personalWordsByKey.has(w.english.trim().toLowerCase())
    );
    const selectedWordsInNotebook = selectedActiveWords.filter((w) =>
      isAddedFromActivePack(w.english)
    );
    const allVisibleSelected =
      visibleWords.length > 0 &&
      visibleWords.every((w) => selectedWordIds.has(w.id));
    const allPackSelected =
      activePack.words.length > 0 &&
      activePack.words.every((w) => selectedWordIds.has(w.id));

    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => {
            setSelectedPackCatId(null);
            setSearchQuery('');
            setVisibleCount(PAGE_SIZE);
            setSelectedWordIds(new Set());
            setNotebookFeedback(null);
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Paketlerime Dön</span>
        </button>

        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,67,165,0.07)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `${activePack.category.color}18`,
                color: activePack.category.color,
              }}
            >
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-bold text-[#0F172A] break-words">
                {activePack.displayName}
              </h1>
              {activePack.description && (
                <p className="text-sm text-[#475569] mt-1 break-words">
                  {activePack.description}
                </p>
              )}
              <p className="text-xs font-mono text-[#475569] mt-2 tabular-nums">
                {activePack.words.length} kelime indirildi · {activePack.learnedCount} öğrenildi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={wordsNotInNotebook.length === 0 || isAddingToNotebook}
              onClick={() => void handleAddPackWordsToNotebook(wordsNotInNotebook)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0F172A] hover:border-[#1D5CE5] hover:text-[#1446B8] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 shrink-0 text-[#1D5CE5]" />
              <span>
                {wordsNotInNotebook.length === 0
                  ? 'Tümü Defterimde'
                  : isAddingToNotebook
                    ? 'Ekleniyor...'
                    : `Tümünü Defterime Ekle (${wordsNotInNotebook.length})`}
              </span>
            </button>

            {wordsInNotebook.length > 0 && (
              <button
                type="button"
                disabled={isAddingToNotebook}
                onClick={() => {
                  if (wordsInNotebook.length === 1) {
                    void handleRemovePackWordsFromNotebook(wordsInNotebook, 'all');
                  } else {
                    setBulkConfirm({
                      type: 'notebook-remove',
                      words: wordsInNotebook,
                      mode: 'all',
                    });
                  }
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#BE123C] hover:bg-[#FFE4E6] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Defterden Geri Al ({wordsInNotebook.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                launchFlashcards({
                  mode: 'pack',
                  categoryId: activePack.category.id,
                  autoStart: true,
                })
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px] shrink-0"
            >
              <Layers className="w-4 h-4" />
              <span>Bu Paketi Çalış</span>
            </button>
          </div>
        </div>

        {notebookFeedback && (
          <div
            role={notebookFeedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm ${
              notebookFeedback.type === 'error'
                ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            <span className="font-medium break-words">{notebookFeedback.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {notebookFeedback.type === 'success' && (
                <button
                  type="button"
                  onClick={onOpenNotebook}
                  className="font-semibold underline underline-offset-2 whitespace-nowrap hover:text-[#0F172A]"
                >
                  Defterimde Gör
                </button>
              )}
              <button
                type="button"
                onClick={() => setNotebookFeedback(null)}
                aria-label="Bildirimi kapat"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-black/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <section className="rounded-2xl bg-white border border-[#E3ECF8] p-3.5 sm:p-4 shadow-[0_1px_3px_rgba(23,67,165,0.05)]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Bu paketteki kelimelerde ara..."
              className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] pl-10 pr-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
            />
          </div>
        </section>

        {filteredPackWords.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-xs font-medium text-[#64748B] tabular-nums">
                {filteredPackWords.length} kelime
                {selectedActiveWords.length > 0 &&
                  ` · ${selectedActiveWords.length} seçili`}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {visibleWords.length > 0 && !allVisibleSelected && (
                  <button
                    type="button"
                    disabled={isAddingToNotebook}
                    onClick={() => {
                      setSelectedWordIds((prev) => {
                        const next = new Set(prev);
                        for (const w of visibleWords) next.add(w.id);
                        return next;
                      });
                    }}
                    className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#EAF1FF] hover:text-[#1446B8] disabled:opacity-50 transition-colors min-h-[36px]"
                  >
                    Görünenleri Seç ({visibleWords.length})
                  </button>
                )}

                {activePack.words.length > visibleWords.length && !allPackSelected && (
                  <button
                    type="button"
                    disabled={isAddingToNotebook}
                    onClick={() => {
                      setSelectedWordIds(new Set(activePack.words.map((w) => w.id)));
                    }}
                    className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#EAF1FF] hover:text-[#1446B8] disabled:opacity-50 transition-colors min-h-[36px]"
                  >
                    Tümünü Seç ({activePack.words.length})
                  </button>
                )}

                {selectedActiveWords.length > 0 && (
                  <button
                    type="button"
                    disabled={isAddingToNotebook}
                    onClick={() => setSelectedWordIds(new Set())}
                    className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD] disabled:opacity-50 transition-colors min-h-[36px]"
                  >
                    Seçimi Temizle ({selectedActiveWords.length})
                  </button>
                )}
              </div>
            </div>

            {selectedActiveWords.length > 0 && (
              <div className="rounded-2xl border border-[#BFD4FA] bg-[#F5F8FF] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs sm:text-sm font-semibold text-[#1446B8] tabular-nums">
                  {selectedActiveWords.length} kelime seçili
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedWordsToNotebook.length > 0 && (
                    <button
                      type="button"
                      disabled={isAddingToNotebook}
                      onClick={() =>
                        void handleAddPackWordsToNotebook(selectedWordsToNotebook)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] disabled:opacity-50 transition-colors min-h-[38px]"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        Seçilenleri Defterime Ekle ({selectedWordsToNotebook.length})
                      </span>
                    </button>
                  )}

                  {selectedWordsInNotebook.length > 0 && (
                    <button
                      type="button"
                      disabled={isAddingToNotebook}
                      onClick={() => {
                        if (selectedWordsInNotebook.length === 1) {
                          void handleRemovePackWordsFromNotebook(
                            selectedWordsInNotebook,
                            'selected'
                          );
                        } else {
                          setBulkConfirm({
                            type: 'notebook-remove',
                            words: selectedWordsInNotebook,
                            mode: 'selected',
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-50 transition-colors min-h-[38px]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        Seçilenleri Defterden Geri Al ({selectedWordsInNotebook.length})
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isAddingToNotebook}
                    onClick={() =>
                      setBulkConfirm({
                        type: 'pack-remove',
                        words: selectedActiveWords,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:text-[#BE123C] hover:border-[#FECDD3] hover:bg-[#FFF1F2] disabled:opacity-50 transition-colors min-h-[38px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Paketten Sil ({selectedActiveWords.length})</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              {visibleWords.map((word) => {
                const key = word.english.trim().toLowerCase();
                const isInNotebook = personalWordsByKey.has(key);
                const isAddedFromThisPack = isAddedFromActivePack(word.english);
                const isSelected = selectedWordIds.has(word.id);
                const statusTextClass =
                  word.status === 'learned'
                    ? 'text-[#16A34A]'
                    : word.status === 'learning'
                      ? 'text-[#D97706]'
                      : 'text-[#1D5CE5]';

                return (
                  <article
                    key={word.id}
                    onClick={() => toggleWordIdSelection(word.id)}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleWordIdSelection(word.id);
                      }
                    }}
                    className={`rounded-2xl border p-4 sm:p-5 shadow-[0_1px_3px_rgba(23,67,165,0.05)] transition-colors cursor-pointer select-none ${
                      isSelected
                        ? 'border-[#1D5CE5]/50 bg-[#F5F8FF]'
                        : 'border-[#E3ECF8] bg-white hover:bg-[#F8FAFF]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span
                          className="mt-0.5 p-0.5 text-[#64748B] shrink-0"
                          aria-hidden="true"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-5 h-5 text-[#1D5CE5]" />
                          ) : (
                            <Square className="w-5 h-5" />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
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

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569]">
                            {word.wordType !== 'Other' && (
                              <>
                                <span className="font-medium text-[#3E4C59]">{word.wordType}</span>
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
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        {isInNotebook ? (
                          <>
                            <span
                              title={
                                isAddedFromThisPack
                                  ? 'Bu paketten Kelime Defterine eklendi'
                                  : 'Kelime Defterine elle eklendi'
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-[#EAF1FF] px-2.5 py-1.5 text-xs font-semibold text-[#1446B8]"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Defterimde</span>
                            </span>
                            {isAddedFromThisPack && (
                              <button
                                type="button"
                                disabled={isAddingToNotebook}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleRemovePackWordsFromNotebook([word], 'single');
                                }}
                                aria-label={`${word.english} kelimesini defterden geri al`}
                                className="inline-flex items-center gap-1 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] transition-colors min-h-[40px] disabled:opacity-50"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Geri Al</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isAddingToNotebook}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleAddPackWordsToNotebook([word]);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#EAF1FF] px-2.5 py-2 text-xs font-semibold text-[#1446B8] hover:bg-[#1D5CE5] hover:text-white transition-colors min-h-[40px] disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Defterime Ekle</span>
                            <span className="sm:hidden">Defterime</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setWordToDelete(word);
                          }}
                          aria-label={`${word.english} kelimesini paketten kaldır`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#E11D48] hover:bg-[#FFF1F2] transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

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
                  </article>
                );
              })}
            </div>

            {filteredPackWords.length > visibleCount && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="rounded-xl border border-[#E3ECF8] bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#1D5CE5] hover:bg-[#EAF1FF] transition-colors min-h-[44px]"
                >
                  Daha Fazla Göster ({filteredPackWords.length - visibleWords.length} kelime daha)
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#E3ECF8] p-10 text-center">
            <p className="text-sm font-medium text-[#0F172A]">
              Aramana uygun kelime bulunamadı.
            </p>
          </div>
        )}

        <ConfirmDialog
          open={Boolean(wordToDelete)}
          title="Kelimeyi Paketten Kaldır"
          description={
            wordToDelete
              ? `"${wordToDelete.english}" kelimesini bu paketten kalıcı olarak silmek istiyor musun?`
              : ''
          }
          confirmLabel="Evet, Sil"
          onConfirm={async () => {
            if (wordToDelete) {
              await deleteWord(wordToDelete.id);
              setWordToDelete(null);
            }
          }}
          onCancel={() => setWordToDelete(null)}
        />

        <ConfirmDialog
          open={Boolean(bulkConfirm)}
          title={
            bulkConfirm?.type === 'pack-remove'
              ? 'Seçilenleri Paketten Sil'
              : 'Kelime Defterinden Geri Al'
          }
          description={
            bulkConfirm?.type === 'pack-remove'
              ? `Seçtiğin ${bulkConfirm.words.length} kelimeyi bu paketten kalıcı olarak kaldırmak istiyor musun?`
              : bulkConfirm
                ? `${bulkConfirm.words.length} kelimeyi Kelime Defterinden geri almak istiyor musun? (Paketteki kelimeler Paketlerim bölümünde kalmaya devam eder.)`
                : ''
          }
          confirmLabel={
            bulkConfirm?.type === 'pack-remove' ? 'Evet, Paketten Sil' : 'Evet, Geri Al'
          }
          onConfirm={async () => {
            if (!bulkConfirm) return;
            const current = bulkConfirm;
            setBulkConfirm(null);
            if (current.type === 'pack-remove') {
              await handleRemoveWordsFromPack(current.words);
            } else {
              await handleRemovePackWordsFromNotebook(current.words, current.mode);
            }
          }}
          onCancel={() => setBulkConfirm(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Paketlerim
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          İndirdiğin paketlerdeki kelimeler burada paket başlıkları altında ayrı ayrı listelenir.
        </p>
      </div>

      {downloadedPacks.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {downloadedPacks.map((packItem) => (
            <div
              key={packItem.category.id}
              onClick={() => {
                setSelectedPackCatId(packItem.category.id);
                setSelectedWordIds(new Set());
                setNotebookFeedback(null);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedPackCatId(packItem.category.id);
                }
              }}
              className="group cursor-pointer rounded-2xl bg-white border border-[#E3ECF8] p-5 shadow-[0_1px_3px_rgba(23,67,165,0.05)] hover:border-[#1D5CE5]/40 transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${packItem.category.color}18`,
                        color: packItem.category.color,
                      }}
                    >
                      <Package className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-[#0F172A] truncate group-hover:text-[#1446B8] transition-colors">
                        {packItem.displayName}
                      </h2>
                      <p className="text-xs font-mono text-[#64748B] tabular-nums mt-0.5">
                        {packItem.words.length} kelime indirildi
                      </p>
                    </div>
                  </div>
                </div>

                {packItem.description && (
                  <p className="mt-3 text-xs sm:text-sm text-[#475569] line-clamp-2 leading-relaxed break-words">
                    {packItem.description}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#E6EEF9] flex items-center justify-between text-xs">
                <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                  {packItem.learnedCount} öğrenildi
                </span>
                <span className="font-semibold text-[#1D5CE5]">Kelimeleri Gör →</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF1FF] text-[#1D5CE5] flex items-center justify-center mx-auto">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <p className="text-base font-semibold text-[#0F172A]">
              Henüz indirilmiş bir kelime paketin yok.
            </p>
            <p className="text-sm text-[#475569] mt-1">
              Paketler sekmesinden hazır kelime paketlerini inceleyip kelimeleri indirebilirsin.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowsePacks}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px]"
          >
            <span>Paketleri İncele</span>
          </button>
        </div>
      )}
    </div>
  );
};

interface PacksCatalogSectionProps {
  onOpenMyPacks: () => void;
  onOpenNotebook: () => void;
}

export const PacksCatalogSection: React.FC<PacksCatalogSectionProps> = ({
  onOpenMyPacks,
  onOpenNotebook,
}) => {
  const {
    words,
    categories,
    storageMode,
    addCategory,
    addWordsBulk,
    deleteWordsBulk,
    clearOperationError,
  } = useVocab();
  const activeSpeechText = useActiveSpeech();
  const isOnline = useOnlineStatus();

  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | CommonWordLevel>('all');
  const [downloadFilter, setDownloadFilter] = useState<
    'all' | 'undownloaded' | 'downloaded' | 'in_notebook'
  >('all');
  const [typeFilter, setTypeFilter] = useState<'all' | WordType>('all');
  const [page, setPage] = useState(1);

  const [selectedWordKeys, setSelectedWordKeys] = useState<Set<string>>(() => new Set());
  const [isDownloading, setIsDownloading] = useState(false);
  const [catalogBulkConfirm, setCatalogBulkConfirm] = useState<
    | { type: 'notebook-remove'; entries: CommonWordEntry[]; mode: 'selected' | 'all' }
    | { type: 'pack-remove'; entries: CommonWordEntry[]; mode: 'selected' | 'all' }
    | null
  >(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    target?: 'pack' | 'notebook';
    message: string;
  } | null>(null);

  const packCategoryIdSet = useMemo(
    () => new Set(categories.filter(isPackCategory).map((c) => c.id)),
    [categories]
  );

  const personalWordsByKey = useMemo(() => {
    const map = new Map<string, Word[]>();
    for (const w of words) {
      if (!w.categoryId || !packCategoryIdSet.has(w.categoryId)) {
        const key = w.english.trim().toLowerCase();
        const list = map.get(key) || [];
        list.push(w);
        map.set(key, list);
      }
    }
    return map;
  }, [words, packCategoryIdSet]);

  const selectedPack: WordPackDefinition | null = useMemo(
    () => WORD_PACKS.find((p) => p.id === selectedPackId) || null,
    [selectedPackId]
  );

  const packStatsById = useMemo(() => {
    const categoryByName = new Map(categories.map((c) => [c.name, c]));
    const wordsByCategoryId = new Map<string, Map<string, Word[]>>();

    for (const w of words) {
      if (!w.categoryId) continue;
      let map = wordsByCategoryId.get(w.categoryId);
      if (!map) {
        map = new Map<string, Word[]>();
        wordsByCategoryId.set(w.categoryId, map);
      }
      const key = w.english.trim().toLowerCase();
      const list = map.get(key) || [];
      list.push(w);
      map.set(key, list);
    }

    const stats = new Map<
      string,
      {
        categoryId: string | null;
        downloadedKeys: Set<string>;
        downloadedWordsByKey: Map<string, Word[]>;
        downloadedCount: number;
      }
    >();

    for (const pack of WORD_PACKS) {
      const cat = categoryByName.get(pack.categoryName) || null;
      const downloadedWordsByKey = cat
        ? wordsByCategoryId.get(cat.id) || new Map<string, Word[]>()
        : new Map<string, Word[]>();
      const downloadedKeys = new Set(downloadedWordsByKey.keys());
      let downloadedCount = 0;
      for (const item of pack.words) {
        if (downloadedKeys.has(item.english.trim().toLowerCase())) {
          downloadedCount += 1;
        }
      }
      stats.set(pack.id, {
        categoryId: cat?.id || null,
        downloadedKeys,
        downloadedWordsByKey,
        downloadedCount,
      });
    }

    return stats;
  }, [categories, words]);

  const openPackDetail = (packId: string) => {
    setSelectedPackId(packId);
    setSearchQuery('');
    setLevelFilter('all');
    setDownloadFilter('all');
    setTypeFilter('all');
    setPage(1);
    setSelectedWordKeys(new Set());
    setCatalogBulkConfirm(null);
    setFeedback(null);
  };

  const activePackStats = selectedPack ? packStatsById.get(selectedPack.id) : undefined;
  const downloadedKeySet = activePackStats?.downloadedKeys || new Set<string>();
  const downloadedWordsByKey =
    activePackStats?.downloadedWordsByKey || new Map<string, Word[]>();
  const downloadedCount = activePackStats?.downloadedCount || 0;

  const filteredEntries = useMemo(() => {
    if (!selectedPack) return [];
    const q = searchQuery.trim().toLowerCase();
    return selectedPack.words.filter((item) => {
      if (levelFilter !== 'all' && item.level !== levelFilter) return false;
      if (typeFilter !== 'all' && item.wordType !== typeFilter) return false;

      const key = item.english.trim().toLowerCase();
      const isDownloaded = downloadedKeySet.has(key);
      const isInNotebook = personalWordsByKey.has(key);
      if (downloadFilter === 'undownloaded' && isDownloaded) return false;
      if (downloadFilter === 'downloaded' && !isDownloaded) return false;
      if (downloadFilter === 'in_notebook' && !isInNotebook) return false;

      if (q) {
        return (
          item.english.toLowerCase().includes(q) ||
          item.turkish.toLowerCase().includes(q) ||
          String(item.rank) === q
        );
      }
      return true;
    });
  }, [
    selectedPack,
    searchQuery,
    levelFilter,
    typeFilter,
    downloadFilter,
    downloadedKeySet,
    personalWordsByKey,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pageEntries = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, safePage]);

  const allUndownloadedInPack = useMemo(
    () =>
      selectedPack
        ? selectedPack.words.filter(
            (item) => !downloadedKeySet.has(item.english.trim().toLowerCase())
          )
        : [],
    [selectedPack, downloadedKeySet]
  );

  const allNotInNotebookInPack = useMemo(
    () =>
      selectedPack
        ? selectedPack.words.filter(
            (item) => !personalWordsByKey.has(item.english.trim().toLowerCase())
          )
        : [],
    [selectedPack, personalWordsByKey]
  );

  const allInNotebookInPack = useMemo(
    () =>
      selectedPack
        ? selectedPack.words.filter((item) => {
            const matches =
              personalWordsByKey.get(item.english.trim().toLowerCase()) || [];
            return matches.some((personalWord) =>
              isWordAddedFromPack(personalWord, selectedPack.name)
            );
          })
        : [],
    [selectedPack, personalWordsByKey]
  );

  const selectedEntries = useMemo(
    () =>
      selectedPack
        ? selectedPack.words.filter((item) =>
            selectedWordKeys.has(item.english.trim().toLowerCase())
          )
        : [],
    [selectedPack, selectedWordKeys]
  );

  const selectedForPack = useMemo(
    () =>
      selectedEntries.filter(
        (item) => !downloadedKeySet.has(item.english.trim().toLowerCase())
      ),
    [selectedEntries, downloadedKeySet]
  );

  const selectedDownloadedInPack = useMemo(
    () =>
      selectedEntries.filter((item) =>
        downloadedKeySet.has(item.english.trim().toLowerCase())
      ),
    [selectedEntries, downloadedKeySet]
  );

  const selectedForNotebook = useMemo(
    () =>
      selectedEntries.filter(
        (item) => !personalWordsByKey.has(item.english.trim().toLowerCase())
      ),
    [selectedEntries, personalWordsByKey]
  );

  const selectedInNotebook = useMemo(
    () =>
      selectedPack
        ? selectedEntries.filter((item) => {
            const matches =
              personalWordsByKey.get(item.english.trim().toLowerCase()) || [];
            return matches.some((personalWord) =>
              isWordAddedFromPack(personalWord, selectedPack.name)
            );
          })
        : [],
    [selectedPack, selectedEntries, personalWordsByKey]
  );

  const totalSelectedCount = selectedEntries.length;

  const toggleWordSelection = (english: string) => {
    if (isDownloading) return;
    const key = english.trim().toLowerCase();

    setSelectedWordKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllOnPage = () => {
    if (isDownloading || pageEntries.length === 0) return;
    setSelectedWordKeys((prev) => {
      const next = new Set(prev);
      for (const item of pageEntries) {
        next.add(item.english.trim().toLowerCase());
      }
      return next;
    });
  };

  const clearSelection = () => {
    if (isDownloading) return;
    setSelectedWordKeys(new Set());
  };

  const handleDownloadEntries = async (
    entries: CommonWordEntry[],
    mode: 'selected' | 'all'
  ) => {
    if (!selectedPack || isDownloading) return;

    const remainingEntries = entries.filter(
      (item) => !downloadedKeySet.has(item.english.trim().toLowerCase())
    );
    if (remainingEntries.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Seçilen kelimelerin tamamı bu pakette zaten indirilmiş.',
      });
      return;
    }

    const isOfflineInSupabase =
      storageMode === 'supabase' &&
      (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));
    if (isOfflineInSupabase) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message: 'İnternet bağlantısı yok. Çevrimdışıyken paket indirilemez.',
      });
      return;
    }

    setIsDownloading(true);
    setFeedback(null);
    clearOperationError();

    try {
      let packCategory = categories.find((c) => c.name === selectedPack.categoryName);
      if (!packCategory) {
        packCategory = await addCategory({
          name: selectedPack.categoryName,
          description: selectedPack.description,
          color: selectedPack.color,
        });
      }

      const inputs: WordInput[] = remainingEntries.map((item) => ({
        english: item.english,
        turkish: item.turkish,
        wordType: item.wordType,
        exampleEn: item.exampleEn,
        exampleTr: item.exampleTr,
        note: `${selectedPack.name} paketi (#${item.rank} · ${item.level})`,
        categoryId: packCategory.id,
        status: 'new',
      }));

      const addedCount = await addWordsBulk(inputs, {
        packCategoryId: packCategory.id,
      });

      setSelectedWordKeys((prev) => {
        if (mode === 'all') return new Set();
        const next = new Set(prev);
        for (const item of remainingEntries) {
          next.delete(item.english.trim().toLowerCase());
        }
        return next;
      });

      setFeedback({
        type: 'success',
        target: 'pack',
        message:
          addedCount > 0
            ? `${addedCount} kelime "${selectedPack.name}" paketine indirildi.`
            : 'Seçilen kelimeler zaten indirilmiş.',
      });
    } catch (err) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Paket kelimeleri indirilemedi. Lütfen tekrar dene.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleAddEntriesToNotebook = async (
    entries: CommonWordEntry[],
    mode: 'single' | 'selected' | 'all'
  ) => {
    if (!selectedPack || isDownloading) return;

    const toAdd = entries.filter(
      (item) => !personalWordsByKey.has(item.english.trim().toLowerCase())
    );
    if (toAdd.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Seçilen kelimeler zaten Kelime Defterinde bulunuyor.',
      });
      return;
    }

    const isOfflineInSupabase =
      storageMode === 'supabase' &&
      (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));
    if (isOfflineInSupabase) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message: 'İnternet bağlantısı yok. Çevrimdışıyken deftere ekleme yapılamaz.',
      });
      return;
    }

    setIsDownloading(true);
    setFeedback(null);
    clearOperationError();

    try {
      const inputs: WordInput[] = toAdd.map((item) => ({
        english: item.english,
        turkish: item.turkish,
        wordType: item.wordType,
        exampleEn: item.exampleEn,
        exampleTr: item.exampleTr,
        note: buildPackNotebookNote(
          selectedPack.name,
          `#${item.rank} · ${item.level}`
        ),
        categoryId: null,
        status: 'new',
      }));

      const addedCount = await addWordsBulk(inputs);

      if (mode === 'selected' || mode === 'all') {
        setSelectedWordKeys((prev) => {
          if (mode === 'all') return new Set();
          const next = new Set(prev);
          for (const item of toAdd) {
            next.delete(item.english.trim().toLowerCase());
          }
          return next;
        });
      }

      setFeedback({
        type: 'success',
        target: 'notebook',
        message:
          addedCount > 0
            ? `${addedCount} kelime Kelime Defterine eklendi.`
            : 'Seçilen kelimeler zaten Kelime Defterinde bulunuyor.',
      });
    } catch (err) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Kelimeler deftere eklenemedi. Lütfen tekrar dene.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleRemoveEntriesFromNotebook = async (
    entries: CommonWordEntry[],
    mode: 'single' | 'selected' | 'all'
  ) => {
    if (!selectedPack || isDownloading) return;

    const idsToRemove: string[] = [];
    const seenIds = new Set<string>();
    for (const item of entries) {
      const matches = personalWordsByKey.get(item.english.trim().toLowerCase()) || [];
      for (const personalWord of matches) {
        if (
          isWordAddedFromPack(personalWord, selectedPack.name) &&
          !seenIds.has(personalWord.id)
        ) {
          seenIds.add(personalWord.id);
          idsToRemove.push(personalWord.id);
        }
      }
    }

    if (idsToRemove.length === 0) {
      setFeedback({
        type: 'error',
        message:
          'Bu paketten Kelime Defterine eklenmiş kelime bulunamadı (elle eklenen kelimelere dokunulmaz).',
      });
      return;
    }

    const isOfflineInSupabase =
      storageMode === 'supabase' &&
      (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));
    if (isOfflineInSupabase) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message: 'İnternet bağlantısı yok. Çevrimdışıyken defterden geri alma yapılamaz.',
      });
      return;
    }

    setIsDownloading(true);
    setFeedback(null);
    clearOperationError();

    try {
      const removedCount = await deleteWordsBulk(idsToRemove);

      if (mode === 'selected' || mode === 'all') {
        setSelectedWordKeys((prev) => {
          if (mode === 'all') return new Set();
          const next = new Set(prev);
          for (const item of entries) {
            next.delete(item.english.trim().toLowerCase());
          }
          return next;
        });
      }

      setFeedback({
        type: 'success',
        target: 'notebook',
        message:
          removedCount === 1
            ? `"${entries[0].english}" Kelime Defterinden geri alındı.`
            : `${removedCount} kelime Kelime Defterinden geri alındı.`,
      });
    } catch (err) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Kelimeler defterden geri alınamadı. Lütfen tekrar dene.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleRemoveEntriesFromPack = async (
    entries: CommonWordEntry[],
    mode: 'selected' | 'all'
  ) => {
    if (!selectedPack || isDownloading) return;

    const idsToRemove: string[] = [];
    const seenIds = new Set<string>();
    for (const item of entries) {
      const matches = downloadedWordsByKey.get(item.english.trim().toLowerCase()) || [];
      for (const packWord of matches) {
        if (!seenIds.has(packWord.id)) {
          seenIds.add(packWord.id);
          idsToRemove.push(packWord.id);
        }
      }
    }

    if (idsToRemove.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Seçilen kelimeler bu pakette indirilmiş görünmüyor.',
      });
      return;
    }

    const isOfflineInSupabase =
      storageMode === 'supabase' &&
      (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false));
    if (isOfflineInSupabase) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message: 'İnternet bağlantısı yok. Çevrimdışıyken paketten kaldırma yapılamaz.',
      });
      return;
    }

    setIsDownloading(true);
    setFeedback(null);
    clearOperationError();

    try {
      const removedCount = await deleteWordsBulk(idsToRemove);
      setSelectedWordKeys((prev) => {
        if (mode === 'all') return new Set();
        const next = new Set(prev);
        for (const item of entries) {
          next.delete(item.english.trim().toLowerCase());
        }
        return next;
      });
      setFeedback({
        type: 'success',
        target: 'pack',
        message: `${removedCount} kelime "${selectedPack.name}" paketinden kaldırıldı.`,
      });
    } catch (err) {
      clearOperationError();
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Kelimeler paketten kaldırılamadı. Lütfen tekrar dene.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  // ---------- PACK DETAIL VIEW ----------
  if (selectedPack) {
    const isEmptyPack = selectedPack.words.length === 0;
    const progressPct =
      selectedPack.words.length > 0
        ? Math.round((downloadedCount / selectedPack.words.length) * 100)
        : 0;
    const allOnPageSelected =
      pageEntries.length > 0 &&
      pageEntries.every((item) =>
        selectedWordKeys.has(item.english.trim().toLowerCase())
      );

    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setSelectedPackId(null)}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Paketlere Dön</span>
        </button>

        {/* Pack Header */}
        <section className="rounded-3xl bg-white border border-[#E3ECF8] p-5 sm:p-6 shadow-[0_8px_24px_-8px_rgba(23,67,165,0.07)] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `${selectedPack.color}18`,
                  color: selectedPack.color,
                }}
              >
                <Package className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] break-words">
                  {selectedPack.name}
                </h1>
                <p className="text-sm text-[#475569] mt-1">{selectedPack.description}</p>
                {!isEmptyPack && (
                  <p className="text-xs font-mono text-[#64748B] mt-2 tabular-nums">
                    {downloadedCount} / {selectedPack.words.length} kelime indirildi (%{progressPct})
                    {allInNotebookInPack.length > 0 &&
                      ` · ${allInNotebookInPack.length} defterinde`}
                  </p>
                )}
              </div>
            </div>

            {!isEmptyPack && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={selectedForPack.length === 0 || isDownloading}
                  onClick={() => void handleDownloadEntries(selectedForPack, 'selected')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#BFD4FA] bg-[#EAF1FF] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1446B8] hover:bg-[#DCE8FC] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {isDownloading
                      ? 'İşleniyor...'
                      : `Seçilenleri İndir (${selectedForPack.length})`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={allUndownloadedInPack.length === 0 || isDownloading}
                  onClick={() => void handleDownloadEntries(allUndownloadedInPack, 'all')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#1446B8] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {allUndownloadedInPack.length === 0
                      ? 'Tümü İndirildi'
                      : isDownloading
                        ? 'İndiriliyor...'
                        : 'Tümünü İndir'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={allNotInNotebookInPack.length === 0 || isDownloading}
                  onClick={() =>
                    void handleAddEntriesToNotebook(allNotInNotebookInPack, 'all')
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0F172A] hover:border-[#1D5CE5] hover:text-[#1446B8] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-[#1D5CE5]" />
                  <span>
                    {allNotInNotebookInPack.length === 0
                      ? 'Tümü Defterimde'
                      : `Tümünü Defterime Ekle (${allNotInNotebookInPack.length})`}
                  </span>
                </button>

                {allInNotebookInPack.length > 0 && (
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => {
                      if (allInNotebookInPack.length === 1) {
                        void handleRemoveEntriesFromNotebook(allInNotebookInPack, 'all');
                      } else {
                        setCatalogBulkConfirm({
                          type: 'notebook-remove',
                          entries: allInNotebookInPack,
                          mode: 'all',
                        });
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#BE123C] hover:bg-[#FFE4E6] disabled:opacity-50 transition-colors min-h-[44px] whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Defterden Geri Al ({allInNotebookInPack.length})</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {!isEmptyPack && (
            <div className="w-full h-2.5 rounded-full bg-[#EAF1FF] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1D5CE5] to-[#60A5FA] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </section>

        {isEmptyPack ? (
          <div className="rounded-3xl bg-white border border-[#E3ECF8] p-10 sm:p-14 text-center space-y-2 shadow-[0_6px_20px_-6px_rgba(23,67,165,0.05)]">
            <p className="font-display text-xl font-bold text-[#0F172A]">Yakında</p>
            <p className="text-sm text-[#475569]">
              Bu paket için kelimeler hazırlanıyor. Çok yakında indirilebilir olacak.
            </p>
          </div>
        ) : (
          <>
            {/* Feedback Banner */}
            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm ${
                  feedback.type === 'error'
                    ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                }`}
              >
                <span className="font-medium break-words">{feedback.message}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {feedback.type === 'success' && (
                    <button
                      type="button"
                      onClick={
                        feedback.target === 'notebook' ? onOpenNotebook : onOpenMyPacks
                      }
                      className="font-semibold underline underline-offset-2 whitespace-nowrap hover:text-[#0F172A]"
                    >
                      {feedback.target === 'notebook'
                        ? 'Defterimde Gör'
                        : 'Paketlerimde Gör'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    aria-label="Bildirimi kapat"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-black/5"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Search & Filters */}
            <section className="rounded-3xl bg-white border border-[#E3ECF8] p-4 shadow-[0_6px_20px_-6px_rgba(23,67,165,0.05)] space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Kelime, Türkçe anlam veya sıra no (#1-1000) ara..."
                    className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] pl-10 pr-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
                  />
                </div>

                <select
                  value={downloadFilter}
                  onChange={(e) => {
                    setDownloadFilter(
                      e.target.value as
                        | 'all'
                        | 'undownloaded'
                        | 'downloaded'
                        | 'in_notebook'
                    );
                    setPage(1);
                  }}
                  aria-label="İndirilme durumuna göre filtrele"
                  className="rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2 text-xs sm:text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] min-h-[44px]"
                >
                  <option value="all">Tüm Durumlar</option>
                  <option value="undownloaded">İndirilmemişler</option>
                  <option value="downloaded">İndirilenler</option>
                  <option value="in_notebook">Defterimde Olanlar</option>
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value as 'all' | WordType);
                    setPage(1);
                  }}
                  aria-label="Kelime türüne göre filtrele"
                  className="rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2 text-xs sm:text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] min-h-[44px]"
                >
                  <option value="all">Tüm Türler</option>
                  {WORD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {LEVEL_FILTERS.map((lvl) => {
                  const active = levelFilter === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => {
                        setLevelFilter(lvl.id);
                        setPage(1);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] ${
                        active
                          ? 'bg-[#1D5CE5] text-white'
                          : 'bg-[#F5F8FD] text-[#475569] hover:text-[#0F172A] hover:bg-[#EAF1FF]'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Selection Helpers */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-xs font-medium text-[#64748B] tabular-nums">
                {filteredEntries.length} kelime · Sayfa {safePage} / {totalPages}
                {totalSelectedCount > 0 && ` · ${totalSelectedCount} seçili`}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {pageEntries.length > 0 && !allOnPageSelected && (
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={selectAllOnPage}
                    className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#EAF1FF] hover:text-[#1446B8] disabled:opacity-50 transition-colors min-h-[36px]"
                  >
                    Bu Sayfadakileri Seç ({pageEntries.length})
                  </button>
                )}

                {totalSelectedCount > 0 && (
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={clearSelection}
                    className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD] disabled:opacity-50 transition-colors min-h-[36px]"
                  >
                    Seçimi Temizle ({totalSelectedCount})
                  </button>
                )}
              </div>
            </div>

            {totalSelectedCount > 0 && (
              <div className="rounded-2xl border border-[#BFD4FA] bg-[#F5F8FF] p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs sm:text-sm font-semibold text-[#1446B8] tabular-nums">
                  {totalSelectedCount} kelime seçili
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedForNotebook.length > 0 && (
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() =>
                        void handleAddEntriesToNotebook(selectedForNotebook, 'selected')
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] disabled:opacity-50 transition-colors min-h-[38px]"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        Seçilenleri Defterime Ekle ({selectedForNotebook.length})
                      </span>
                    </button>
                  )}

                  {selectedInNotebook.length > 0 && (
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => {
                        if (selectedInNotebook.length === 1) {
                          void handleRemoveEntriesFromNotebook(
                            selectedInNotebook,
                            'selected'
                          );
                        } else {
                          setCatalogBulkConfirm({
                            type: 'notebook-remove',
                            entries: selectedInNotebook,
                            mode: 'selected',
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-50 transition-colors min-h-[38px]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        Seçilenleri Defterden Geri Al ({selectedInNotebook.length})
                      </span>
                    </button>
                  )}

                  {selectedDownloadedInPack.length > 0 && (
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() =>
                        setCatalogBulkConfirm({
                          type: 'pack-remove',
                          entries: selectedDownloadedInPack,
                          mode: 'selected',
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:text-[#BE123C] hover:border-[#FECDD3] hover:bg-[#FFF1F2] disabled:opacity-50 transition-colors min-h-[38px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Paketten Kaldır ({selectedDownloadedInPack.length})</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Word List */}
            <section className="rounded-3xl bg-white border border-[#E3ECF8] shadow-[0_8px_24px_-8px_rgba(23,67,165,0.06)] overflow-hidden divide-y divide-[#F1F5FB]">
              {pageEntries.map((item) => {
                const key = item.english.trim().toLowerCase();
                const isDownloaded = downloadedKeySet.has(key);
                const notebookMatches = personalWordsByKey.get(key) || [];
                const isInNotebook = notebookMatches.length > 0;
                const isAddedFromThisPack = notebookMatches.some((personalWord) =>
                  isWordAddedFromPack(personalWord, selectedPack.name)
                );
                const isSelected = selectedWordKeys.has(key);
                const isSpeakingWord =
                  activeSpeechText === item.english.replace(/\s+/g, ' ').trim();

                return (
                  <div
                    key={item.rank}
                    onClick={() => toggleWordSelection(item.english)}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleWordSelection(item.english);
                      }
                    }}
                    className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer select-none ${
                      isSelected
                        ? 'bg-[#F5F8FF]'
                        : isDownloaded
                          ? 'bg-[#FAFCFB] hover:bg-[#F3F8FF]'
                          : 'hover:bg-[#F8FAFF]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="p-1 text-[#64748B] shrink-0"
                        aria-hidden="true"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5 text-[#1D5CE5]" />
                        ) : (
                          <Square className="w-5 h-5" />
                        )}
                      </span>

                      <span className="font-mono text-xs font-medium text-[#64748B] tabular-nums w-9 shrink-0">
                        #{item.rank}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display text-base font-bold text-[#0F172A] truncate">
                            {item.english}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void speakEnglish(item.english, { mode: 'word' });
                            }}
                            aria-label={`${item.english} telaffuzunu dinle`}
                            className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                              isSpeakingWord
                                ? 'bg-[#1D5CE5] text-white'
                                : 'text-[#64748B] hover:text-[#1D5CE5] hover:bg-[#EAF1FF]'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs sm:text-sm text-[#475569] truncate">
                          {item.turkish}
                          <span className="mx-1.5 text-[#CBD5E1]">·</span>
                          <span className="text-[#64748B] text-xs">
                            {item.wordType} · {item.level}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                      {isDownloaded && (
                        <span className="inline-flex items-center gap-1 rounded-xl bg-[#ECFDF5] px-2.5 py-1.5 text-xs font-semibold text-[#059669]">
                          <Check className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">İndirildi</span>
                        </span>
                      )}

                      {isInNotebook ? (
                        <>
                          <span
                            title={
                              isAddedFromThisPack
                                ? 'Bu paketten Kelime Defterine eklendi'
                                : 'Kelime Defterine elle eklendi'
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-[#EAF1FF] px-2.5 py-1.5 text-xs font-semibold text-[#1446B8]"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Defterimde</span>
                          </span>
                          {isAddedFromThisPack && (
                            <button
                              type="button"
                              disabled={isDownloading}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRemoveEntriesFromNotebook([item], 'single');
                              }}
                              aria-label={`${item.english} kelimesini defterden geri al`}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-2.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] transition-colors min-h-[40px] disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Geri Al</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleAddEntriesToNotebook([item], 'single');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#EAF1FF] px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#1446B8] hover:bg-[#1D5CE5] hover:text-white transition-colors min-h-[40px] disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Defterime Ekle</span>
                          <span className="sm:hidden">Defterime</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {pageEntries.length === 0 && (
                <div className="px-5 py-12 text-center">
                  <p className="text-sm font-medium text-[#0F172A]">
                    Aramana uygun kelime bulunamadı.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setLevelFilter('all');
                      setDownloadFilter('all');
                      setTypeFilter('all');
                      setPage(1);
                    }}
                    className="mt-3 text-xs font-semibold text-[#1D5CE5] hover:underline"
                  >
                    Filtreleri Temizle
                  </button>
                </div>
              )}
            </section>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E3ECF8] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0F172A] hover:bg-[#EAF1FF] disabled:opacity-45 min-h-[44px]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Önceki</span>
                </button>

                <span className="font-mono text-xs sm:text-sm font-medium text-[#475569] tabular-nums">
                  Sayfa {safePage} / {totalPages}
                </span>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E3ECF8] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0F172A] hover:bg-[#EAF1FF] disabled:opacity-45 min-h-[44px]"
                >
                  <span>Sonraki</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}

        <ConfirmDialog
          open={Boolean(catalogBulkConfirm)}
          title={
            catalogBulkConfirm?.type === 'pack-remove'
              ? 'Seçilenleri Paketten Kaldır'
              : 'Kelime Defterinden Geri Al'
          }
          description={
            catalogBulkConfirm?.type === 'pack-remove'
              ? `Seçtiğin ${catalogBulkConfirm.entries.length} kelimeyi "${selectedPack.name}" paketinden kaldırmak istiyor musun?`
              : catalogBulkConfirm
                ? `${catalogBulkConfirm.entries.length} kelimeyi Kelime Defterinden geri almak istiyor musun? (Paketteki kelimeler etkilenmez.)`
                : ''
          }
          confirmLabel={
            catalogBulkConfirm?.type === 'pack-remove'
              ? 'Evet, Paketten Kaldır'
              : 'Evet, Geri Al'
          }
          onConfirm={async () => {
            if (!catalogBulkConfirm) return;
            const current = catalogBulkConfirm;
            setCatalogBulkConfirm(null);
            if (current.type === 'pack-remove') {
              await handleRemoveEntriesFromPack(current.entries, current.mode);
            } else {
              await handleRemoveEntriesFromNotebook(current.entries, current.mode);
            }
          }}
          onCancel={() => setCatalogBulkConfirm(null)}
        />
      </div>
    );
  }

  // ---------- PACKS CATALOG GRID ----------
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Kelime Paketleri
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Hazır kelime paketlerini incele, istediğin kelimeleri seçerek veya tek seferde indir.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {WORD_PACKS.map((pack) => {
          const stat = packStatsById.get(pack.id);
          const downloaded = stat?.downloadedCount || 0;
          const total = pack.words.length;
          const isEmpty = total === 0;
          const pct = total > 0 ? Math.round((downloaded / total) * 100) : 0;

          return (
            <div
              key={pack.id}
              onClick={() => openPackDetail(pack.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openPackDetail(pack.id);
                }
              }}
              className="group cursor-pointer rounded-2xl bg-white border border-[#E3ECF8] p-5 shadow-[0_1px_3px_rgba(23,67,165,0.05)] hover:border-[#1D5CE5]/40 transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${pack.color}18`,
                        color: pack.color,
                      }}
                    >
                      <Package className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-bold text-[#0F172A] truncate group-hover:text-[#1446B8] transition-colors">
                        {pack.name}
                      </h2>
                      <p className="text-xs font-mono text-[#64748B] tabular-nums mt-0.5">
                        {isEmpty ? 'Yakında' : `${total} kelime`}
                      </p>
                    </div>
                  </div>

                  {isEmpty ? (
                    <span className="rounded-lg bg-[#F5F8FD] border border-[#E3ECF8] px-2.5 py-1 text-xs font-semibold text-[#64748B] shrink-0">
                      Yakında
                    </span>
                  ) : (
                    <span className="rounded-lg bg-[#EAF1FF] px-2.5 py-1 text-xs font-semibold text-[#1446B8] tabular-nums shrink-0">
                      %{pct}
                    </span>
                  )}
                </div>

                <p className="mt-3 text-xs sm:text-sm text-[#475569] leading-relaxed break-words">
                  {pack.description}
                </p>
              </div>

              <div className="space-y-2.5">
                {!isEmpty && (
                  <div className="w-full h-2 rounded-full bg-[#EAF1FF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1D5CE5] to-[#60A5FA] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}

                <div className="pt-2 border-t border-[#E6EEF9] flex items-center justify-between text-xs">
                  <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                    {isEmpty ? 'Yakında eklenecek' : `${downloaded} / ${total} indirildi`}
                  </span>
                  <span className="font-semibold text-[#1D5CE5]">Paketi Aç →</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

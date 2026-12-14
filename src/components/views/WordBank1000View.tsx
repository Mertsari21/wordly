import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Search,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useVocab, type WordInput } from '../../context/VocabContext';
import {
  TOP_1000_WORDS,
  type CommonWordEntry,
  type CommonWordLevel,
} from '../../data/top1000Words';
import { useActiveSpeech } from '../../hooks/useActiveSpeech';
import { WORD_TYPES, type WordType } from '../../types/vocab';
import { speakEnglish } from '../../utils/speech';

const PAGE_SIZE = 50;

const LEVEL_FILTERS: { id: 'all' | CommonWordLevel; label: string }[] = [
  { id: 'all', label: 'Tümü (1000)' },
  { id: 'A1', label: 'A1 · 1-250' },
  { id: 'A2', label: 'A2 · 251-500' },
  { id: 'B1', label: 'B1 · 501-750' },
  { id: 'B2', label: 'B2 · 751-1000' },
];

interface WordBank1000ViewProps {
  onShowNotebook?: () => void;
}

export const WordBank1000View: React.FC<WordBank1000ViewProps> = ({
  onShowNotebook,
}) => {
  const { words, categories, addWordsBulk, setActiveView } = useVocab();
  const activeSpeechText = useActiveSpeech();

  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | CommonWordLevel>('all');
  const [addedFilter, setAddedFilter] = useState<'all' | 'unadded' | 'added'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | WordType>('all');
  const [page, setPage] = useState(1);

  // Target Category for newly auto-added words
  const [targetCategoryId, setTargetCategoryId] = useState<string>('');
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [draftCategoryId, setDraftCategoryId] = useState<string>('');

  // Multi-select & Feedback
  const [selectedWords, setSelectedWords] = useState<Set<string>>(new Set());
  const [isAdding, setIsAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isCategoryPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCategoryPickerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCategoryPickerOpen]);

  useEffect(() => {
    if (!isCategoryPickerOpen) return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, [isCategoryPickerOpen]);

  const existingWordSet = useMemo(() => {
    const set = new Set<string>();
    for (const w of words) {
      set.add(w.english.trim().toLowerCase());
    }
    return set;
  }, [words]);

  const totalAddedFromBank = useMemo(() => {
    let count = 0;
    for (const item of TOP_1000_WORDS) {
      if (existingWordSet.has(item.english.toLowerCase())) {
        count += 1;
      }
    }
    return count;
  }, [existingWordSet]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TOP_1000_WORDS.filter((item) => {
      if (levelFilter !== 'all' && item.level !== levelFilter) return false;
      if (typeFilter !== 'all' && item.wordType !== typeFilter) return false;

      const isAdded = existingWordSet.has(item.english.toLowerCase());
      if (addedFilter === 'unadded' && isAdded) return false;
      if (addedFilter === 'added' && !isAdded) return false;

      if (q) {
        return (
          item.english.toLowerCase().includes(q) ||
          item.turkish.toLowerCase().includes(q) ||
          String(item.rank) === q
        );
      }
      return true;
    });
  }, [searchQuery, levelFilter, typeFilter, addedFilter, existingWordSet]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pageEntries = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, safePage]);

  const unaddedOnPage = useMemo(
    () =>
      pageEntries.filter(
        (item) => !existingWordSet.has(item.english.toLowerCase())
      ),
    [pageEntries, existingWordSet]
  );

  const nextTenUnadded = useMemo(
    () =>
      filteredEntries
        .filter((item) => !existingWordSet.has(item.english.toLowerCase()))
        .slice(0, 10),
    [filteredEntries, existingWordSet]
  );

  const selectedTargetCategory = useMemo(
    () => categories.find((c) => c.id === targetCategoryId) || null,
    [categories, targetCategoryId]
  );

  const openCategoryPicker = () => {
    setDraftCategoryId(selectedTargetCategory ? selectedTargetCategory.id : '');
    setIsCategoryPickerOpen(true);
  };

  const confirmCategoryPicker = () => {
    setTargetCategoryId(draftCategoryId);
    setIsCategoryPickerOpen(false);
  };

  const buildWordInput = (item: CommonWordEntry): WordInput => ({
    english: item.english,
    turkish: item.turkish,
    wordType: item.wordType,
    exampleEn: item.exampleEn,
    exampleTr: item.exampleTr,
    note: `En sık kullanılan 1000 kelime (#${item.rank} · ${item.level})`,
    categoryId: selectedTargetCategory ? selectedTargetCategory.id : null,
    status: 'new',
  });

  const handleAddEntries = async (entries: CommonWordEntry[], label?: string) => {
    if (entries.length === 0 || isAdding) return;
    setIsAdding(true);
    try {
      const inputs = entries.map(buildWordInput);
      const count = await addWordsBulk(inputs);
      if (count > 0) {
        setSelectedWords((prev) => {
          const next = new Set(prev);
          for (const e of entries) next.delete(e.english.toLowerCase());
          return next;
        });
        setFeedback(
          label || `${count} kelime notlarına otomatik olarak eklendi.`
        );
      } else {
        setFeedback('Seçilen kelimeler zaten notlarında bulunuyor.');
      }
    } finally {
      setIsAdding(false);
    }
  };

  const toggleSelectWord = (english: string) => {
    const key = english.toLowerCase();
    setSelectedWords((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectedUnaddedEntries = useMemo(
    () =>
      TOP_1000_WORDS.filter(
        (item) =>
          selectedWords.has(item.english.toLowerCase()) &&
          !existingWordSet.has(item.english.toLowerCase())
      ),
    [selectedWords, existingWordSet]
  );

  const progressPct = Math.round((totalAddedFromBank / TOP_1000_WORDS.length) * 100);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            En Sık Kullanılan 1000 Kelime
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            İngilizcede en yaygın kullanılan 1000 kelimeyi dinle ve tek dokunuşla notlarına otomatik ekle.
          </p>
        </div>

        {!onShowNotebook && (
          <button
            type="button"
            onClick={() => setActiveView('words')}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white border border-[#E3ECF8] px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:border-[#BFD4FA] hover:text-[#1D5CE5] transition-colors min-h-[44px] self-start sm:self-auto whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#1D5CE5]" />
            <span>Kelime Defterim ({words.length})</span>
          </button>
        )}
      </div>

      {/* Progress & Quick Auto-Add Banner */}
      <section className="rounded-3xl bg-white border border-[#E3ECF8] p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(23,67,165,0.07)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#EAF1FF] text-[#1D5CE5] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display text-lg font-bold text-[#0F172A] tabular-nums">
                {totalAddedFromBank} / {TOP_1000_WORDS.length} kelime notlarında
              </p>
              <p className="text-xs text-[#64748B]">
                %{progressPct} tamamlandı · Eklenen kelimeler anında flashcard ve defterine işlenir
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={nextTenUnadded.length === 0 || isAdding}
            onClick={() =>
              void handleAddEntries(
                nextTenUnadded,
                `Sıradaki ${nextTenUnadded.length} kelime notlarına eklendi.`
              )
            }
            className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#1D5CE5] to-[#2B6EF2] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_6px_16px_-4px_rgba(29,92,229,0.4)] hover:from-[#164BC4] hover:to-[#1D5CE5] disabled:opacity-50 transition-all min-h-[44px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>
              {nextTenUnadded.length > 0
                ? `Sonraki ${nextTenUnadded.length} Kelimeyi Oto Ekle`
                : 'Tümü Notlarında'}
            </span>
          </button>
        </div>

        <div className="w-full h-2.5 rounded-full bg-[#EAF1FF] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#1D5CE5] to-[#60A5FA] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Auto-Add Target Category */}
        <div className="pt-2 border-t border-[#EEF3FB] flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs">
          <div className="flex items-center gap-2 shrink-0">
            <Layers className="w-4 h-4 text-[#1D5CE5] shrink-0" />
            <span className="font-semibold text-[#0F172A] whitespace-nowrap">
              Eklenecek Kategori:
            </span>
          </div>

          <button
            type="button"
            onClick={openCategoryPicker}
            aria-haspopup="dialog"
            aria-expanded={isCategoryPickerOpen}
            className="w-full sm:w-auto sm:min-w-[220px] sm:max-w-xs min-w-0 flex items-center justify-between gap-2 rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2 text-xs font-medium text-[#0F172A] hover:border-[#BFD4FA] hover:bg-white focus:outline-none focus:border-[#1D5CE5] transition-colors min-h-[44px]"
          >
            <span className="flex items-center gap-2 min-w-0">
              {selectedTargetCategory ? (
                <>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: selectedTargetCategory.color }}
                  />
                  <span className="truncate">{selectedTargetCategory.name}</span>
                </>
              ) : (
                <span className="truncate">Kategorisiz (Genel)</span>
              )}
            </span>
            <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" />
          </button>
        </div>
      </section>

      {/* Confirmation Banner */}
      {feedback && (
        <div className="rounded-2xl bg-[#EAF1FF] border border-[#BFD4FA] px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-[#1446B8]">
          <span className="font-medium">{feedback}</span>
          <button
            type="button"
            onClick={() => (onShowNotebook ? onShowNotebook() : setActiveView('words'))}
            className="font-semibold underline underline-offset-2 whitespace-nowrap hover:text-[#0F172A]"
          >
            Notlarımda Gör
          </button>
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
            value={addedFilter}
            onChange={(e) => {
              setAddedFilter(e.target.value as 'all' | 'unadded' | 'added');
              setPage(1);
            }}
            aria-label="Eklenme durumuna göre filtrele"
            className="rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2 text-xs sm:text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] min-h-[44px]"
          >
            <option value="all">Tüm Durumlar</option>
            <option value="unadded">Sadece Eklenmemişler</option>
            <option value="added">Notlarımda Olanlar</option>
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

        {/* Level Tabs */}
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

      {/* Bulk Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs font-medium text-[#64748B] tabular-nums">
          {filteredEntries.length} kelime gösteriliyor · Sayfa {safePage} / {totalPages}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {selectedUnaddedEntries.length > 0 && (
            <button
              type="button"
              disabled={isAdding}
              onClick={() =>
                void handleAddEntries(
                  selectedUnaddedEntries,
                  `Seçilen ${selectedUnaddedEntries.length} kelime notlarına eklendi.`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#164BC4] min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Seçilenleri Ekle ({selectedUnaddedEntries.length})</span>
            </button>
          )}

          {unaddedOnPage.length > 0 && (
            <button
              type="button"
              disabled={isAdding}
              onClick={() =>
                void handleAddEntries(
                  unaddedOnPage,
                  `Bu sayfadaki ${unaddedOnPage.length} kelime notlarına eklendi.`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EAF1FF] px-3.5 py-2 text-xs font-semibold text-[#1446B8] hover:bg-[#DCE8FC] min-h-[40px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Bu Sayfadakileri Ekle ({unaddedOnPage.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Word List */}
      <section className="rounded-3xl bg-white border border-[#E3ECF8] shadow-[0_8px_24px_-8px_rgba(23,67,165,0.06)] overflow-hidden divide-y divide-[#F1F5FB]">
        {pageEntries.map((item) => {
          const isAdded = existingWordSet.has(item.english.toLowerCase());
          const isSelected = selectedWords.has(item.english.toLowerCase());
          const isSpeakingWord =
            activeSpeechText === item.english.replace(/\s+/g, ' ').trim();

          return (
            <div
              key={item.rank}
              className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8FAFF] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {!isAdded ? (
                  <button
                    type="button"
                    onClick={() => toggleSelectWord(item.english)}
                    aria-label={`${item.english} kelimesini seç`}
                    className="text-[#64748B] hover:text-[#1D5CE5] p-1 shrink-0"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-5 h-5 text-[#1D5CE5]" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>
                ) : (
                  <span
                    className="w-7 h-7 flex items-center justify-center text-[#059669] shrink-0"
                    aria-hidden="true"
                  >
                    <Check className="w-4 h-4" />
                  </span>
                )}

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
                      onClick={() => void speakEnglish(item.english, { mode: 'word' })}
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

              {isAdded ? (
                <span className="inline-flex items-center gap-1 rounded-xl bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#059669] shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Notlarımda</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isAdding}
                  onClick={() =>
                    void handleAddEntries(
                      [item],
                      `"${item.english}" notlarına eklendi.`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#EAF1FF] px-3.5 py-2 text-xs font-semibold text-[#1446B8] hover:bg-[#1D5CE5] hover:text-white transition-colors min-h-[40px] shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ekle</span>
                </button>
              )}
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
                setAddedFilter('all');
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

      {/* Target Category Picker Modal */}
      {isCategoryPickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9998] flex items-end sm:items-center justify-center bg-[#0F172A]/45 backdrop-blur-xs sm:p-4 overscroll-none"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsCategoryPickerOpen(false);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="bank-cat-picker-title"
              className="w-full sm:max-w-md max-h-[85dvh] grid grid-rows-[auto_minmax(0,1fr)_auto] rounded-t-3xl sm:rounded-2xl bg-white border border-[#E3ECF8] shadow-2xl overflow-hidden"
            >
              <div className="shrink-0">
                <div className="sm:hidden flex justify-center pt-3 pb-1">
                  <div className="w-10 h-1.5 rounded-full bg-[#D8D4C9]" />
                </div>
                <div className="flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-[#E3ECF8]">
                  <div className="min-w-0 pr-2">
                    <h2
                      id="bank-cat-picker-title"
                      className="text-base font-semibold text-[#0F172A]"
                    >
                      Eklenecek Kategoriyi Seç
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Yeni eklenecek kelimeler bu kategoriye atanır
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCategoryPickerOpen(false)}
                    aria-label="Kapat"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FB] transition-colors shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-2">
                <button
                  type="button"
                  onClick={() => setDraftCategoryId('')}
                  className={`w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors min-h-[48px] ${
                    draftCategoryId === ''
                      ? 'border-[#1D5CE5] bg-[#EAF1FF] text-[#1446B8]'
                      : 'border-[#E3ECF8] bg-[#F5F8FD] text-[#0F172A] hover:border-[#BFD4FA]'
                  }`}
                >
                  <span className="truncate">Kategorisiz (Genel)</span>
                  {draftCategoryId === '' && (
                    <Check className="w-4 h-4 text-[#1D5CE5] shrink-0" />
                  )}
                </button>

                {categories.map((cat) => {
                  const selected = draftCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setDraftCategoryId(cat.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors min-h-[48px] ${
                        selected
                          ? 'border-[#1D5CE5] bg-[#EAF1FF] text-[#1446B8]'
                          : 'border-[#E3ECF8] bg-[#F5F8FD] text-[#0F172A] hover:border-[#BFD4FA]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      {selected && (
                        <Check className="w-4 h-4 text-[#1D5CE5] shrink-0" />
                      )}
                    </button>
                  );
                })}

                {categories.length === 0 && (
                  <p className="text-xs text-[#64748B] text-center py-2">
                    Henüz özel kategori oluşturulmamış.
                  </p>
                )}
              </div>

              <div className="shrink-0 px-5 py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-[#E3ECF8] bg-white flex flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCategoryPickerOpen(false)}
                  className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border border-[#E3ECF8] bg-white text-sm font-medium text-[#0F172A] hover:bg-[#EEF3FB] transition-colors min-h-[44px]"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={confirmCategoryPicker}
                  className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-[#1D5CE5] text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px]"
                >
                  Seçimi Onayla
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

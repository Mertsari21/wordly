import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Layers,
  RefreshCw,
  RotateCw,
  Shuffle,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { getPackDisplayName, isPackCategory } from '../../data/wordPacks';
import { WORD_TYPES, type FlashcardMode, type ReviewRating, type Word, type WordType } from '../../types/vocab';
import {
  formatNextReviewLabel,
  getLastNDaysKeys,
  getLocalDateKey,
  isWordDueToday,
} from '../../utils/srs';
import { speakEnglish, stopSpeaking } from '../../utils/speech';
import { useActiveSpeech } from '../../hooks/useActiveSpeech';

type DateFilterOption = 'today' | 'yesterday' | 'last7days' | 'all';

interface DateFilterReference {
  todayKey: string;
  yesterdayKey: string;
  last7DaysKeys: Set<string>;
}

function getDateFilterReference(now = new Date()): DateFilterReference {
  const todayKey = getLocalDateKey(now);
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterdayDate);
  const last7DaysKeys = new Set(getLastNDaysKeys(7, now));
  return { todayKey, yesterdayKey, last7DaysKeys };
}

function matchesDateFilter(
  word: Word,
  filter: DateFilterOption,
  ref: DateFilterReference
): boolean {
  if (filter === 'all') return true;
  const wordKey = getLocalDateKey(word.createdAt);
  if (!wordKey) return false;
  if (filter === 'today') return wordKey === ref.todayKey;
  if (filter === 'yesterday') return wordKey === ref.yesterdayKey;
  return ref.last7DaysKeys.has(wordKey);
}

interface SessionResultItem {
  word: Word;
  rating: ReviewRating;
}

function shuffleWords(list: Word[]): Word[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const FlashcardsView: React.FC = () => {
  const {
    words,
    categories,
    flashcardLaunch,
    clearFlashcardLaunch,
    recordStudyRating,
    setActiveView,
  } = useVocab();
  const activeSpeechText = useActiveSpeech();

  const packCategoryIds = useMemo(
    () => new Set(categories.filter(isPackCategory).map((c) => c.id)),
    [categories]
  );

  const userCategories = useMemo(
    () => categories.filter((c) => !isPackCategory(c)),
    [categories]
  );

  const downloadedPackCategories = useMemo(
    () =>
      categories.filter(
        (c) => isPackCategory(c) && words.some((w) => w.categoryId === c.id)
      ),
    [categories, words]
  );

  const personalWords = useMemo(
    () => words.filter((w) => !w.categoryId || !packCategoryIds.has(w.categoryId)),
    [words, packCategoryIds]
  );

  const [mode, setMode] = useState<FlashcardMode>('due');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => userCategories[0]?.id || ''
  );
  const [selectedPackCategoryId, setSelectedPackCategoryId] = useState<string>(
    () => downloadedPackCategories[0]?.id || ''
  );
  const [selectedWordType, setSelectedWordType] = useState<WordType>(
    () => WORD_TYPES.find((wt) => personalWords.some((w) => w.wordType === wt.value))?.value || 'Noun'
  );
  const [dateFilter, setDateFilter] = useState<DateFilterOption>('all');

  // Active study session state
  const [deck, setDeck] = useState<Word[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isStudying, setIsStudying] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [isRatingBusy, setIsRatingBusy] = useState(false);
  const [results, setResults] = useState<SessionResultItem[]>([]);

  useEffect(() => {
    if (userCategories.length > 0 && !userCategories.some((c) => c.id === selectedCategoryId)) {
      setSelectedCategoryId(userCategories[0].id);
    } else if (userCategories.length === 0 && selectedCategoryId !== '') {
      setSelectedCategoryId('');
    }
  }, [userCategories, selectedCategoryId]);

  useEffect(() => {
    if (
      downloadedPackCategories.length > 0 &&
      !downloadedPackCategories.some((c) => c.id === selectedPackCategoryId)
    ) {
      setSelectedPackCategoryId(downloadedPackCategories[0].id);
    } else if (downloadedPackCategories.length === 0 && selectedPackCategoryId !== '') {
      setSelectedPackCategoryId('');
    }
  }, [downloadedPackCategories, selectedPackCategoryId]);

  const categoryMap = useMemo(
    () =>
      new Map(
        categories.map((c) => [
          c.id,
          isPackCategory(c) ? getPackDisplayName(c.name) : c.name,
        ])
      ),
    [categories]
  );

  const wordTypeCounts = useMemo(() => {
    const map = new Map<WordType, number>();
    for (const wt of WORD_TYPES) {
      map.set(wt.value, 0);
    }
    for (const w of personalWords) {
      map.set(w.wordType, (map.get(w.wordType) || 0) + 1);
    }
    return map;
  }, [personalWords]);

  const getBaseWordsForMode = (
    targetMode: FlashcardMode,
    catId: string,
    packCatId: string,
    wType: WordType
  ): Word[] => {
    if (targetMode === 'all' || targetMode === 'random') {
      return [...personalWords];
    }
    if (targetMode === 'due') {
      return personalWords.filter((w) => isWordDueToday(w));
    }
    if (targetMode === 'category') {
      return personalWords.filter((w) => w.categoryId === catId);
    }
    if (targetMode === 'pack') {
      return packCatId ? words.filter((w) => w.categoryId === packCatId) : [];
    }
    if (targetMode === 'wordType') {
      return personalWords.filter((w) => w.wordType === wType);
    }
    if (targetMode === 'unlearned') {
      return personalWords.filter((w) => w.status !== 'learned');
    }
    if (targetMode === 'hard') {
      return personalWords.filter(
        (w) => w.hardCount > 0 || w.unknownCount > 0 || w.status === 'learning'
      );
    }
    return [];
  };

  const buildDeckForMode = (
    targetMode: FlashcardMode,
    catId: string,
    packCatId: string,
    wType: WordType,
    targetDateFilter: DateFilterOption = 'all'
  ): Word[] => {
    const base = getBaseWordsForMode(targetMode, catId, packCatId, wType);
    const ref = getDateFilterReference();
    const filtered = base.filter((w) => matchesDateFilter(w, targetDateFilter, ref));
    return targetMode === 'random' ? shuffleWords(filtered) : filtered;
  };

  // Handle direct launches from Dashboard / Categories / Packs
  useEffect(() => {
    if (!flashcardLaunch) return;
    const targetMode = flashcardLaunch.mode;
    const catId =
      targetMode === 'category'
        ? flashcardLaunch.categoryId || userCategories[0]?.id || ''
        : selectedCategoryId;
    const packCatId =
      targetMode === 'pack'
        ? flashcardLaunch.categoryId || downloadedPackCategories[0]?.id || ''
        : selectedPackCategoryId;
    const wType = flashcardLaunch.wordType || selectedWordType;

    setMode(targetMode);
    setDateFilter('all');
    if (targetMode === 'category' && flashcardLaunch.categoryId) {
      setSelectedCategoryId(flashcardLaunch.categoryId);
    }
    if (targetMode === 'pack' && flashcardLaunch.categoryId) {
      setSelectedPackCategoryId(flashcardLaunch.categoryId);
    }
    if (flashcardLaunch.wordType) setSelectedWordType(flashcardLaunch.wordType);

    if (flashcardLaunch.autoStart) {
      const generated = buildDeckForMode(targetMode, catId, packCatId, wType, 'all');
      if (generated.length > 0) {
        setDeck(generated);
        setCurrentIndex(0);
        setIsFlipped(false);
        setResults([]);
        setIsFinished(false);
        setIsStudying(true);
      }
    }
    clearFlashcardLaunch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashcardLaunch]);

  const dateFilterCounts = useMemo(() => {
    const base = getBaseWordsForMode(
      mode,
      selectedCategoryId,
      selectedPackCategoryId,
      selectedWordType
    );
    const ref = getDateFilterReference();
    const counts: Record<DateFilterOption, number> = {
      today: 0,
      yesterday: 0,
      last7days: 0,
      all: base.length,
    };
    for (const w of base) {
      if (matchesDateFilter(w, 'today', ref)) counts.today += 1;
      if (matchesDateFilter(w, 'yesterday', ref)) counts.yesterday += 1;
      if (matchesDateFilter(w, 'last7days', ref)) counts.last7days += 1;
    }
    return counts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, selectedCategoryId, selectedPackCategoryId, selectedWordType, words]);

  useEffect(() => {
    if (dateFilter !== 'all' && dateFilterCounts[dateFilter] === 0) {
      setDateFilter('all');
    }
  }, [dateFilter, dateFilterCounts]);

  const previewDeck = useMemo(
    () =>
      buildDeckForMode(
        mode,
        selectedCategoryId,
        selectedPackCategoryId,
        selectedWordType,
        dateFilter
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, selectedCategoryId, selectedPackCategoryId, selectedWordType, dateFilter, words]
  );

  const startSession = (customDeck?: Word[]) => {
    const wordLookup = new Map(words.map((w) => [w.id, w]));
    const source = customDeck
      ? customDeck
          .map((item) => wordLookup.get(item.id) || item)
          .filter((w) => wordLookup.has(w.id))
      : previewDeck;
    if (source.length === 0) return;
    setDeck(mode === 'random' && !customDeck ? shuffleWords(source) : source);
    setCurrentIndex(0);
    setIsFlipped(false);
    setResults([]);
    setIsFinished(false);
    setIsRatingBusy(false);
    setIsStudying(true);
  };

  const endSession = () => {
    stopSpeaking();
    setIsStudying(false);
    setIsFinished(true);
  };

  const resetToSetup = () => {
    stopSpeaking();
    setIsStudying(false);
    setIsFinished(false);
    setResults([]);
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsRatingBusy(false);
  };

  const currentCard = deck[currentIndex];

  const handleRateCard = async (rating: ReviewRating) => {
    if (!currentCard || isRatingBusy) return;
    setIsRatingBusy(true);
    stopSpeaking();
    try {
      const updated = await recordStudyRating(currentCard.id, rating);
      const recordedWord = updated || currentCard;

      setResults((prev) => {
        const filtered = prev.filter((item) => item.word.id !== recordedWord.id);
        return [...filtered, { word: recordedWord, rating }];
      });

      if (currentIndex + 1 < deck.length) {
        setIsFlipped(false);
        setCurrentIndex((idx) => idx + 1);
      } else {
        setIsStudying(false);
        setIsFinished(true);
      }
    } finally {
      setIsRatingBusy(false);
    }
  };

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  // Keyboard shortcuts during study
  useEffect(() => {
    if (!isStudying) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.key === 'ArrowRight' && currentIndex + 1 < deck.length) {
        stopSpeaking();
        setIsFlipped(false);
        setCurrentIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        stopSpeaking();
        setIsFlipped(false);
        setCurrentIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isStudying, currentIndex, deck.length]);

  const summaryStats = useMemo(() => {
    const known = results.filter((r) => r.rating === 'known');
    const hard = results.filter((r) => r.rating === 'hard');
    const unknown = results.filter((r) => r.rating === 'unknown');
    const total = results.length;
    const successRate = total > 0 ? Math.round((known.length / total) * 100) : 0;
    return { known, hard, unknown, total, successRate };
  }, [results]);

  // ---------- 1. SESSION SUMMARY VIEW ----------
  if (isFinished) {
    const retryDifficult = [...summaryStats.unknown, ...summaryStats.hard].map((i) => i.word);

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-6 sm:p-8 text-center shadow-[0_1px_3px_rgba(23,67,165,0.07)]">
          <div className="w-14 h-14 rounded-2xl bg-[#EAF1FF] text-[#1D5CE5] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>

          <h1 className="font-display text-2xl font-bold text-[#0F172A] mt-4">
            Çalışma Tamamlandı
          </h1>
          <p className="text-sm text-[#475569] mt-1 tabular-nums">
            Toplam {summaryStats.total} kart değerlendirildi · Başarı oranı %{summaryStats.successRate}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-3 text-left">
            <div className="rounded-xl bg-[#F0FDF4] border border-[#DCFCE7] p-3.5">
              <p className="text-xs font-medium text-[#15803D]">Biliyorum</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#16A34A] tabular-nums">
                {summaryStats.known.length}
              </p>
            </div>
            <div className="rounded-xl bg-[#FFFBEB] border border-[#FEF3C7] p-3.5">
              <p className="text-xs font-medium text-[#B45309]">Zorlandım</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#D97706] tabular-nums">
                {summaryStats.hard.length}
              </p>
            </div>
            <div className="rounded-xl bg-[#FFF1F2] border border-[#FFE4E6] p-3.5">
              <p className="text-xs font-medium text-[#BE123C]">Bilmiyorum</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#E11D48] tabular-nums">
                {summaryStats.unknown.length}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            {retryDifficult.length > 0 && (
              <button
                type="button"
                onClick={() => startSession(retryDifficult)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] min-h-[44px]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Zorlandıklarımla Devam Et ({retryDifficult.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => startSession(deck)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[44px]"
            >
              <span>Tekrar Çalış</span>
            </button>

            <button
              type="button"
              onClick={resetToSetup}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] min-h-[44px]"
            >
              <span>Mod Seçimine Dön</span>
            </button>
          </div>
        </div>

        {results.length > 0 && (
          <div className="rounded-2xl bg-white border border-[#E3ECF8] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E3ECF8]">
              <h2 className="text-sm font-semibold text-[#0F172A]">Değerlendirilen Kelimeler</h2>
            </div>
            <div className="divide-y divide-[#E6EEF9]">
              {results.map(({ word, rating }) => (
                <div
                  key={word.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[#0F172A]">{word.english}</span>
                    <span className="mx-2 text-[#CBD2D9]">·</span>
                    <span className="text-[#475569]">{word.turkish}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        rating === 'known'
                          ? 'text-[#16A34A]'
                          : rating === 'hard'
                            ? 'text-[#D97706]'
                            : 'text-[#E11D48]'
                      }`}
                    >
                      {rating === 'known'
                        ? 'Biliyorum'
                        : rating === 'hard'
                          ? 'Zorlandım'
                          : 'Bilmiyorum'}
                    </span>
                    <p className="text-[11px] font-mono text-[#64748B] tabular-nums">
                      {formatNextReviewLabel(word)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------- 2. ACTIVE STUDY STAGE ----------
  if (isStudying && currentCard) {
    const progressPct = Math.round(((currentIndex + 1) / deck.length) * 100);
    const catName = currentCard.categoryId ? categoryMap.get(currentCard.categoryId) : null;

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Session Top Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
              Kart {currentIndex + 1} / {deck.length}
            </p>
          </div>

          <button
            type="button"
            onClick={endSession}
            className="rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-[#EEF3FB] min-h-[40px]"
          >
            Çalışmayı Bitir
          </button>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-[#E3ECF8] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#1D5CE5] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* 3D Flip Card */}
        <div className="perspective-1200">
          <div
            key={currentCard.id}
            onClick={() => setIsFlipped((f) => !f)}
            role="button"
            tabIndex={0}
            aria-label={isFlipped ? 'Kartın ön yüzünü göster' : 'Kartı çevir ve anlamını gör'}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setIsFlipped((f) => !f);
              }
            }}
            className={`relative w-full min-h-[290px] sm:min-h-[360px] cursor-pointer transition-transform duration-500 transform-style-3d ${
              isFlipped ? 'rotate-y-180' : ''
            }`}
          >
            {/* FRONT FACE */}
            <div
              aria-hidden={isFlipped}
              className={`absolute inset-0 backface-hidden rounded-3xl bg-white border border-[#E3ECF8] shadow-[0_6px_24px_rgba(23,67,165,0.09)] p-6 sm:p-8 flex flex-col justify-between overflow-y-auto ${
                isFlipped ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#475569]">
                <div className="truncate">
                  {currentCard.wordType !== 'Other' && <span>{currentCard.wordType}</span>}
                  {catName && (
                    <>
                      {currentCard.wordType !== 'Other' && <span className="mx-1.5">·</span>}
                      <span>{catName}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="text-center py-4 space-y-5">
                <div className="inline-flex flex-wrap items-center justify-center gap-3 max-w-full">
                  <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#0F172A] break-words [overflow-wrap:anywhere] max-w-full">
                    {currentCard.english}
                  </h2>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void speakEnglish(currentCard.english, { mode: 'word' });
                    }}
                    aria-label="Kelimeyi dinle"
                    title="Kelimeyi dinle"
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                      activeSpeechText === currentCard.english.replace(/\s+/g, ' ').trim()
                        ? 'bg-[#1D5CE5] text-white'
                        : 'bg-[#F5F8FD] border border-[#E3ECF8] text-[#1D5CE5] hover:bg-[#EAF1FF]'
                    }`}
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>

                {currentCard.exampleEn && (
                  <div className="mx-auto max-w-lg rounded-2xl bg-[#F5F8FD] border border-[#E6EEF9] px-4 py-3 flex items-center justify-between gap-3 text-left">
                    <p className="text-sm sm:text-base text-[#323F4B] leading-relaxed flex-1 break-words [overflow-wrap:anywhere]">
                      &ldquo;{currentCard.exampleEn}&rdquo;
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void speakEnglish(currentCard.exampleEn, { mode: 'sentence' });
                      }}
                      aria-label="Cümleyi dinle"
                      title="Cümleyi dinle"
                      className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                        activeSpeechText === currentCard.exampleEn.replace(/\s+/g, ' ').trim()
                          ? 'bg-[#1D5CE5] text-white'
                          : 'bg-white border border-[#E3ECF8] text-[#1D5CE5] hover:bg-[#EAF1FF]'
                      }`}
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="text-center text-xs font-medium text-[#64748B]">
                Anlamını düşün · Çevirmek için karta dokun
              </div>
            </div>

            {/* BACK FACE */}
            <div
              aria-hidden={!isFlipped}
              className={`absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-white border border-[#1D5CE5]/30 shadow-[0_6px_24px_rgba(29,92,229,0.09)] p-6 sm:p-8 flex flex-col justify-between overflow-y-auto ${
                isFlipped ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#475569]">
                <span className="font-semibold text-[#1446B8] break-words [overflow-wrap:anywhere]">{currentCard.english}</span>
              </div>

              <div className="py-4 space-y-4 text-center">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Türkçe Anlamı</p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1 break-words [overflow-wrap:anywhere]">
                    {currentCard.turkish}
                  </h3>
                </div>

                {currentCard.exampleTr && (
                  <div className="mx-auto max-w-lg rounded-2xl bg-[#F5F8FD] border border-[#E6EEF9] p-4 text-center">
                    <p className="text-xs font-medium text-[#64748B] mb-1">Cümlenin Türkçe Anlamı</p>
                    <p className="text-sm sm:text-base text-[#0F172A] leading-relaxed break-words [overflow-wrap:anywhere]">
                      {currentCard.exampleTr}
                    </p>
                  </div>
                )}

                {currentCard.note && (
                  <p className="text-xs text-[#475569] text-left px-1 break-words [overflow-wrap:anywhere]">
                    <span className="font-semibold text-[#0F172A]">Not:</span> {currentCard.note}
                  </p>
                )}
              </div>

              <div className="text-center text-xs text-[#64748B]">
                Aşağıdan bilme durumunu seç
              </div>
            </div>
          </div>
        </div>

        {/* Assessment Buttons (Active once flipped, or prompt to flip) */}
        {isFlipped ? (
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <button
              type="button"
              disabled={isRatingBusy}
              onClick={() => void handleRateCard('unknown')}
              className="flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-3 py-3 text-xs sm:text-sm font-semibold text-[#BE123C] hover:bg-[#FFE4E6] disabled:opacity-60 transition-colors min-h-[52px]"
            >
              <XCircle className="w-4 h-4 shrink-0" />
              <span>Bilmiyorum</span>
            </button>

            <button
              type="button"
              disabled={isRatingBusy}
              onClick={() => void handleRateCard('hard')}
              className="flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-3 text-xs sm:text-sm font-semibold text-[#B45309] hover:bg-[#FEF3C7] disabled:opacity-60 transition-colors min-h-[52px]"
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span>Zorlandım</span>
            </button>

            <button
              type="button"
              disabled={isRatingBusy}
              onClick={() => void handleRateCard('known')}
              className="flex flex-col sm:flex-row items-center justify-center gap-1.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-3 text-xs sm:text-sm font-semibold text-[#047857] hover:bg-[#D1FAE5] disabled:opacity-60 transition-colors min-h-[52px]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Biliyorum</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsFlipped(true)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1D5CE5] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[52px]"
          >
            <RotateCw className="w-4 h-4" />
            <span>Kartı Çevir</span>
          </button>
        )}

        {/* Prev / Next Navigation */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => {
              stopSpeaking();
              setIsFlipped(false);
              setCurrentIndex((i) => Math.max(0, i - 1));
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] disabled:opacity-40 min-h-[44px]"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Önceki Kart</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFlipped((f) => !f)}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] min-h-[44px]"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Çevir</span>
          </button>

          <button
            type="button"
            disabled={currentIndex + 1 >= deck.length}
            onClick={() => {
              stopSpeaking();
              setIsFlipped(false);
              setCurrentIndex((i) => Math.min(deck.length - 1, i + 1));
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] disabled:opacity-40 min-h-[44px]"
          >
            <span>Sonraki Kart</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // ---------- 3. STUDY MODE SETUP SCREEN ----------
  const modeOptions: {
    id: FlashcardMode;
    title: string;
    desc: string;
    count: number;
  }[] = [
    {
      id: 'due',
      title: 'Bugün Tekrar Edilecekler',
      desc: 'Aralıklı tekrar zamanına göre bugün çalışman gereken kelimeler.',
      count: personalWords.filter((w) => isWordDueToday(w)).length,
    },
    {
      id: 'all',
      title: 'Tüm Kelimeler',
      desc: 'Defterindeki bütün kelimeleri baştan sona tekrar et.',
      count: personalWords.length,
    },
    {
      id: 'unlearned',
      title: 'Öğrenilmeyen Kelimeler',
      desc: 'Yalnızca Yeni ve Öğreniliyor durumundaki kelimeler.',
      count: personalWords.filter((w) => w.status !== 'learned').length,
    },
    {
      id: 'hard',
      title: 'Zorlandığım Kelimeler',
      desc: 'Daha önce Zorlandım veya Bilmiyorum olarak işaretlediğin kelimeler.',
      count: personalWords.filter(
        (w) => w.hardCount > 0 || w.unknownCount > 0 || w.status === 'learning'
      ).length,
    },
    {
      id: 'category',
      title: 'Belirli Bir Kategori',
      desc: 'Seçtiğin tek bir kategorideki kelimelerle odaklan.',
      count: personalWords.filter((w) => w.categoryId === selectedCategoryId).length,
    },
    {
      id: 'pack',
      title: 'İndirilen Paketler',
      desc: 'İndirdiğin bir kelime paketindeki kelimelerle odaklanarak çalış.',
      count: selectedPackCategoryId
        ? words.filter((w) => w.categoryId === selectedPackCategoryId).length
        : 0,
    },
    {
      id: 'wordType',
      title: 'Kelime Türüne Göre Çalış',
      desc: 'Seçtiğin kelime türüne (İsim, Fiil, Sıfat vb.) ait kayıtlı kelimeleri çalış.',
      count: wordTypeCounts.get(selectedWordType) || 0,
    },
    {
      id: 'random',
      title: 'Rastgele Karışık',
      desc: 'Defterindeki kelimeleri her seferinde rastgele sırada getir.',
      count: personalWords.length,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Flashcard Çalışma Modu
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Çalışmak istediğin kelime setini seç; kartları çevirerek aralıklı tekrar sistemini güncelle.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {modeOptions.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`text-left rounded-2xl p-4 border transition-colors flex flex-col justify-between gap-3 ${
                active
                  ? 'bg-[#EAF1FF] border-[#1D5CE5]'
                  : 'bg-white border-[#E3ECF8] hover:border-[#1D5CE5]/40'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#0F172A]">{opt.title}</h2>
                  <span className="font-mono text-xs font-semibold text-[#1446B8] tabular-nums">
                    {opt.count} kart
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">{opt.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Category, Pack, or Word Type Selector when needed */}
      {mode === 'category' && (
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 max-w-md">
          <label htmlFor="flashcard-category-select" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
            Kategori Seç
          </label>
          <select
            id="flashcard-category-select"
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
            className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] min-h-[44px]"
          >
            {userCategories.length === 0 && <option value="">Kategori bulunamadı</option>}
            {userCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {mode === 'pack' && (
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 max-w-md space-y-2.5">
          <label htmlFor="flashcard-pack-select" className="block text-xs font-semibold text-[#0F172A]">
            Paket Seç
          </label>
          {downloadedPackCategories.length > 0 ? (
            <select
              id="flashcard-pack-select"
              value={selectedPackCategoryId}
              onChange={(e) => setSelectedPackCategoryId(e.target.value)}
              className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] min-h-[44px]"
            >
              {downloadedPackCategories.map((c) => {
                const count = words.filter((w) => w.categoryId === c.id).length;
                return (
                  <option key={c.id} value={c.id}>
                    {getPackDisplayName(c.name)} ({count} kelime)
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#475569]">
              <span>Henüz indirilmiş bir kelime paketin yok.</span>
              <button
                type="button"
                onClick={() => setActiveView('bank')}
                className="font-semibold text-[#1D5CE5] hover:underline text-left sm:text-right shrink-0"
              >
                Paketlere Git →
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'wordType' && (
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 sm:p-5 space-y-3">
          <div>
            <h2 className="text-xs font-semibold text-[#0F172A]">
              Kelime Türü Seç
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Kart çalışmasında yalnızca seçili türe ait kayıtlı kelimeler gösterilir.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {WORD_TYPES.map((wt) => {
              const active = selectedWordType === wt.value;
              const count = wordTypeCounts.get(wt.value) || 0;
              return (
                <button
                  key={wt.value}
                  type="button"
                  onClick={() => setSelectedWordType(wt.value)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors min-h-[44px] ${
                    active
                      ? 'bg-[#EAF1FF] border-[#1D5CE5] text-[#1446B8]'
                      : 'bg-[#F5F8FD] border-[#E3ECF8] text-[#0F172A] hover:border-[#1D5CE5]/40'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-semibold truncate">{wt.label}</span>
                  <span className="font-mono text-xs font-semibold tabular-nums shrink-0 text-[#1446B8]">
                    {count} kart
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Word Creation Date Filter */}
      <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-xs font-semibold text-[#0F172A]">
            Eklenme Tarihi Filtresi
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Kelimeleri defterine eklendiği yerel takvim gününe göre filtrele.
          </p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(
            [
              { id: 'today', label: 'Bugün', count: dateFilterCounts.today },
              { id: 'yesterday', label: 'Dün', count: dateFilterCounts.yesterday },
              { id: 'last7days', label: 'Son 7 gün', count: dateFilterCounts.last7days },
              { id: 'all', label: 'Tümü', count: dateFilterCounts.all },
            ] as const
          ).map((opt) => {
            const active = dateFilter === opt.id;
            const isDisabled = opt.count === 0;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isDisabled}
                onClick={() => {
                  if (!isDisabled) setDateFilter(opt.id);
                }}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-colors min-h-[44px] disabled:opacity-45 disabled:cursor-not-allowed ${
                  active && !isDisabled
                    ? 'bg-[#EAF1FF] border-[#1D5CE5] text-[#1446B8]'
                    : 'bg-[#F5F8FD] border-[#E3ECF8] text-[#0F172A] enabled:hover:border-[#1D5CE5]/40'
                }`}
              >
                <span className="text-xs sm:text-sm font-semibold truncate">{opt.label}</span>
                <span className="font-mono text-xs font-semibold tabular-nums shrink-0 text-[#1446B8]">
                  ({opt.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Launch Action */}
      <div className="rounded-2xl bg-white border border-[#E3ECF8] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#0F172A] tabular-nums">
            Seçili destede {previewDeck.length} kart hazır
          </p>
          <p className="text-xs text-[#475569] mt-0.5">
            {previewDeck.length === 0
              ? 'Bu filtreye uygun kelime bulunamadı. Başka bir mod seçebilirsin.'
              : 'Kartların ön yüzünde İngilizce kelime, arka yüzünde anlam ve örnek cümle yer alır.'}
          </p>
        </div>

        {previewDeck.length > 0 ? (
          <button
            type="button"
            onClick={() => startSession()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[48px] whitespace-nowrap"
          >
            {mode === 'random' ? <Shuffle className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
            <span>Çalışmayı Başlat</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setActiveView('words')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[48px]"
          >
            Kelime Defterine Git
          </button>
        )}
      </div>
    </div>
  );
};

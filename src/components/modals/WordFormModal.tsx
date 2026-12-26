import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, BookOpen, Loader2, X } from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { isPackCategory } from '../../data/wordPacks';
import { WORD_TYPES, type WordType } from '../../types/vocab';
import {
  fetchSimpleExampleSentence,
  fetchTurkishTranslation,
} from '../../utils/exampleSentence';
import { fetchWordType } from '../../utils/wordType';

export const WordFormModal: React.FC = () => {
  const {
    isWordModalOpen,
    editingWord,
    wordModalPrefill,
    closeWordModal,
    words,
    categories,
    addWord,
    updateWord,
  } = useVocab();

  const [english, setEnglish] = useState('');
  const [turkish, setTurkish] = useState('');
  const [wordType, setWordType] = useState<WordType>('Other');
  // true ise tür otomatik değiştirilmez (elle seçildi veya kayıtlı kelime düzenleniyor)
  const [isTypeLocked, setIsTypeLocked] = useState(false);
  const [categoryId, setCategoryId] = useState<string>('');
  const [exampleEn, setExampleEn] = useState('');
  const [exampleTr, setExampleTr] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isFetchingExample, setIsFetchingExample] = useState(false);
  const [pendingExampleEn, setPendingExampleEn] = useState<string | null>(null);
  const [exampleFeedback, setExampleFeedback] = useState<{
    kind: 'warning' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [showExampleTrWarning, setShowExampleTrWarning] = useState(false);
  const [isTranslatingExample, setIsTranslatingExample] = useState(false);
  const [pendingExampleTr, setPendingExampleTr] = useState<string | null>(null);
  const [trFeedback, setTrFeedback] = useState<{
    kind: 'warning' | 'error';
    message: string;
  } | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const formScrollRef = useRef<HTMLDivElement>(null);
  const englishInputRef = useRef<HTMLInputElement>(null);
  const exampleAbortRef = useRef<AbortController | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);
  const exampleTrRef = useRef(exampleTr);
  exampleTrRef.current = exampleTr;
  const [mobileLayout, setMobileLayout] = useState<{
    dialogHeight: number | null;
    isKeyboardOpen: boolean;
  }>({ dialogHeight: null, isKeyboardOpen: false });

  useEffect(() => {
    if (!isWordModalOpen) {
      exampleAbortRef.current?.abort();
      exampleAbortRef.current = null;
      translateAbortRef.current?.abort();
      translateAbortRef.current = null;
      return;
    }
    exampleAbortRef.current?.abort();
    exampleAbortRef.current = null;
    translateAbortRef.current?.abort();
    translateAbortRef.current = null;
    setError(null);
    setIsFetchingExample(false);
    setPendingExampleEn(null);
    setExampleFeedback(null);
    setShowExampleTrWarning(false);
    setIsTranslatingExample(false);
    setPendingExampleTr(null);
    setTrFeedback(null);
    setIsTypeLocked(Boolean(editingWord));

    if (editingWord) {
      setEnglish(editingWord.english);
      setTurkish(editingWord.turkish);
      setWordType(editingWord.wordType || 'Other');
      setCategoryId(editingWord.categoryId || '');
      setExampleEn(editingWord.exampleEn);
      setExampleTr(editingWord.exampleTr);
      setNote(editingWord.note || '');
    } else {
      setEnglish('');
      setTurkish('');
      setWordType('Other');
      setCategoryId(wordModalPrefill?.categoryId || '');
      setExampleEn('');
      setExampleTr('');
      setNote('');
    }

    const frameId = requestAnimationFrame(() => {
      if (formScrollRef.current) {
        formScrollRef.current.scrollTop = 0;
      }
      if (typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) {
        englishInputRef.current?.focus({ preventScroll: true });
      }
    });

    return () => {
      cancelAnimationFrame(frameId);
      exampleAbortRef.current?.abort();
      exampleAbortRef.current = null;
      translateAbortRef.current?.abort();
      translateAbortRef.current = null;
    };
  }, [isWordModalOpen, editingWord, wordModalPrefill]);

  // Yazma bittikten kısa süre sonra kelime türünü otomatik doldur
  useEffect(() => {
    const term = english.trim().toLowerCase();
    if (!isWordModalOpen || isTypeLocked || term.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        setWordType(await fetchWordType(term, controller.signal));
      } catch {
        // İnternet yoksa veya istek iptal edildiyse tür elle seçilir
      }
    }, 500);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [english, isWordModalOpen, isTypeLocked]);

  // Lock background page scroll while modal is open to prevent iOS/mobile scroll chaining & jump
  useEffect(() => {
    if (!isWordModalOpen) return;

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
  }, [isWordModalOpen]);

  // Keep modal fitted strictly inside visualViewport when mobile virtual keyboard opens/closes
  useEffect(() => {
    if (!isWordModalOpen) {
      setMobileLayout({ dialogHeight: null, isKeyboardOpen: false });
      return;
    }

    const overlay = overlayRef.current;
    const dialog = dialogRef.current;
    if (!overlay) return;

    const vv = window.visualViewport;
    let rafId = 0;
    const timers: number[] = [];
    let lastWidth = vv?.width && vv.width > 100 ? vv.width : window.innerWidth;
    let baseHeight = Math.max(window.innerHeight, vv?.height || 0);
    let lastHeight = vv?.height || window.innerHeight;

    const ensureFocusedFieldVisible = () => {
      const container = formScrollRef.current;
      const active = document.activeElement as HTMLElement | null;
      if (!container || !active || !container.contains(active)) return;

      const cRect = container.getBoundingClientRect();
      const aRect = active.getBoundingClientRect();
      if (aRect.bottom > cRect.bottom - 12) {
        container.scrollTop += aRect.bottom - cRect.bottom + 12;
      } else if (aRect.top < cRect.top + 12) {
        container.scrollTop -= cRect.top + 12 - aRect.top;
      }
    };

    const applyViewport = () => {
      const vw = vv?.width && vv.width > 100 ? vv.width : window.innerWidth;
      const vh = vv?.height && vv.height > 100 ? vv.height : window.innerHeight;
      const offsetTop = vv?.offsetTop ?? 0;
      const offsetLeft = vv?.offsetLeft ?? 0;

      if (Math.abs(vw - lastWidth) > 80) {
        baseHeight = Math.max(window.innerHeight, vh);
        lastWidth = vw;
      } else if (vh > baseHeight) {
        baseHeight = vh;
      }

      const keyboardOpen = vh < baseHeight - 80 || vh < window.innerHeight - 80;
      const isMobileOrKeyboard = vw < 640 || keyboardOpen;

      if (isMobileOrKeyboard) {
        overlay.style.top = `${offsetTop}px`;
        overlay.style.left = `${offsetLeft}px`;
        overlay.style.width = `${vw}px`;
        overlay.style.height = `${vh}px`;
        overlay.style.bottom = 'auto';
        overlay.style.right = 'auto';

        const nextHeight = Math.max(220, Math.floor(vh * (keyboardOpen ? 0.98 : 0.92)));
        setMobileLayout((prev) =>
          prev.dialogHeight === nextHeight && prev.isKeyboardOpen === keyboardOpen
            ? prev
            : { dialogHeight: nextHeight, isKeyboardOpen: keyboardOpen }
        );
      } else {
        overlay.style.top = '';
        overlay.style.left = '';
        overlay.style.width = '';
        overlay.style.height = '';
        overlay.style.bottom = '';
        overlay.style.right = '';
        setMobileLayout((prev) =>
          prev.dialogHeight === null && !prev.isKeyboardOpen
            ? prev
            : { dialogHeight: null, isKeyboardOpen: false }
        );
      }

      if (vh < lastHeight - 40) {
        ensureFocusedFieldVisible();
      }
      lastHeight = vh;
    };

    const syncViewport = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(applyViewport);
    };

    const scheduleSettleSync = () => {
      syncViewport();
      timers.push(window.setTimeout(applyViewport, 80));
      timers.push(window.setTimeout(applyViewport, 280));
    };

    applyViewport();
    timers.push(window.setTimeout(applyViewport, 60));
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    dialog?.addEventListener('focusin', scheduleSettleSync);
    dialog?.addEventListener('focusout', scheduleSettleSync);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      dialog?.removeEventListener('focusin', scheduleSettleSync);
      dialog?.removeEventListener('focusout', scheduleSettleSync);
      overlay.style.top = '';
      overlay.style.left = '';
      overlay.style.width = '';
      overlay.style.height = '';
      overlay.style.bottom = '';
      overlay.style.right = '';
    };
  }, [isWordModalOpen]);

  useEffect(() => {
    if (!isWordModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        closeWordModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isWordModalOpen, isSaving, closeWordModal]);

  if (!isWordModalOpen || typeof document === 'undefined') return null;

  const translateExampleSentence = async (sentence: string) => {
    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;

    setIsTranslatingExample(true);
    setPendingExampleTr(null);
    setTrFeedback(null);

    try {
      const result = await fetchTurkishTranslation(sentence, controller.signal);
      if (controller.signal.aborted) return;

      if (result.status === 'quota_exceeded') {
        setTrFeedback({
          kind: 'warning',
          message:
            'Günlük ücretsiz çeviri sınırı doldu. İngilizce cümle korundu, çeviriyi elle ekleyebilirsin.',
        });
        return;
      }

      if (result.status === 'error') {
        setTrFeedback({
          kind: 'error',
          message:
            'Türkçe çeviri getirilemedi. İngilizce cümle korundu, çeviriyi elle ekleyebilirsin.',
        });
        return;
      }

      const currentExTr = exampleTrRef.current.trim();
      if (currentExTr) {
        if (currentExTr.toLowerCase() === result.text.toLowerCase()) {
          setShowExampleTrWarning(false);
        } else {
          setPendingExampleTr(result.text);
        }
        return;
      }

      setExampleTr(result.text);
      setShowExampleTrWarning(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setTrFeedback({
        kind: 'error',
        message:
          'Türkçe çeviri getirilemedi. İngilizce cümle korundu, çeviriyi elle ekleyebilirsin.',
      });
    } finally {
      if (translateAbortRef.current === controller) {
        translateAbortRef.current = null;
        setIsTranslatingExample(false);
      }
    }
  };

  const handleFetchExample = async () => {
    const cleanEnglish = english.trim();
    if (!cleanEnglish || isFetchingExample || isSaving) return;

    exampleAbortRef.current?.abort();
    translateAbortRef.current?.abort();
    translateAbortRef.current = null;
    setIsTranslatingExample(false);

    const controller = new AbortController();
    exampleAbortRef.current = controller;

    setIsFetchingExample(true);
    setPendingExampleEn(null);
    setPendingExampleTr(null);
    setExampleFeedback(null);
    setTrFeedback(null);

    let sentenceToTranslate: string | null = null;
    try {
      const result = await fetchSimpleExampleSentence(
        cleanEnglish,
        wordType,
        controller.signal
      );
      if (controller.signal.aborted) return;

      if (result.status === 'network_error') {
        setExampleFeedback({
          kind: 'error',
          message: 'Bağlantı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.',
        });
        return;
      }

      if (result.status === 'not_found') {
        setExampleFeedback({
          kind: 'warning',
          message: 'Kolay cümle bulunamadı.',
        });
        return;
      }

      const currentExEn = exampleEn.trim();
      if (currentExEn) {
        if (currentExEn.toLowerCase() === result.sentence.toLowerCase()) {
          if (!exampleTrRef.current.trim()) {
            sentenceToTranslate = currentExEn;
          } else {
            setExampleFeedback({
              kind: 'info',
              message: 'Uygun cümle zaten bu alanda yazılı.',
            });
          }
        } else {
          setPendingExampleEn(result.sentence);
        }
        return;
      }

      setExampleEn(result.sentence);
      if (exampleTrRef.current.trim()) {
        setShowExampleTrWarning(true);
      }
      sentenceToTranslate = result.sentence;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setExampleFeedback({
        kind: 'error',
        message: 'Bağlantı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.',
      });
    } finally {
      if (exampleAbortRef.current === controller) {
        exampleAbortRef.current = null;
        setIsFetchingExample(false);
      }
    }

    if (sentenceToTranslate) {
      await translateExampleSentence(sentenceToTranslate);
    }
  };

  const handleConfirmOverwriteExample = () => {
    if (!pendingExampleEn) return;
    const nextSentence = pendingExampleEn;
    setExampleEn(nextSentence);
    setPendingExampleEn(null);
    setExampleFeedback(null);
    if (exampleTrRef.current.trim()) {
      setShowExampleTrWarning(true);
    }
    void translateExampleSentence(nextSentence);
  };

  const handleCancelOverwriteExample = () => {
    setPendingExampleEn(null);
  };

  const handleConfirmOverwriteTr = () => {
    if (!pendingExampleTr) return;
    setExampleTr(pendingExampleTr);
    setPendingExampleTr(null);
    setTrFeedback(null);
    setShowExampleTrWarning(false);
  };

  const handleCancelOverwriteTr = () => {
    setPendingExampleTr(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanEnglish = english.trim();
    const cleanTurkish = turkish.trim();

    if (!cleanEnglish) {
      setError('Lütfen İngilizce kelimeyi girin.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!cleanTurkish) {
      setError('Lütfen Türkçe anlamını girin.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const packCategoryIds = new Set(
      categories.filter(isPackCategory).map((c) => c.id)
    );
    const duplicate = words.find(
      (w) =>
        w.id !== editingWord?.id &&
        (!w.categoryId || !packCategoryIds.has(w.categoryId)) &&
        w.english.trim().toLowerCase() === cleanEnglish.toLowerCase()
    );
    if (duplicate) {
      setError(`"${duplicate.english}" kelimesi defterinde zaten bulunuyor.`);
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      const payload = {
        english: cleanEnglish,
        turkish: cleanTurkish,
        wordType,
        categoryId: categoryId || null,
        exampleEn,
        exampleTr,
        note,
        status: editingWord ? editingWord.status : ('new' as const),
      };
      if (editingWord) {
        await updateWord(editingWord.id, payload);
      } else {
        await addWord(payload);
      }
      closeWordModal();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Kelime kaydedilirken bir sorun oluştu.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-[#0F172A]/45 backdrop-blur-xs sm:p-4 overscroll-none"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="word-modal-title"
        style={
          mobileLayout.dialogHeight
            ? {
                height: `${mobileLayout.dialogHeight}px`,
                maxHeight: `${mobileLayout.dialogHeight}px`,
              }
            : undefined
        }
        className="w-full sm:max-w-lg h-[92%] sm:h-auto max-h-[94%] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-[#E3ECF8] shadow-2xl overflow-hidden"
      >
        {/* Sheet Drag Handle on Mobile */}
        <div
          className={`sm:hidden flex justify-center shrink-0 ${
            mobileLayout.isKeyboardOpen ? 'pt-2 pb-0.5' : 'pt-3 pb-1'
          }`}
        >
          <div className="w-10 h-1.5 rounded-full bg-[#D8D4C9]" />
        </div>

        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 sm:px-6 border-b border-[#E3ECF8] shrink-0 ${
            mobileLayout.isKeyboardOpen ? 'py-2' : 'py-3.5 sm:py-4'
          }`}
        >
          <div>
            <h2 id="word-modal-title" className="text-lg font-semibold text-[#0F172A]">
              {editingWord ? 'Kelimeyi Düzenle' : 'Yeni Kelime Ekle'}
            </h2>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={closeWordModal}
            aria-label="Formu kapat"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FB] transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body + Pinned Footer */}
        <form onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)_auto] overflow-hidden">
          <div
            ref={formScrollRef}
            className="min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 sm:px-6 py-4 sm:py-5 space-y-4"
          >
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#BE123C]"
              >
                {error}
              </div>
            )}

            {/* Primary Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="word-en" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  İngilizce Kelime *
                </label>
                <input
                  ref={englishInputRef}
                  id="word-en"
                  type="text"
                  maxLength={120}
                  value={english}
                  onChange={(e) => {
                    setEnglish(e.target.value);
                    if (error) setError(null);
                    if (pendingExampleEn) setPendingExampleEn(null);
                    if (pendingExampleTr) setPendingExampleTr(null);
                    if (exampleFeedback) setExampleFeedback(null);
                    if (trFeedback) setTrFeedback(null);
                    if (exampleAbortRef.current) {
                      exampleAbortRef.current.abort();
                      exampleAbortRef.current = null;
                      setIsFetchingExample(false);
                    }
                    if (translateAbortRef.current) {
                      translateAbortRef.current.abort();
                      translateAbortRef.current = null;
                      setIsTranslatingExample(false);
                    }
                  }}
                placeholder="Örn: Resilient"
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="word-tr" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Türkçe Anlamı *
              </label>
              <input
                id="word-tr"
                type="text"
                maxLength={200}
                value={turkish}
                onChange={(e) => {
                  setTurkish(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Örn: Dayanıklı, dirençli"
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors min-h-[44px]"
              />
            </div>
          </div>

          {/* Word Type & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="word-type" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Kelime Türü
              </label>
              <select
                id="word-type"
                value={wordType}
                onChange={(e) => {
                  setWordType(e.target.value as WordType);
                  setIsTypeLocked(true);
                }}
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors min-h-[44px]"
              >
                {WORD_TYPES.map((wt) => (
                  <option key={wt.value} value={wt.value}>
                    {wt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="word-category" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Kategori
              </label>
              <select
                id="word-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors min-h-[44px]"
              >
                <option value="">Kategorisiz</option>
                {categories
                  .filter((cat) => !isPackCategory(cat))
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Example Sentences */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="word-ex-en" className="block text-xs font-semibold text-[#0F172A]">
                  Örnek İngilizce Cümle
                </label>
                <button
                  type="button"
                  disabled={isFetchingExample || isTranslatingExample || isSaving || !english.trim()}
                  onClick={() => void handleFetchExample()}
                  title={!english.trim() ? 'Önce İngilizce kelimeyi girin' : 'Sözlükten kısa örnek cümle getir'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4E2FB] bg-[#EAF1FF] px-2.5 py-1 text-xs font-semibold text-[#1446B8] hover:bg-[#DCE7FD] disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[30px] shrink-0"
                >
                  {isFetchingExample || isTranslatingExample ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {isFetchingExample
                      ? 'Aranıyor...'
                      : isTranslatingExample
                        ? 'Çevriliyor...'
                        : 'Örnek cümle getir'}
                  </span>
                </button>
              </div>
              <textarea
                id="word-ex-en"
                rows={2}
                maxLength={400}
                value={exampleEn}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setExampleEn(nextVal);
                  if (pendingExampleEn) setPendingExampleEn(null);
                  if (pendingExampleTr) setPendingExampleTr(null);
                  if (exampleFeedback) setExampleFeedback(null);
                  if (trFeedback) setTrFeedback(null);
                  if (translateAbortRef.current) {
                    translateAbortRef.current.abort();
                    translateAbortRef.current = null;
                    setIsTranslatingExample(false);
                  }
                }}
                placeholder="Örn: She stayed resilient through every challenge."
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors resize-none"
              />

              {exampleFeedback && (
                <div
                  role="status"
                  className={`mt-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                    exampleFeedback.kind === 'error'
                      ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                      : exampleFeedback.kind === 'warning'
                        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                        : 'border-[#D4E2FB] bg-[#EAF1FF] text-[#1446B8]'
                  }`}
                >
                  {exampleFeedback.message}
                </div>
              )}

              {pendingExampleEn && (
                <div
                  role="region"
                  aria-label="Örnek cümle üzerine yazma onayı"
                  className="mt-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2.5"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#92400E]">
                      Mevcut örnek cümle değiştirilsin mi?
                    </p>
                    <p className="text-xs text-[#78350F] italic break-words [overflow-wrap:anywhere]">
                      &ldquo;{pendingExampleEn}&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmOverwriteExample}
                      className="rounded-lg bg-[#1D5CE5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[34px]"
                    >
                      Üzerine Yaz
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelOverwriteExample}
                      className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD] transition-colors min-h-[34px]"
                    >
                      Vazgeç
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="word-ex-tr" className="block text-xs font-semibold text-[#0F172A]">
                  Örnek Cümlenin Türkçe Çevirisi
                </label>
                {isTranslatingExample && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1446B8]">
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    <span>Çeviri getiriliyor...</span>
                  </span>
                )}
              </div>
              <textarea
                id="word-ex-tr"
                rows={2}
                maxLength={400}
                value={exampleTr}
                onChange={(e) => {
                  setExampleTr(e.target.value);
                  if (showExampleTrWarning) setShowExampleTrWarning(false);
                  if (pendingExampleTr) setPendingExampleTr(null);
                  if (trFeedback) setTrFeedback(null);
                  if (translateAbortRef.current) {
                    translateAbortRef.current.abort();
                    translateAbortRef.current = null;
                    setIsTranslatingExample(false);
                  }
                }}
                placeholder="Örn: Her zorluğun üstesinden gelirken dirençli kaldı."
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors resize-none"
              />

              {trFeedback && (
                <div
                  role="status"
                  className={`mt-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                    trFeedback.kind === 'error'
                      ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                      : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                  }`}
                >
                  {trFeedback.message}
                </div>
              )}

              {pendingExampleTr && (
                <div
                  role="region"
                  aria-label="Türkçe çeviri üzerine yazma onayı"
                  className="mt-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2.5"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#92400E]">
                      Mevcut Türkçe çeviri değiştirilsin mi?
                    </p>
                    <p className="text-xs text-[#78350F] italic break-words [overflow-wrap:anywhere]">
                      &ldquo;{pendingExampleTr}&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmOverwriteTr}
                      className="rounded-lg bg-[#1D5CE5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[34px]"
                    >
                      Üzerine Yaz
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelOverwriteTr}
                      className="rounded-lg border border-[#E3ECF8] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F5F8FD] transition-colors min-h-[34px]"
                    >
                      Vazgeç
                    </button>
                  </div>
                </div>
              )}

              {showExampleTrWarning && !pendingExampleTr && exampleTr.trim() && (
                <div
                  role="alert"
                  className="mt-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 flex items-start gap-2 text-xs text-[#92400E]"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    İngilizce örnek cümle değiştirildi; mevcut Türkçe çeviri artık bu cümleye uymayabilir. Lütfen kontrol et veya güncelle.
                  </span>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="word-note" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Kişisel Notun (İsteğe Bağlı)
              </label>
              <textarea
                id="word-note"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn: Eş anlamlısı 'tough', genellikle resmi yazılarda geçer."
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors resize-none"
              />
            </div>
          </div>
          </div>

          {/* Pinned Footer Actions */}
          <div
            className={`shrink-0 px-5 sm:px-6 border-t border-[#E3ECF8] bg-white flex flex-row sm:justify-end gap-2.5 ${
              mobileLayout.isKeyboardOpen
                ? 'py-2.5'
                : 'py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4'
            }`}
          >
            <button
              type="button"
              disabled={isSaving}
              onClick={closeWordModal}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl border border-[#E3ECF8] bg-white text-sm font-medium text-[#0F172A] hover:bg-[#EEF3FB] transition-colors min-h-[44px] disabled:opacity-50"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-[#1D5CE5] text-sm font-semibold text-white hover:bg-[#1446B8] disabled:opacity-60 transition-colors min-h-[44px]"
            >
              {isSaving
                ? 'Kaydediliyor...'
                : editingWord
                  ? 'Değişiklikleri Kaydet'
                  : 'Kelimeyi Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

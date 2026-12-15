import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Edit3,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { isPackCategory } from '../../data/wordPacks';
import {
  LEARNING_STATUS_LABELS,
  PALETTE_SWATCHES,
  type Category,
  type Word,
} from '../../types/vocab';
import { ConfirmDialog } from '../modals/ConfirmDialog';

export const CategoriesView: React.FC = () => {
  const {
    categories,
    words,
    addCategory,
    updateCategory,
    deleteCategory,
    deleteWord,
    setActiveView,
    setNotebookFilterCategoryId,
    launchFlashcards,
    openAddWordModal,
    openEditWordModal,
  } = useVocab();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(PALETTE_SWATCHES[0]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [catToDelete, setCatToDelete] = useState<Category | null>(null);
  const [wordToDelete, setWordToDelete] = useState<Word | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const formScrollRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [mobileLayout, setMobileLayout] = useState<{
    dialogHeight: number | null;
    isKeyboardOpen: boolean;
  }>({ dialogHeight: null, isKeyboardOpen: false });

  useEffect(() => {
    if (!isFormOpen) return;
    const frameId = requestAnimationFrame(() => {
      if (formScrollRef.current) {
        formScrollRef.current.scrollTop = 0;
      }
      if (typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) {
        nameInputRef.current?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [isFormOpen, editingCat]);

  // Lock background page scroll while modal is open to prevent mobile scroll chaining & jump
  useEffect(() => {
    if (!isFormOpen) return;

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
  }, [isFormOpen]);

  // Keep modal fitted strictly inside visualViewport when mobile virtual keyboard opens/closes
  useEffect(() => {
    if (!isFormOpen) {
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
  }, [isFormOpen]);

  useEffect(() => {
    if (!isFormOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setIsFormOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFormOpen, isSaving]);

  const packCategoryIds = useMemo(
    () => new Set(categories.filter(isPackCategory).map((c) => c.id)),
    [categories]
  );

  const userCategories = useMemo(
    () => categories.filter((c) => !isPackCategory(c)),
    [categories]
  );

  const personalWords = useMemo(
    () => words.filter((w) => !w.categoryId || !packCategoryIds.has(w.categoryId)),
    [words, packCategoryIds]
  );

  const wordCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of personalWords) {
      if (w.categoryId) {
        map.set(w.categoryId, (map.get(w.categoryId) || 0) + 1);
      }
    }
    return map;
  }, [personalWords]);

  const selectedCategory = useMemo(
    () => userCategories.find((c) => c.id === selectedCategoryId) || null,
    [userCategories, selectedCategoryId]
  );

  const selectedCategoryWords = useMemo(
    () =>
      selectedCategory
        ? personalWords.filter((w) => w.categoryId === selectedCategory.id)
        : [],
    [personalWords, selectedCategory]
  );

  const openCreateModal = () => {
    setEditingCat(null);
    setName('');
    setDescription('');
    setColor(PALETTE_SWATCHES[userCategories.length % PALETTE_SWATCHES.length]);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (cat: Category, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingCat(cat);
    setName(cat.name);
    setDescription(cat.description);
    setColor(cat.color);
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Lütfen kategori adını girin.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (cleanName.startsWith('📦')) {
      setFormError('Kategori adı 📦 simgesi ile başlayamaz.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const duplicate = userCategories.find(
      (c) =>
        c.id !== editingCat?.id &&
        c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setFormError(`"${duplicate.name}" adında bir kategori zaten mevcut.`);
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      if (editingCat) {
        await updateCategory(editingCat.id, { name: cleanName, description, color });
      } else {
        await addCategory({ name: cleanName, description, color });
      }
      setIsFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Kategori kaydedilemedi.'
      );
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Category Detail View vs Grid */}
      {selectedCategory ? (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setSelectedCategoryId(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tüm Kategorilere Dön</span>
          </button>

          <div className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6 shadow-[0_1px_3px_rgba(23,67,165,0.07)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <span
                className="w-4 h-4 rounded-full mt-1.5 shrink-0"
                style={{ backgroundColor: selectedCategory.color }}
              />
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold text-[#0F172A] break-words">
                  {selectedCategory.name}
                </h1>
                {selectedCategory.description && (
                  <p className="text-sm text-[#475569] mt-1 break-words">
                    {selectedCategory.description}
                  </p>
                )}
                <p className="text-xs font-mono text-[#475569] mt-2 tabular-nums">
                  {selectedCategoryWords.length} kelime kayıtlı
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => openAddWordModal({ categoryId: selectedCategory.id })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[42px]"
              >
                <Plus className="w-4 h-4 text-[#1D5CE5]" />
                <span>Kelime Ekle</span>
              </button>

              {selectedCategoryWords.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setNotebookFilterCategoryId(selectedCategory.id);
                      setActiveView('words');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[42px]"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Defterde Aç</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      launchFlashcards({
                        mode: 'category',
                        categoryId: selectedCategory.id,
                        autoStart: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] min-h-[42px]"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Bu Kategoriyle Çalış</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#E3ECF8] divide-y divide-[#E6EEF9]">
            {selectedCategoryWords.map((word) => (
              <div
                key={word.id}
                className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#F5F8FD] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-[#0F172A] break-words [overflow-wrap:anywhere]">
                    {word.english}
                  </p>
                  <p className="text-sm text-[#475569] mt-0.5 break-words [overflow-wrap:anywhere]">
                    {word.turkish}
                    <span className="mx-1.5 text-[#CBD2D9]">·</span>
                    <span className="text-xs">{LEARNING_STATUS_LABELS[word.status]}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditWordModal(word)}
                    aria-label={`${word.english} kelimesini düzenle`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#1D5CE5] hover:bg-[#EAF1FF] transition-colors"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setWordToDelete(word)}
                    aria-label={`${word.english} kelimesini sil`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#E11D48] hover:bg-[#FFF1F2] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {selectedCategoryWords.length === 0 && (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-[#0F172A]">
                  Bu kategoride henüz kelime yok.
                </p>
                <button
                  type="button"
                  onClick={() => openAddWordModal({ categoryId: selectedCategory.id })}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] min-h-[40px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Bu Kategoriye Kelime Ekle</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
                Kategoriler
              </h1>
              <p className="text-sm text-[#475569] mt-1">
                Kelimelerini konularına göre grupla; bir kategoriye tıklayıp kelimelerini gör.
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Yeni Kategori</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {userCategories.map((cat) => {
              const count = wordCounts.get(cat.id) || 0;
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedCategoryId(cat.id);
                    }
                  }}
                  className="group cursor-pointer rounded-2xl bg-white border border-[#E3ECF8] p-5 shadow-[0_1px_3px_rgba(23,67,165,0.05)] hover:border-[#1D5CE5]/40 transition-colors flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <h3 className="font-display text-base font-bold text-[#0F172A] truncate group-hover:text-[#1446B8] transition-colors">
                          {cat.name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => openEditModal(cat, e)}
                          aria-label={`${cat.name} kategorisini düzenle`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#616E7C] hover:text-[#1D5CE5] hover:bg-[#EAF1FF]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCatToDelete(cat);
                          }}
                          aria-label={`${cat.name} kategorisini sil`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#616E7C] hover:text-[#E11D48] hover:bg-[#FFF1F2]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 text-xs sm:text-sm text-[#475569] line-clamp-2 leading-relaxed break-words">
                      {cat.description || 'Açıklama eklenmemiş.'}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#E6EEF9] flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                      {count} kelime
                    </span>
                    <span className="font-medium text-[#1D5CE5]">Kelimeleri Gör →</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Category Create/Edit Modal */}
      {isFormOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={overlayRef}
            className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-[#0F172A]/45 backdrop-blur-xs sm:p-4 overscroll-none"
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="cat-modal-title"
              style={
                mobileLayout.dialogHeight
                  ? {
                      height: `${mobileLayout.dialogHeight}px`,
                      maxHeight: `${mobileLayout.dialogHeight}px`,
                    }
                  : undefined
              }
              className="w-full sm:max-w-md h-[92%] sm:h-auto max-h-[94%] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-[#E3ECF8] shadow-2xl overflow-hidden"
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
                <h2 id="cat-modal-title" className="text-lg font-semibold text-[#0F172A]">
                  {editingCat ? 'Kategoriyi Düzenle' : 'Yeni Kategori'}
                </h2>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsFormOpen(false)}
                  aria-label="Formu kapat"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FB] transition-colors disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form Body + Pinned Footer */}
              <form
                onSubmit={handleSaveCategory}
                noValidate
                className="flex-1 min-h-0 grid grid-rows-[minmax(0,1fr)_auto] overflow-hidden"
              >
                <div
                  ref={formScrollRef}
                  className="min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 sm:px-6 py-4 sm:py-5 space-y-4"
                >
                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#BE123C]"
                    >
                      {formError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="cat-name-input"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Kategori Adı *
                    </label>
                    <input
                      ref={nameInputRef}
                      id="cat-name-input"
                      type="text"
                      maxLength={80}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Örn: Academic Writing"
                      className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cat-desc-input"
                      className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                    >
                      Açıklama
                    </label>
                    <textarea
                      id="cat-desc-input"
                      rows={2}
                      maxLength={300}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Bu kategoride hangi kelimeler yer alacak?"
                      className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1D5CE5] focus:bg-white transition-colors resize-none"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#0F172A] mb-2">Renk</span>
                    <div className="flex flex-wrap gap-2.5">
                      {PALETTE_SWATCHES.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          disabled={isSaving}
                          onClick={() => setColor(swatch)}
                          aria-label={`Renk ${swatch}`}
                          className={`w-8 h-8 rounded-full transition-transform disabled:opacity-50 ${
                            color === swatch ? 'ring-2 ring-offset-2 ring-[#0F172A] scale-105' : ''
                          }`}
                          style={{ backgroundColor: swatch }}
                        />
                      ))}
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
                    onClick={() => setIsFormOpen(false)}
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
                      : editingCat
                        ? 'Değişiklikleri Kaydet'
                        : 'Kaydet'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      <ConfirmDialog
        open={Boolean(catToDelete)}
        title="Kategoriyi Sil"
        description={
          catToDelete
            ? `"${catToDelete.name}" kategorisini silmek istiyor musun? Bu kategorideki kelimeler silinmez, yalnızca kategorisiz kalır.`
            : ''
        }
        confirmLabel="Kategoriyi Sil"
        onConfirm={async () => {
          if (catToDelete) {
            await deleteCategory(catToDelete.id);
            if (selectedCategoryId === catToDelete.id) {
              setSelectedCategoryId(null);
            }
            setCatToDelete(null);
          }
        }}
        onCancel={() => setCatToDelete(null)}
      />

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
            await deleteWord(wordToDelete.id);
            setWordToDelete(null);
          }
        }}
        onCancel={() => setWordToDelete(null)}
      />
    </div>
  );
};

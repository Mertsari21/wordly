import React, { useEffect, useMemo, useState } from 'react';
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

  const wordCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of words) {
      if (w.categoryId) {
        map.set(w.categoryId, (map.get(w.categoryId) || 0) + 1);
      }
    }
    return map;
  }, [words]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  const selectedCategoryWords = useMemo(
    () =>
      selectedCategory
        ? words.filter((w) => w.categoryId === selectedCategory.id)
        : [],
    [words, selectedCategory]
  );

  const openCreateModal = () => {
    setEditingCat(null);
    setName('');
    setDescription('');
    setColor(PALETTE_SWATCHES[categories.length % PALETTE_SWATCHES.length]);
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
      return;
    }

    const duplicate = categories.find(
      (c) =>
        c.id !== editingCat?.id &&
        c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setFormError(`"${duplicate.name}" adında bir kategori zaten mevcut.`);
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
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mobile Sub-nav between Categories & Tags */}
      <div className="md:hidden flex items-center gap-1 p-1 bg-white border border-[#E3ECF8] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveView('categories')}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1D5CE5] text-white min-h-[36px]"
        >
          Kategoriler
        </button>
        <button
          type="button"
          onClick={() => setActiveView('tags')}
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg text-[#475569] hover:text-[#0F172A] min-h-[36px]"
        >
          Özel Etiketler
        </button>
      </div>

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
            {categories.map((cat) => {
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
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/40 backdrop-blur-xs sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cat-modal-title"
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#E3ECF8] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 id="cat-modal-title" className="text-lg font-semibold text-[#0F172A]">
                {editingCat ? 'Kategoriyi Düzenle' : 'Yeni Kategori'}
              </h2>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsFormOpen(false)}
                aria-label="Formu kapat"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#EEF3FB]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} noValidate className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs sm:text-sm text-[#BE123C]"
                >
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="cat-name-input" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Kategori Adı *
                </label>
                <input
                  id="cat-name-input"
                  type="text"
                  autoFocus
                  maxLength={80}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Örn: Academic Writing"
                  className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="cat-desc-input" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Açıklama
                </label>
                <textarea
                  id="cat-desc-input"
                  rows={2}
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Bu kategoride hangi kelimeler yer alacak?"
                  className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white resize-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#0F172A] mb-2">Renk</span>
                <div className="flex flex-wrap gap-2.5">
                  {PALETTE_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Renk ${swatch}`}
                      className={`w-8 h-8 rounded-full transition-transform ${
                        color === swatch ? 'ring-2 ring-offset-2 ring-[#0F172A] scale-105' : ''
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#E3ECF8] text-sm font-medium text-[#0F172A] hover:bg-[#F5F8FD] min-h-[44px]"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#1D5CE5] text-sm font-semibold text-white hover:bg-[#1446B8] disabled:opacity-60 min-h-[44px]"
                >
                  {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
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

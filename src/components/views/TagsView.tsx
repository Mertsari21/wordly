import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Edit3,
  Layers,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { LEARNING_STATUS_LABELS, PALETTE_SWATCHES, type Tag } from '../../types/vocab';
import { speakEnglish } from '../../utils/speech';
import { useActiveSpeech } from '../../hooks/useActiveSpeech';
import { ConfirmDialog } from '../modals/ConfirmDialog';

export const TagsView: React.FC = () => {
  const {
    tags,
    words,
    categories,
    addTag,
    updateTag,
    deleteTag,
    setActiveView,
    setNotebookFilterTagId,
    launchFlashcards,
    openAddWordModal,
    openEditWordModal,
  } = useVocab();
  const activeSpeechText = useActiveSpeech();

  const [selectedTagId, setSelectedTagId] = useState<string | null>(
    () => tags[0]?.id || null
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE_SWATCHES[0]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);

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

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of words) {
      for (const tid of w.tagIds) {
        map.set(tid, (map.get(tid) || 0) + 1);
      }
    }
    return map;
  }, [words]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const activeTag = useMemo(
    () => tags.find((t) => t.id === selectedTagId) || tags[0] || null,
    [tags, selectedTagId]
  );

  const taggedWords = useMemo(() => {
    if (!activeTag) return [];
    return words.filter((w) => w.tagIds.includes(activeTag.id));
  }, [words, activeTag]);

  const openCreateModal = () => {
    setEditingTag(null);
    setName('');
    setColor(PALETTE_SWATCHES[tags.length % PALETTE_SWATCHES.length]);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (tag: Tag, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingTag(tag);
    setName(tag.name);
    setColor(tag.color);
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Lütfen etiket adını girin.');
      return;
    }

    const duplicate = tags.find(
      (t) =>
        t.id !== editingTag?.id &&
        t.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setFormError(`"${duplicate.name}" adında bir etiket zaten mevcut.`);
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      if (editingTag) {
        await updateTag(editingTag.id, { name: cleanName, color });
      } else {
        const created = await addTag({ name: cleanName, color });
        setSelectedTagId(created.id);
      }
      setIsFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Etiket kaydedilemedi.'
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
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg text-[#475569] hover:text-[#0F172A] min-h-[36px]"
        >
          Kategoriler
        </button>
        <button
          type="button"
          onClick={() => setActiveView('tags')}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1D5CE5] text-white min-h-[36px]"
        >
          Özel Etiketler
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Özel Etiketler
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Bir etikete tıklayarak o etikete sahip kelimeleri filtrele ve doğrudan çalış.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Etiket</span>
        </button>
      </div>

      {/* Interactive Tag Grid */}
      {tags.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {tags.map((tag) => {
            const isSelected = activeTag?.id === tag.id;
            const count = tagCounts.get(tag.id) || 0;

            return (
              <div
                key={tag.id}
                onClick={() => setSelectedTagId(tag.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedTagId(tag.id);
                  }
                }}
                className={`cursor-pointer rounded-2xl p-4 border transition-colors ${
                  isSelected
                    ? 'bg-[#EAF1FF] border-[#1D5CE5]'
                    : 'bg-white border-[#E3ECF8] hover:border-[#1D5CE5]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tag.color }}
                    />
                    <span className="font-semibold text-sm text-[#0F172A] truncate">
                      {tag.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => openEditModal(tag, e)}
                      aria-label={`${tag.name} etiketini düzenle`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#616E7C] hover:text-[#1D5CE5] hover:bg-white/70"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTagToDelete(tag);
                      }}
                      aria-label={`${tag.name} etiketini sil`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#616E7C] hover:text-[#E11D48] hover:bg-[#FFF1F2]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="mt-1.5 text-xs font-mono text-[#475569] tabular-nums">
                  {count} kelime
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-8 text-center">
          <p className="text-sm font-medium text-[#0F172A]">Henüz özel etiket oluşturmadın.</p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>İlk Etiketini Oluştur</span>
          </button>
        </div>
      )}

      {/* Selected Tag Words & Direct Flashcard Launch */}
      {activeTag && (
        <section className="rounded-2xl bg-white border border-[#E3ECF8] shadow-[0_1px_3px_rgba(23,67,165,0.07)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3ECF8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: activeTag.color }}
              />
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#0F172A] truncate">
                  #{activeTag.name} Etiketli Kelimeler
                </h2>
                <p className="text-xs text-[#475569] tabular-nums">
                  {taggedWords.length} kelime listeleniyor
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openAddWordModal({ tagIds: [activeTag.id] })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5 text-[#1D5CE5]" />
                <span>Bu Etiketle Ekle</span>
              </button>

              {taggedWords.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setNotebookFilterTagId(activeTag.id);
                      setActiveView('words');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[40px]"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Defterde Aç</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      launchFlashcards({
                        mode: 'tag',
                        tagId: activeTag.id,
                        autoStart: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] min-h-[40px]"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Bu Etiketle Çalış</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#E6EEF9]">
            {taggedWords.map((word) => (
              <div
                key={word.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F5F8FD] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditWordModal(word)}
                      className="text-sm font-semibold text-[#0F172A] hover:text-[#1D5CE5] break-words [overflow-wrap:anywhere] text-left"
                    >
                      {word.english}
                    </button>
                    <button
                      type="button"
                      onClick={() => void speakEnglish(word.english, { mode: 'word' })}
                      aria-label={`${word.english} telaffuzunu dinle`}
                      className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors shrink-0 ${
                        activeSpeechText === word.english.replace(/\s+/g, ' ').trim()
                          ? 'bg-[#1D5CE5] text-white'
                          : 'text-[#616E7C] hover:text-[#1D5CE5] hover:bg-[#EAF1FF]'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[#475569] mt-0.5 break-words">
                    {word.turkish}
                    <span className="mx-1.5 text-[#CBD2D9]">·</span>
                    <span>{LEARNING_STATUS_LABELS[word.status]}</span>
                    {word.categoryId && categoryMap.get(word.categoryId) && (
                      <>
                        <span className="mx-1.5 text-[#CBD2D9]">·</span>
                        <span>{categoryMap.get(word.categoryId)}</span>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openEditWordModal(word)}
                  className="text-xs font-medium text-[#1D5CE5] hover:text-[#1446B8] px-2.5 py-1.5 rounded-lg hover:bg-[#EAF1FF] min-h-[38px] shrink-0"
                >
                  Düzenle
                </button>
              </div>
            ))}

            {taggedWords.length === 0 && (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-[#0F172A]">
                  #{activeTag.name} etiketine sahip kelime henüz yok.
                </p>
                <button
                  type="button"
                  onClick={() => openAddWordModal({ tagIds: [activeTag.id] })}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Bu Etiketle Kelime Ekle</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Tag Create/Edit Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/40 backdrop-blur-xs sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tag-modal-title"
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#E3ECF8] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 id="tag-modal-title" className="text-lg font-semibold text-[#0F172A]">
                {editingTag ? 'Etiketi Düzenle' : 'Yeni Özel Etiket'}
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

            <form onSubmit={handleSaveTag} noValidate className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs sm:text-sm text-[#BE123C]"
                >
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="tag-name-input" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Etiket Adı *
                </label>
                <input
                  id="tag-name-input"
                  type="text"
                  autoFocus
                  maxLength={50}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Örn: C1, Phrasal Verb, IELTS"
                  className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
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
        open={Boolean(tagToDelete)}
        title="Etiketi Sil"
        description={
          tagToDelete
            ? `"${tagToDelete.name}" etiketini silmek istiyor musun? Etiket tüm kelimelerden kaldırılır ancak kelimeler silinmez.`
            : ''
        }
        confirmLabel="Etiketi Sil"
        onConfirm={async () => {
          if (tagToDelete) {
            await deleteTag(tagToDelete.id);
            setTagToDelete(null);
          }
        }}
        onCancel={() => setTagToDelete(null)}
      />
    </div>
  );
};

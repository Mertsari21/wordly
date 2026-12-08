import React, { useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { LEARNING_STATUS_LABELS, type LearningStatus, type Word } from '../../types/vocab';
import { formatNextReviewLabel, formatShortTurkishDate } from '../../utils/srs';
import { speakEnglish } from '../../utils/speech';
import { useActiveSpeech } from '../../hooks/useActiveSpeech';
import { ConfirmDialog } from '../modals/ConfirmDialog';

type SortOption = 'newest' | 'az' | 'za' | 'due';
const NOTEBOOK_PAGE_SIZE = 50;

export const NotebookView: React.FC = () => {
  const {
    words,
    categories,
    tags,
    notebookFilterCategoryId,
    setNotebookFilterCategoryId,
    notebookFilterTagId,
    setNotebookFilterTagId,
    openAddWordModal,
    openEditWordModal,
    deleteWord,
  } = useVocab();
  const activeSpeechText = useActiveSpeech();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LearningStatus>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [wordToDelete, setWordToDelete] = useState<Word | null>(null);
  const [visibleCount, setVisibleCount] = useState(NOTEBOOK_PAGE_SIZE);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = words.filter((word) => {
      if (statusFilter !== 'all' && word.status !== statusFilter) return false;
      if (notebookFilterCategoryId !== 'all' && word.categoryId !== notebookFilterCategoryId) {
        return false;
      }
      if (notebookFilterTagId !== 'all' && !word.tagIds.includes(notebookFilterTagId)) {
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
    words,
    searchQuery,
    statusFilter,
    notebookFilterCategoryId,
    notebookFilterTagId,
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
    notebookFilterCategoryId !== 'all' ||
    notebookFilterTagId !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setNotebookFilterCategoryId('all');
    setNotebookFilterTagId('all');
    setVisibleCount(NOTEBOOK_PAGE_SIZE);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Kelime Defteri
          </h1>
          <p className="text-sm text-[#475569] mt-1 tabular-nums">
            Toplam {words.length} kelimeden {filteredWords.length} tanesi gösteriliyor.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            openAddWordModal({
              categoryId:
                notebookFilterCategoryId !== 'all' ? notebookFilterCategoryId : undefined,
              tagIds: notebookFilterTagId !== 'all' ? [notebookFilterTagId] : undefined,
            })
          }
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px] whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Kelime Ekle</span>
        </button>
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
                showMobileFilters ||
                notebookFilterCategoryId !== 'all' ||
                notebookFilterTagId !== 'all'
                  ? 'border-[#1D5CE5] bg-[#EAF1FF] text-[#1446B8]'
                  : 'border-[#E3ECF8] bg-[#F5F8FD] text-[#0F172A]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filtre</span>
            </button>
          </div>

          {/* Category Select */}
          <div className={`md:col-span-3 ${showMobileFilters ? 'block' : 'hidden md:block'}`}>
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
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Tag Select */}
          <div className={`md:col-span-2 ${showMobileFilters ? 'block' : 'hidden md:block'}`}>
            <select
              aria-label="Etikete göre filtrele"
              value={notebookFilterTagId}
              onChange={(e) => {
                setNotebookFilterTagId(e.target.value);
                setVisibleCount(NOTEBOOK_PAGE_SIZE);
              }}
              className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
            >
              <option value="all">Tüm Etiketler</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.name}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Select */}
          <div className={`md:col-span-2 ${showMobileFilters ? 'block' : 'hidden md:block'}`}>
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
      </section>

      {/* Words List */}
      {filteredWords.length > 0 ? (
        <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5">
          {visibleWords.map((word) => {
            const category = word.categoryId ? categoryMap.get(word.categoryId) : undefined;
            const wordTags = word.tagIds
              .map((tid) => tagMap.get(tid))
              .filter((t): t is NonNullable<typeof t> => Boolean(t));

            const statusTextClass =
              word.status === 'learned'
                ? 'text-[#16A34A]'
                : word.status === 'learning'
                  ? 'text-[#D97706]'
                  : 'text-[#1D5CE5]';

            return (
              <article
                key={word.id}
                className="rounded-2xl bg-white border border-[#E3ECF8] p-4 sm:p-5 shadow-[0_1px_3px_rgba(23,67,165,0.05)] hover:border-[#D3CFC4] transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {/* Word + Audio + Turkish */}
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <h3 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] break-words [overflow-wrap:anywhere]">
                        {word.english}
                      </h3>
                      <button
                        type="button"
                        onClick={() => void speakEnglish(word.english, { mode: 'word' })}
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
                      onClick={() => openEditWordModal(word)}
                      aria-label={`${word.english} kelimesini düzenle`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#1D5CE5] hover:bg-[#EAF1FF] transition-colors"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setWordToDelete(word)}
                      aria-label={`${word.english} kelimesini sil`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#475569] hover:text-[#E11D48] hover:bg-[#FFF1F2] transition-colors"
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

                {/* Interactive Tag Filter Links */}
                {wordTags.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {wordTags.map((tag) => {
                      const isFiltered = notebookFilterTagId === tag.id;
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() =>
                            setNotebookFilterTagId(isFiltered ? 'all' : tag.id)
                          }
                          className={`inline-flex items-center gap-1.5 text-xs font-medium rounded-lg px-2.5 py-1 transition-colors min-h-[32px] ${
                            isFiltered
                              ? 'bg-[#1D5CE5] text-white'
                              : 'bg-[#F5F8FD] text-[#475569] hover:bg-[#EAF1FF] hover:text-[#1446B8]'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: isFiltered ? '#FFFFFF' : tag.color,
                            }}
                          />
                          <span>#{tag.name}</span>
                        </button>
                      );
                    })}
                  </div>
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
            await deleteWord(wordToDelete.id);
            setWordToDelete(null);
          }
        }}
        onCancel={() => setWordToDelete(null)}
      />
    </div>
  );
};

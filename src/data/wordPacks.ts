import type { Category, Word } from '../types/vocab';
import { TOP_1000_WORDS, type CommonWordEntry } from './top1000Words';

export const PACK_CATEGORY_PREFIX = '📦 ';
const PACK_NOTEBOOK_PREFIX = '[Paket: ';

export function isPackCategory(category: Pick<Category, 'name'>): boolean {
  return category.name.trimStart().startsWith('📦');
}

export function getPackDisplayName(categoryName: string): string {
  return categoryName.replace(/^📦\s*/, '').trim();
}

export function buildPackNotebookNote(packName: string, detail?: string): string {
  const cleanPackName = packName.trim();
  const tag = `${PACK_NOTEBOOK_PREFIX}${cleanPackName}]`;
  const cleanDetail = detail?.trim();
  if (!cleanDetail) return tag;
  if (cleanDetail.startsWith(tag)) return cleanDetail;
  return `${tag} ${cleanDetail}`;
}

export function isWordAddedFromPack(
  word: Pick<Word, 'note'>,
  packName?: string
): boolean {
  const note = word.note.trim();
  if (!note) return false;

  if (packName) {
    const cleanPackName = packName.trim();
    return (
      note.startsWith(`${PACK_NOTEBOOK_PREFIX}${cleanPackName}]`) ||
      note.startsWith(`${cleanPackName} (#`) ||
      note.startsWith(`${cleanPackName} paketi (#`)
    );
  }

  return (
    note.startsWith(PACK_NOTEBOOK_PREFIX) ||
    WORD_PACKS.some(
      (p) =>
        note.startsWith(`${p.name} (#`) ||
        note.startsWith(`${p.name} paketi (#`)
    )
  );
}

export interface WordPackDefinition {
  id: string;
  name: string;
  categoryName: string;
  description: string;
  color: string;
  words: CommonWordEntry[];
}

export const WORD_PACKS: WordPackDefinition[] = [
  {
    id: '1000-kelime',
    name: '1000 Kelime',
    categoryName: `${PACK_CATEGORY_PREFIX}1000 Kelime`,
    description: 'İngilizcede en sık kullanılan 1000 kelime ve örnek cümleler.',
    color: '#1D5CE5',
    words: TOP_1000_WORDS,
  },
  {
    id: 'gunluk-kullanim',
    name: 'Günlük Kullanım',
    categoryName: `${PACK_CATEGORY_PREFIX}Günlük Kullanım`,
    description: 'Günlük hayatta en sık ihtiyaç duyulan ifadeler ve kelimeler.',
    color: '#0284C7',
    words: [],
  },
  {
    id: 'hayvanlar',
    name: 'Hayvanlar',
    categoryName: `${PACK_CATEGORY_PREFIX}Hayvanlar`,
    description: 'Evcil, vahşi ve doğadaki hayvanların İngilizce karşılıkları.',
    color: '#16A34A',
    words: [],
  },
  {
    id: 'mevsimler-ve-hava',
    name: 'Mevsimler ve Hava',
    categoryName: `${PACK_CATEGORY_PREFIX}Mevsimler ve Hava`,
    description: 'Mevsimler, iklim ve hava durumu ile ilgili temel kelimeler.',
    color: '#D97706',
    words: [],
  },
];

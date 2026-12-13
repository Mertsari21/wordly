import type { WordType } from '../types/vocab';

const TYPE_MAP: Record<string, WordType> = {
  noun: 'Noun',
  verb: 'Verb',
  adjective: 'Adjective',
  adverb: 'Adverb',
  preposition: 'Preposition',
  conjunction: 'Conjunction',
};

// Sözlüğe kelimenin türünü sorar. Bulunamazsa 'Other' döner.
export async function fetchWordType(word: string, signal: AbortSignal): Promise<WordType> {
  // Birden fazla kelime yazıldıysa kalıp/ifade say
  if (/\s/.test(word)) return 'Phrase';

  const res = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    { signal }
  );
  if (!res.ok) return 'Other';
  const data = await res.json();

  // İlk sıradaki tür yerine, sözlükte en çok tanımı olan türü seç
  const counts = new Map<WordType, number>();
  for (const entry of data) {
    for (const meaning of entry.meanings ?? []) {
      const type = TYPE_MAP[meaning.partOfSpeech];
      if (type) counts.set(type, (counts.get(type) ?? 0) + (meaning.definitions?.length ?? 0));
    }
  }
  return [...counts].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'Other';
}

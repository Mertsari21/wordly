import { TOP_1000_WORDS } from '../data/top1000Words';
import type { WordType } from '../types/vocab';

const PART_OF_SPEECH_MAP: Record<string, WordType> = {
  noun: 'Noun',
  verb: 'Verb',
  adjective: 'Adjective',
  adverb: 'Adverb',
  preposition: 'Preposition',
  conjunction: 'Conjunction',
};

const MAX_EXAMPLE_WORDS = 8;
const MAX_EXAMPLE_LENGTH = 400;

interface DictionaryDefinition {
  example?: unknown;
}

interface DictionaryMeaning {
  partOfSpeech?: unknown;
  definitions?: DictionaryDefinition[];
}

interface DictionaryEntry {
  meanings?: DictionaryMeaning[];
}

export type FetchExampleSentenceResult =
  | { status: 'found'; sentence: string; matchedWordType: boolean }
  | { status: 'not_found' }
  | { status: 'network_error' };

const TOP_1000_WORD_SET: Set<string> = (() => {
  const set = new Set<string>();
  for (const entry of TOP_1000_WORDS) {
    const tokens = entry.english
      .toLowerCase()
      .replace(/\u2019/g, "'")
      .match(/[a-z]+(?:'[a-z]+)?/g);
    if (!tokens) continue;
    for (const token of tokens) {
      set.add(token);
    }
  }
  return set;
})();

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countSentenceWords(sentence: string): number {
  return sentence
    .split(/\s+/)
    .filter((token) => /[a-zA-Z0-9]/.test(token)).length;
}

function containsExactTerm(sentence: string, targetTerm: string): boolean {
  const normalizedSentence = sentence.replace(/\u2019/g, "'");
  const normalizedTarget = normalizeWhitespace(targetTerm).replace(/\u2019/g, "'");
  if (!normalizedTarget) return false;

  const escapedParts = normalizedTarget.split(' ').map(escapeRegExp).join('\\s+');
  const pattern = new RegExp(
    `(^|[^a-zA-Z0-9'-])${escapedParts}($|[^a-zA-Z0-9'-])`,
    'i'
  );
  return pattern.test(normalizedSentence);
}

function scoreCommonWords(sentence: string): { commonCount: number; ratio: number; wordCount: number } {
  const tokens =
    sentence
      .toLowerCase()
      .replace(/\u2019/g, "'")
      .match(/[a-z]+(?:'[a-z]+)?/g) || [];
  const wordCount = tokens.length;
  if (wordCount === 0) {
    return { commonCount: 0, ratio: 0, wordCount: 0 };
  }

  let commonCount = 0;
  for (const token of tokens) {
    if (TOP_1000_WORD_SET.has(token)) {
      commonCount += 1;
    }
  }

  return {
    commonCount,
    ratio: commonCount / wordCount,
    wordCount,
  };
}

interface CandidateExample {
  text: string;
  matchesPreferredType: boolean;
}

export async function fetchSimpleExampleSentence(
  word: string,
  preferredWordType: WordType,
  signal?: AbortSignal
): Promise<FetchExampleSentenceResult> {
  const cleanWord = normalizeWhitespace(word);
  if (!cleanWord) return { status: 'not_found' };

  let res: Response;
  try {
    res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord.toLowerCase())}`,
      { signal }
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { status: 'network_error' };
  }

  if (res.status === 404) {
    return { status: 'not_found' };
  }
  if (!res.ok) {
    return { status: 'network_error' };
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    return { status: 'not_found' };
  }

  if (!Array.isArray(data)) {
    return { status: 'not_found' };
  }

  const canMatchType = preferredWordType !== 'Other' && preferredWordType !== 'Phrase';
  const candidateMap = new Map<string, CandidateExample>();

  for (const rawEntry of data as DictionaryEntry[]) {
    for (const meaning of rawEntry?.meanings ?? []) {
      const partOfSpeech =
        typeof meaning?.partOfSpeech === 'string'
          ? meaning.partOfSpeech.toLowerCase()
          : '';
      const mappedType = PART_OF_SPEECH_MAP[partOfSpeech];
      const matchesType = canMatchType && mappedType === preferredWordType;

      for (const definition of meaning?.definitions ?? []) {
        if (typeof definition?.example !== 'string') continue;
        const cleaned = normalizeWhitespace(definition.example);
        if (!cleaned || cleaned.length > MAX_EXAMPLE_LENGTH) continue;
        const wordCount = countSentenceWords(cleaned);
        if (wordCount === 0 || wordCount > MAX_EXAMPLE_WORDS) continue;
        if (!containsExactTerm(cleaned, cleanWord)) continue;

        const key = cleaned.toLowerCase();
        const existing = candidateMap.get(key);
        if (existing) {
          if (matchesType) existing.matchesPreferredType = true;
        } else {
          candidateMap.set(key, {
            text: cleaned,
            matchesPreferredType: matchesType,
          });
        }
      }
    }
  }

  const allCandidates = [...candidateMap.values()];
  if (allCandidates.length === 0) {
    return { status: 'not_found' };
  }

  const preferredCandidates = allCandidates.filter((c) => c.matchesPreferredType);
  const pool = preferredCandidates.length > 0 ? preferredCandidates : allCandidates;

  const ranked = pool
    .map((candidate) => ({
      candidate,
      ...scoreCommonWords(candidate.text),
    }))
    .sort((a, b) => {
      if (b.commonCount !== a.commonCount) return b.commonCount - a.commonCount;
      if (b.ratio !== a.ratio) return b.ratio - a.ratio;
      return a.wordCount - b.wordCount;
    });

  const best = ranked[0].candidate;
  return {
    status: 'found',
    sentence: best.text,
    matchedWordType: best.matchesPreferredType,
  };
}

export type FetchTurkishTranslationResult =
  | { status: 'translated'; text: string }
  | { status: 'quota_exceeded' }
  | { status: 'error' };

interface MyMemoryResponse {
  responseStatus?: number | string;
  quotaFinished?: boolean;
  responseData?: {
    translatedText?: unknown;
  };
}

const MYMEMORY_ERROR_PATTERN =
  /^(MYMEMORY WARNING:|NO QUERY SPECIFIED)|USED ALL AVAILABLE FREE TRANSLATIONS|QUERY LENGTH LIMIT EXCEEDED|PLEASE SELECT TWO DISTINCT LANGUAGES|INVALID (LANGUAGE|TARGET|SOURCE)/i;

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ');
}

export async function fetchTurkishTranslation(
  sentence: string,
  signal?: AbortSignal
): Promise<FetchTurkishTranslationResult> {
  const cleanSentence = normalizeWhitespace(sentence);
  if (!cleanSentence) return { status: 'error' };

  let res: Response;
  try {
    res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(cleanSentence)}&langpair=en|tr`,
      { signal }
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { status: 'error' };
  }

  if (res.status === 429) {
    return { status: 'quota_exceeded' };
  }
  if (!res.ok) {
    return { status: 'error' };
  }

  let data: MyMemoryResponse;
  try {
    data = (await res.json()) as MyMemoryResponse;
  } catch {
    return { status: 'error' };
  }

  const responseStatus =
    data?.responseStatus !== undefined ? Number(data.responseStatus) : 200;

  if (data?.quotaFinished === true || responseStatus === 429) {
    return { status: 'quota_exceeded' };
  }
  if (Number.isNaN(responseStatus) || responseStatus !== 200) {
    return { status: 'error' };
  }

  const rawText = data?.responseData?.translatedText;
  if (typeof rawText !== 'string') {
    return { status: 'error' };
  }

  const decoded = normalizeWhitespace(decodeBasicEntities(rawText));
  if (!decoded || MYMEMORY_ERROR_PATTERN.test(decoded)) {
    return /FREE TRANSLATIONS|MYMEMORY WARNING/i.test(decoded)
      ? { status: 'quota_exceeded' }
      : { status: 'error' };
  }

  return {
    status: 'translated',
    text: decoded.slice(0, MAX_EXAMPLE_LENGTH),
  };
}

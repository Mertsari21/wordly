import type { WordType } from '../types/vocab';
import { TOP_1000_PART_1, type RawCommonWordTuple } from './top1000Part1';
import { TOP_1000_PART_2 } from './top1000Part2';

export type CommonWordLevel = 'A1' | 'A2' | 'B1' | 'B2';

export interface CommonWordEntry {
  rank: number;
  english: string;
  turkish: string;
  wordType: WordType;
  level: CommonWordLevel;
  exampleEn: string;
  exampleTr: string;
}

const RAW_TOP_1000: RawCommonWordTuple[] = [
  ...TOP_1000_PART_1,
  ...TOP_1000_PART_2,
];

// Deduplicate case-insensitively and assign clean rank & CEFR band
const seen = new Set<string>();
const uniqueList: RawCommonWordTuple[] = [];
for (const entry of RAW_TOP_1000) {
  const key = entry[0].trim().toLowerCase();
  if (!seen.has(key)) {
    seen.add(key);
    uniqueList.push(entry);
  }
}

export const TOP_1000_WORDS: CommonWordEntry[] = uniqueList.map(
  ([english, turkish, wordType, exampleEn, exampleTr], index) => {
    const rank = index + 1;
    let level: CommonWordLevel = 'B2';
    if (rank <= 250) level = 'A1';
    else if (rank <= 500) level = 'A2';
    else if (rank <= 750) level = 'B1';

    return {
      rank,
      english,
      turkish,
      wordType,
      level,
      exampleEn,
      exampleTr,
    };
  }
);

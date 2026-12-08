export type WordType =
  | 'Noun'
  | 'Verb'
  | 'Adjective'
  | 'Adverb'
  | 'Preposition'
  | 'Conjunction'
  | 'Phrase'
  | 'Other';

export type LearningStatus = 'new' | 'learning' | 'learned';

export type ReviewRating = 'unknown' | 'hard' | 'known';

export type AppView =
  | 'dashboard'
  | 'words'
  | 'bank'
  | 'flashcards'
  | 'categories'
  | 'tags'
  | 'stats'
  | 'settings';

export type FlashcardMode =
  | 'all'
  | 'due'
  | 'category'
  | 'tag'
  | 'unlearned'
  | 'hard'
  | 'random';

export interface FlashcardLaunchConfig {
  mode: FlashcardMode;
  categoryId?: string;
  tagId?: string;
  autoStart?: boolean;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
}

export interface Tag {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Word {
  id: string;
  userId: string;
  english: string;
  turkish: string;
  wordType: WordType;
  exampleEn: string;
  exampleTr: string;
  note: string;
  categoryId: string | null;
  tagIds: string[];
  status: LearningStatus;
  repetitions: number;
  easeFactor: number;
  intervalDays: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  unknownCount: number;
  hardCount: number;
  knownCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudyLog {
  id: string;
  userId: string;
  wordId: string;
  rating: ReviewRating;
  studiedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  dailyGoal: number;
  createdAt: string;
}

export interface WorkspaceSnapshot {
  profile: UserProfile;
  categories: Category[];
  tags: Tag[];
  words: Word[];
  studyLogs: StudyLog[];
}

export const WORD_TYPES: { value: WordType; label: string }[] = [
  { value: 'Noun', label: 'Noun (İsim)' },
  { value: 'Verb', label: 'Verb (Fiil)' },
  { value: 'Adjective', label: 'Adjective (Sıfat)' },
  { value: 'Adverb', label: 'Adverb (Zarf)' },
  { value: 'Preposition', label: 'Preposition (Edat)' },
  { value: 'Conjunction', label: 'Conjunction (Bağlaç)' },
  { value: 'Phrase', label: 'Phrase (Kalıp / İfade)' },
  { value: 'Other', label: 'Other (Diğer)' },
];

export const LEARNING_STATUS_LABELS: Record<LearningStatus, string> = {
  new: 'Yeni',
  learning: 'Öğreniliyor',
  learned: 'Öğrenildi',
};

export const PALETTE_SWATCHES = [
  '#1D5CE5', // Deep Teal
  '#0284C7', // Ocean Blue
  '#16A34A', // Emerald
  '#D97706', // Warm Amber
  '#E11D48', // Crimson Rose
  '#4F46E5', // Indigo
  '#9333EA', // Violet
  '#475569', // Slate
];

import type { LearningStatus, ReviewRating, Word } from '../types/vocab';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toValidDate(isoOrDate: string | Date): Date | null {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getEndOfToday(): Date {
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  return now;
}

export function isWordDueToday(word: Word, referenceDate = new Date()): boolean {
  if (!word.nextReviewAt) return true;
  const target = toValidDate(word.nextReviewAt);
  if (!target) return true;
  const endOfDay = new Date(referenceDate);
  endOfDay.setHours(23, 59, 59, 999);
  return target.getTime() <= endOfDay.getTime();
}

export function applyReviewToWord(
  word: Word,
  rating: ReviewRating,
  now = new Date()
): Partial<Word> {
  const nowIso = now.toISOString();
  let nextStatus: LearningStatus = word.status;
  let repetitions = word.repetitions || 0;
  let easeFactor = word.easeFactor || 2.5;
  let intervalDays = word.intervalDays || 0;
  let nextReviewDate = new Date(now);

  let unknownCount = word.unknownCount || 0;
  let hardCount = word.hardCount || 0;
  let knownCount = word.knownCount || 0;

  if (rating === 'unknown') {
    // Bilmiyorum: Kısa sürede (10 dakika sonra, yani bugün içinde) tekrar göster
    nextStatus = 'learning';
    repetitions = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    nextReviewDate = new Date(now.getTime() + 10 * 60 * 1000);
    unknownCount += 1;
  } else if (rating === 'hard') {
    // Zorlandım: 1 gün sonra tekrar göster
    nextStatus = 'learning';
    repetitions = Math.max(1, repetitions);
    intervalDays = 1;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.15).toFixed(2)));
    nextReviewDate = new Date(now.getTime() + 1 * MS_PER_DAY);
    hardCount += 1;
  } else {
    // Biliyorum: Doğrudan öğrenildi olarak işaretle ve aralıklı tekrar süresini uzat
    repetitions += 1;
    nextStatus = 'learned';
    if (repetitions === 1) {
      intervalDays = 3;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(7, Math.round(intervalDays * easeFactor));
    }
    easeFactor = Math.min(2.8, Number((easeFactor + 0.1).toFixed(2)));
    nextReviewDate = new Date(now.getTime() + intervalDays * MS_PER_DAY);
    knownCount += 1;
  }

  return {
    status: nextStatus,
    repetitions,
    easeFactor,
    intervalDays,
    nextReviewAt: nextReviewDate.toISOString(),
    lastReviewedAt: nowIso,
    unknownCount,
    hardCount,
    knownCount,
    updatedAt: nowIso,
  };
}

export function getLocalDateKey(isoOrDate: string | Date): string {
  const d = toValidDate(isoOrDate);
  if (!d) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getEndOfLocalDayMs(dateKey: string): number {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Date.now();
  }
  const [year, month, day] = parts;
  return new Date(year, month - 1, day, 23, 59, 59, 999).getTime();
}

export function getLastNDaysKeys(days: number, referenceDate = new Date()): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - i);
    keys.push(getLocalDateKey(d));
  }
  return keys;
}

export function formatShortTurkishDate(isoString: string): string {
  const parsed = toValidDate(isoString);
  if (!parsed) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'short',
    }).format(parsed);
  } catch {
    return isoString.slice(0, 10);
  }
}

export function formatNextReviewLabel(word: Word, now = new Date()): string {
  const target = toValidDate(word.nextReviewAt);
  if (!target) return 'Bugün tekrar';

  const todayKey = getLocalDateKey(now);
  const targetKey = getLocalDateKey(target);

  if (target.getTime() <= now.getTime() || targetKey === todayKey) {
    return 'Bugün tekrar';
  }

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diffDays = Math.round((startOfTarget.getTime() - startOfToday.getTime()) / MS_PER_DAY);

  if (diffDays <= 0) return 'Bugün tekrar';
  if (diffDays === 1) return 'Yarın';
  return `${diffDays} gün sonra`;
}

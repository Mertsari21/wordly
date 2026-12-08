import { createSeedWorkspace } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  Category,
  ReviewRating,
  StudyLog,
  Tag,
  UserProfile,
  Word,
  WorkspaceSnapshot,
} from '../types/vocab';
import { applyReviewToWord } from '../utils/srs';

const PROFILES_KEY = 'wordly_v1_profiles';
const ACTIVE_USER_KEY = 'wordly_v1_active_user';
const WORKSPACE_PREFIX = 'wordly_v1_workspace_';

export function createEntityId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function safeSetLocalStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    throw new Error('Tarayıcı yerel depolama alanı dolu veya kullanılamıyor.');
  }
}

// ---------- LocalStorage Multi-User Helpers ----------

export function getLocalProfiles(): UserProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  const defaultProfile: UserProfile = {
    id: 'local-user-default',
    name: 'Kişisel Alanım',
    email: 'yerel@wordly.app',
    dailyGoal: 15,
    createdAt: new Date().toISOString(),
  };
  try {
    safeSetLocalStorage(PROFILES_KEY, JSON.stringify([defaultProfile]));
    safeSetLocalStorage(ACTIVE_USER_KEY, defaultProfile.id);
  } catch {
    // Ignore initial storage failure in restricted private browsing
  }
  return [defaultProfile];
}

export function getActiveLocalUserId(): string {
  const profiles = getLocalProfiles();
  try {
    const saved = localStorage.getItem(ACTIVE_USER_KEY);
    if (saved && profiles.some((p) => p.id === saved)) {
      return saved;
    }
    safeSetLocalStorage(ACTIVE_USER_KEY, profiles[0].id);
  } catch {
    // ignore storage access issues
  }
  return profiles[0].id;
}

export function setActiveLocalUserId(userId: string): void {
  try {
    safeSetLocalStorage(ACTIVE_USER_KEY, userId);
  } catch {
    // ignore
  }
}

export function createLocalProfile(name: string, email = ''): UserProfile {
  const profiles = getLocalProfiles();
  const newProfile: UserProfile = {
    id: `local-${Date.now()}`,
    name: name.trim() || 'Yeni Öğrenci',
    email: email.trim() || 'yerel@wordly.app',
    dailyGoal: 15,
    createdAt: new Date().toISOString(),
  };
  const updated = [...profiles, newProfile];
  safeSetLocalStorage(PROFILES_KEY, JSON.stringify(updated));
  safeSetLocalStorage(ACTIVE_USER_KEY, newProfile.id);
  const seeded = createSeedWorkspace(newProfile);
  saveLocalWorkspace(newProfile.id, seeded);
  return newProfile;
}

export function loadLocalWorkspace(userId: string): WorkspaceSnapshot {
  const profiles = getLocalProfiles();
  const profile = profiles.find((p) => p.id === userId) || profiles[0];
  try {
    const raw = localStorage.getItem(`${WORKSPACE_PREFIX}${profile.id}`);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (parsed && Array.isArray(parsed.words)) {
        return {
          profile: parsed.profile || profile,
          categories: Array.isArray(parsed.categories) ? parsed.categories : [],
          tags: Array.isArray(parsed.tags) ? parsed.tags : [],
          words: parsed.words,
          studyLogs: Array.isArray(parsed.studyLogs) ? parsed.studyLogs : [],
        };
      }
    }
  } catch {
    // fallback to seed
  }
  const seeded = createSeedWorkspace(profile);
  try {
    saveLocalWorkspace(profile.id, seeded);
  } catch {
    // Ignore write failure in read-only/full storage
  }
  return seeded;
}

export function saveLocalWorkspace(userId: string, snapshot: WorkspaceSnapshot): void {
  safeSetLocalStorage(`${WORKSPACE_PREFIX}${userId}`, JSON.stringify(snapshot));
  // Keep profile list synced
  const profiles = getLocalProfiles();
  const nextProfiles = profiles.map((p) => (p.id === userId ? snapshot.profile : p));
  safeSetLocalStorage(PROFILES_KEY, JSON.stringify(nextProfiles));
}

export function resetLocalWorkspace(userId: string): WorkspaceSnapshot {
  const profiles = getLocalProfiles();
  const profile = profiles.find((p) => p.id === userId) || profiles[0];
  const seeded = createSeedWorkspace(profile);
  saveLocalWorkspace(profile.id, seeded);
  return seeded;
}

// ---------- Supabase Sync Helpers ----------

export async function loadSupabaseWorkspace(
  userId: string,
  email: string
): Promise<WorkspaceSnapshot> {
  if (!supabase) {
    throw new Error('Supabase istemcisi yapılandırılmamış.');
  }

  // 1. Load or create profile
  let { data: profileRow, error: profileReadError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (profileReadError) {
    throw new Error(`Profil okunamadı: ${profileReadError.message}`);
  }

  if (!profileRow) {
    const displayName = email ? email.split('@')[0] : 'Öğrenci';
    const { data: inserted, error: profileInsertError } = await supabase
      .from('profiles')
      .upsert({
        id: userId,
        name: displayName,
        email,
        daily_goal: 15,
      })
      .select()
      .single();

    if (profileInsertError) {
      throw new Error(`Profil oluşturulamadı: ${profileInsertError.message}`);
    }
    profileRow = inserted;
  }

  const profile: UserProfile = {
    id: userId,
    name: profileRow?.name || 'Öğrenci',
    email: profileRow?.email || email,
    dailyGoal: profileRow?.daily_goal || 15,
    createdAt: profileRow?.created_at || new Date().toISOString(),
  };

  // 2. Fetch categories, tags, words, word_tags, study_logs
  const [catRes, tagRes, wordRes, wtRes, logRes] = await Promise.all([
    supabase
      .from('categories')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('tags')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('words')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase.from('word_tags').select('*').eq('user_id', userId),
    supabase
      .from('study_logs')
      .select('*')
      .eq('user_id', userId)
      .order('studied_at', { ascending: false }),
  ]);

  if (catRes.error || tagRes.error || wordRes.error || wtRes.error || logRes.error) {
    const firstErr =
      catRes.error || tagRes.error || wordRes.error || wtRes.error || logRes.error;
    throw new Error(firstErr?.message || 'Bulut verileri yüklenemedi.');
  }

  const categoriesData = catRes.data || [];
  const tagsData = tagRes.data || [];
  const wordsData = wordRes.data || [];

  // First-time Supabase user (no errors, genuinely empty workspace): seed starter vocabulary once
  if (categoriesData.length === 0 && tagsData.length === 0 && wordsData.length === 0) {
    const seed = createSeedWorkspace(profile);
    return seedSupabaseForUser(userId, profile, seed);
  }

  const wordTagMap = new Map<string, string[]>();
  for (const row of wtRes.data || []) {
    const existing = wordTagMap.get(row.word_id) || [];
    existing.push(row.tag_id);
    wordTagMap.set(row.word_id, existing);
  }

  const categories: Category[] = categoriesData.map((c) => ({
    id: c.id,
    userId: c.user_id,
    name: c.name,
    description: c.description || '',
    color: c.color || '#1D5CE5',
    createdAt: c.created_at,
  }));

  const tags: Tag[] = tagsData.map((t) => ({
    id: t.id,
    userId: t.user_id,
    name: t.name,
    color: t.color || '#1D5CE5',
    createdAt: t.created_at,
  }));

  const words: Word[] = wordsData.map((w) => ({
    id: w.id,
    userId: w.user_id,
    english: w.english,
    turkish: w.turkish,
    wordType: w.word_type,
    exampleEn: w.example_en || '',
    exampleTr: w.example_tr || '',
    note: w.note || '',
    categoryId: w.category_id,
    tagIds: wordTagMap.get(w.id) || [],
    status: w.status,
    repetitions: w.repetitions,
    easeFactor: Number(w.ease_factor),
    intervalDays: w.interval_days,
    nextReviewAt: w.next_review_at,
    lastReviewedAt: w.last_reviewed_at,
    unknownCount: w.unknown_count,
    hardCount: w.hard_count,
    knownCount: w.known_count,
    createdAt: w.created_at,
    updatedAt: w.updated_at,
  }));

  const studyLogs: StudyLog[] = (logRes.data || []).map((l) => ({
    id: l.id,
    userId: l.user_id,
    wordId: l.word_id,
    rating: l.rating,
    studiedAt: l.studied_at,
  }));

  return { profile, categories, tags, words, studyLogs };
}

async function seedSupabaseForUser(
  userId: string,
  profile: UserProfile,
  seed: WorkspaceSnapshot
): Promise<WorkspaceSnapshot> {
  if (!supabase) throw new Error('Supabase istemcisi yapılandırılmamış.');

  const catIdMap = new Map<string, string>();
  const categories: Category[] = seed.categories.map((c) => {
    const newId = createEntityId('cat');
    catIdMap.set(c.id, newId);
    return { ...c, id: newId, userId };
  });

  if (categories.length > 0) {
    const { error } = await supabase.from('categories').insert(
      categories.map((c) => ({
        id: c.id,
        user_id: userId,
        name: c.name,
        description: c.description,
        color: c.color,
        created_at: c.createdAt,
      }))
    );
    if (error) throw new Error(error.message);
  }

  const tagIdMap = new Map<string, string>();
  const tags: Tag[] = seed.tags.map((t) => {
    const newId = createEntityId('tag');
    tagIdMap.set(t.id, newId);
    return { ...t, id: newId, userId };
  });

  if (tags.length > 0) {
    const { error } = await supabase.from('tags').insert(
      tags.map((t) => ({
        id: t.id,
        user_id: userId,
        name: t.name,
        color: t.color,
        created_at: t.createdAt,
      }))
    );
    if (error) throw new Error(error.message);
  }

  const wordIdMap = new Map<string, string>();
  const words: Word[] = seed.words.map((w) => {
    const newId = createEntityId('word');
    wordIdMap.set(w.id, newId);
    return {
      ...w,
      id: newId,
      userId,
      categoryId: w.categoryId ? catIdMap.get(w.categoryId) || null : null,
      tagIds: w.tagIds
        .map((tid) => tagIdMap.get(tid))
        .filter((tid): tid is string => Boolean(tid)),
    };
  });

  if (words.length > 0) {
    const { error: wordsErr } = await supabase.from('words').insert(
      words.map((w) => ({
        id: w.id,
        user_id: userId,
        english: w.english,
        turkish: w.turkish,
        word_type: w.wordType,
        example_en: w.exampleEn,
        example_tr: w.exampleTr,
        note: w.note,
        category_id: w.categoryId,
        status: w.status,
        repetitions: w.repetitions,
        ease_factor: w.easeFactor,
        interval_days: w.intervalDays,
        next_review_at: w.nextReviewAt,
        last_reviewed_at: w.lastReviewedAt,
        unknown_count: w.unknownCount,
        hard_count: w.hardCount,
        known_count: w.knownCount,
        created_at: w.createdAt,
        updated_at: w.updatedAt,
      }))
    );
    if (wordsErr) throw new Error(wordsErr.message);

    const wordTagRows = words.flatMap((w) =>
      w.tagIds.map((tagId) => ({
        word_id: w.id,
        tag_id: tagId,
        user_id: userId,
      }))
    );

    if (wordTagRows.length > 0) {
      const { error: wtErr } = await supabase.from('word_tags').insert(wordTagRows);
      if (wtErr) throw new Error(wtErr.message);
    }
  }

  const studyLogs: StudyLog[] = seed.studyLogs
    .map((l) => {
      const mappedWordId = wordIdMap.get(l.wordId);
      if (!mappedWordId) return null;
      return {
        ...l,
        id: createEntityId('log'),
        userId,
        wordId: mappedWordId,
      };
    })
    .filter((l): l is StudyLog => Boolean(l));

  if (studyLogs.length > 0) {
    const { error: logErr } = await supabase.from('study_logs').insert(
      studyLogs.map((l) => ({
        id: l.id,
        user_id: userId,
        word_id: l.wordId,
        rating: l.rating,
        studied_at: l.studiedAt,
      }))
    );
    if (logErr) throw new Error(logErr.message);
  }

  return { profile, categories, tags, words, studyLogs };
}

export async function persistWorkspaceReplaceSupabase(
  userId: string,
  snapshot: WorkspaceSnapshot
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  // Delete existing user records cleanly in dependency order (RLS restricts to user_id = auth.uid())
  const { error: delLogsErr } = await supabase.from('study_logs').delete().eq('user_id', userId);
  if (delLogsErr) throw new Error(delLogsErr.message);

  const { error: delWtErr } = await supabase.from('word_tags').delete().eq('user_id', userId);
  if (delWtErr) throw new Error(delWtErr.message);

  const { error: delWordsErr } = await supabase.from('words').delete().eq('user_id', userId);
  if (delWordsErr) throw new Error(delWordsErr.message);

  const { error: delTagsErr } = await supabase.from('tags').delete().eq('user_id', userId);
  if (delTagsErr) throw new Error(delTagsErr.message);

  const { error: delCatsErr } = await supabase.from('categories').delete().eq('user_id', userId);
  if (delCatsErr) throw new Error(delCatsErr.message);

  await seedSupabaseForUser(userId, snapshot.profile, snapshot);
}

export async function persistWordCreate(
  mode: 'local' | 'supabase',
  userId: string,
  word: Word
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error: wordError } = await supabase.from('words').insert({
      id: word.id,
      user_id: userId,
      english: word.english,
      turkish: word.turkish,
      word_type: word.wordType,
      example_en: word.exampleEn,
      example_tr: word.exampleTr,
      note: word.note,
      category_id: word.categoryId,
      status: word.status,
      repetitions: word.repetitions,
      ease_factor: word.easeFactor,
      interval_days: word.intervalDays,
      next_review_at: word.nextReviewAt,
      last_reviewed_at: word.lastReviewedAt,
      unknown_count: word.unknownCount,
      hard_count: word.hardCount,
      known_count: word.knownCount,
      created_at: word.createdAt,
      updated_at: word.updatedAt,
    });
    if (wordError) throw new Error(wordError.message);

    if (word.tagIds.length > 0) {
      const { error: wtError } = await supabase.from('word_tags').insert(
        word.tagIds.map((tagId) => ({
          word_id: word.id,
          tag_id: tagId,
          user_id: userId,
        }))
      );
      if (wtError) throw new Error(wtError.message);
    }
  }
}

export async function persistWordsBulkCreate(
  mode: 'local' | 'supabase',
  userId: string,
  words: Word[]
): Promise<void> {
  if (words.length === 0) return;
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const wordRows = words.map((word) => ({
      id: word.id,
      user_id: userId,
      english: word.english,
      turkish: word.turkish,
      word_type: word.wordType,
      example_en: word.exampleEn,
      example_tr: word.exampleTr,
      note: word.note,
      category_id: word.categoryId,
      status: word.status,
      repetitions: word.repetitions,
      ease_factor: word.easeFactor,
      interval_days: word.intervalDays,
      next_review_at: word.nextReviewAt,
      last_reviewed_at: word.lastReviewedAt,
      unknown_count: word.unknownCount,
      hard_count: word.hardCount,
      known_count: word.knownCount,
      created_at: word.createdAt,
      updated_at: word.updatedAt,
    }));

    const { error: wordsErr } = await supabase.from('words').insert(wordRows);
    if (wordsErr) throw new Error(wordsErr.message);

    const tagRows = words.flatMap((word) =>
      word.tagIds.map((tagId) => ({
        word_id: word.id,
        tag_id: tagId,
        user_id: userId,
      }))
    );
    if (tagRows.length > 0) {
      const { error: wtErr } = await supabase.from('word_tags').insert(tagRows);
      if (wtErr) throw new Error(wtErr.message);
    }
  }
}

export async function persistWordUpdate(
  mode: 'local' | 'supabase',
  userId: string,
  word: Word
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error: updateErr } = await supabase
      .from('words')
      .update({
        english: word.english,
        turkish: word.turkish,
        word_type: word.wordType,
        example_en: word.exampleEn,
        example_tr: word.exampleTr,
        note: word.note,
        category_id: word.categoryId,
        status: word.status,
        repetitions: word.repetitions,
        ease_factor: word.easeFactor,
        interval_days: word.intervalDays,
        next_review_at: word.nextReviewAt,
        last_reviewed_at: word.lastReviewedAt,
        unknown_count: word.unknownCount,
        hard_count: word.hardCount,
        known_count: word.knownCount,
        updated_at: word.updatedAt,
      })
      .eq('id', word.id)
      .eq('user_id', userId);
    if (updateErr) throw new Error(updateErr.message);

    const { error: delWtErr } = await supabase
      .from('word_tags')
      .delete()
      .eq('word_id', word.id)
      .eq('user_id', userId);
    if (delWtErr) throw new Error(delWtErr.message);

    if (word.tagIds.length > 0) {
      const { error: insWtErr } = await supabase.from('word_tags').insert(
        word.tagIds.map((tagId) => ({
          word_id: word.id,
          tag_id: tagId,
          user_id: userId,
        }))
      );
      if (insWtErr) throw new Error(insWtErr.message);
    }
  }
}

export async function persistWordDelete(
  mode: 'local' | 'supabase',
  userId: string,
  wordId: string
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('words')
      .delete()
      .eq('id', wordId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }
}

export async function persistCategoryCreate(
  mode: 'local' | 'supabase',
  userId: string,
  category: Category
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('categories').insert({
      id: category.id,
      user_id: userId,
      name: category.name,
      description: category.description,
      color: category.color,
      created_at: category.createdAt,
    });
    if (error) throw new Error(error.message);
  }
}

export async function persistCategoryUpdate(
  mode: 'local' | 'supabase',
  userId: string,
  category: Category
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('categories')
      .update({
        name: category.name,
        description: category.description,
        color: category.color,
      })
      .eq('id', category.id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }
}

export async function persistCategoryDelete(
  mode: 'local' | 'supabase',
  userId: string,
  categoryId: string
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', categoryId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }
}

export async function persistTagCreate(
  mode: 'local' | 'supabase',
  userId: string,
  tag: Tag
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('tags').insert({
      id: tag.id,
      user_id: userId,
      name: tag.name,
      color: tag.color,
      created_at: tag.createdAt,
    });
    if (error) throw new Error(error.message);
  }
}

export async function persistTagUpdate(
  mode: 'local' | 'supabase',
  userId: string,
  tag: Tag
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('tags')
      .update({
        name: tag.name,
        color: tag.color,
      })
      .eq('id', tag.id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }
}

export async function persistTagDelete(
  mode: 'local' | 'supabase',
  userId: string,
  tagId: string
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('tags')
      .delete()
      .eq('id', tagId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  }
}

export async function persistReview(
  mode: 'local' | 'supabase',
  userId: string,
  updatedWord: Word,
  log: StudyLog
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const [wordRes, logRes] = await Promise.all([
      supabase
        .from('words')
        .update({
          status: updatedWord.status,
          repetitions: updatedWord.repetitions,
          ease_factor: updatedWord.easeFactor,
          interval_days: updatedWord.intervalDays,
          next_review_at: updatedWord.nextReviewAt,
          last_reviewed_at: updatedWord.lastReviewedAt,
          unknown_count: updatedWord.unknownCount,
          hard_count: updatedWord.hardCount,
          known_count: updatedWord.knownCount,
          updated_at: updatedWord.updatedAt,
        })
        .eq('id', updatedWord.id)
        .eq('user_id', userId),
      supabase.from('study_logs').insert({
        id: log.id,
        user_id: userId,
        word_id: log.wordId,
        rating: log.rating,
        studied_at: log.studiedAt,
      }),
    ]);

    if (wordRes.error) throw new Error(wordRes.error.message);
    if (logRes.error) throw new Error(logRes.error.message);
  }
}

export async function persistProfileUpdate(
  mode: 'local' | 'supabase',
  profile: UserProfile
): Promise<void> {
  if (mode === 'supabase' && isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('profiles')
      .update({
        name: profile.name,
        daily_goal: profile.dailyGoal,
      })
      .eq('id', profile.id);
    if (error) throw new Error(error.message);
  }
}

export function buildNewWord(
  userId: string,
  input: {
    english: string;
    turkish: string;
    wordType: Word['wordType'];
    exampleEn: string;
    exampleTr: string;
    note: string;
    categoryId: string | null;
    tagIds: string[];
    status: Word['status'];
  }
): Word {
  const now = new Date().toISOString();
  return {
    id: createEntityId('word'),
    userId,
    english: input.english.trim(),
    turkish: input.turkish.trim(),
    wordType: input.wordType,
    exampleEn: input.exampleEn.trim(),
    exampleTr: input.exampleTr.trim(),
    note: input.note.trim(),
    categoryId: input.categoryId,
    tagIds: input.tagIds,
    status: input.status,
    repetitions: input.status === 'learned' ? 2 : input.status === 'learning' ? 1 : 0,
    easeFactor: 2.5,
    intervalDays: input.status === 'learned' ? 5 : input.status === 'learning' ? 1 : 0,
    nextReviewAt: now,
    lastReviewedAt: null,
    unknownCount: 0,
    hardCount: 0,
    knownCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function applyStudyRating(
  word: Word,
  rating: ReviewRating
): { updatedWord: Word; log: StudyLog } {
  const patch = applyReviewToWord(word, rating);
  const updatedWord: Word = {
    ...word,
    ...patch,
  };
  const log: StudyLog = {
    id: createEntityId('log'),
    userId: word.userId,
    wordId: word.id,
    rating,
    studiedAt: new Date().toISOString(),
  };
  return { updatedWord, log };
}

export function createCategoryEntity(
  userId: string,
  input: { name: string; description: string; color: string }
): Category {
  return {
    id: createEntityId('cat'),
    userId,
    name: input.name.trim(),
    description: input.description.trim(),
    color: input.color,
    createdAt: new Date().toISOString(),
  };
}

export function createTagEntity(
  userId: string,
  input: { name: string; color: string }
): Tag {
  return {
    id: createEntityId('tag'),
    userId,
    name: input.name.trim(),
    color: input.color,
    createdAt: new Date().toISOString(),
  };
}

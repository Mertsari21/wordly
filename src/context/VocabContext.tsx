import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isPackCategory } from '../data/wordPacks';
import {
  applyStudyRating,
  buildNewWord,
  createCategoryEntity,
  createEntityId,
  createLocalProfile,
  getActiveLocalUserId,
  getLocalProfiles,
  loadLocalWorkspace,
  loadSupabaseWorkspace,
  persistCategoryCreate,
  persistCategoryDelete,
  persistCategoryUpdate,
  persistProfileUpdate,
  persistReview,
  persistWordCreate,
  persistWordDelete,
  persistWordsBulkCreate,
  persistWordsBulkDelete,
  persistWordUpdate,
  persistWorkspaceReplaceSupabase,
  resetLocalWorkspace,
  saveLocalWorkspace,
  setActiveLocalUserId,
} from '../services/vocabRepository';
import {
  PALETTE_SWATCHES,
  WORD_TYPES,
  type AppView,
  type Category,
  type FlashcardLaunchConfig,
  type LearningStatus,
  type ReviewRating,
  type StudyLog,
  type UserProfile,
  type Word,
  type WordType,
  type WorkspaceSnapshot,
} from '../types/vocab';

export interface WordInput {
  english: string;
  turkish: string;
  wordType: Word['wordType'];
  exampleEn: string;
  exampleTr: string;
  note: string;
  categoryId: string | null;
  status: Word['status'];
}

interface VocabContextValue {
  storageMode: 'local' | 'supabase';
  isSupabaseReady: boolean;
  isSupabaseAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  operationError: string | null;
  clearOperationError: () => void;

  // Navigation & Launch Helpers
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  notebookFilterCategoryId: string | 'all';
  setNotebookFilterCategoryId: (id: string | 'all') => void;
  flashcardLaunch: FlashcardLaunchConfig | null;
  launchFlashcards: (config: FlashcardLaunchConfig) => void;
  clearFlashcardLaunch: () => void;

  // Quick Add / Edit Word Modal
  isWordModalOpen: boolean;
  editingWord: Word | null;
  openAddWordModal: (prefill?: { categoryId?: string | null }) => void;
  openEditWordModal: (word: Word) => void;
  closeWordModal: () => void;
  wordModalPrefill: { categoryId?: string | null } | null;

  // Data
  profile: UserProfile;
  localProfiles: UserProfile[];
  categories: Category[];
  words: Word[];
  studyLogs: StudyLog[];

  // Word CRUD
  addWord: (input: WordInput) => Promise<Word>;
  addWordsBulk: (
    inputs: WordInput[],
    options?: { packCategoryId?: string }
  ) => Promise<number>;
  updateWord: (id: string, input: WordInput) => Promise<void>;
  deleteWord: (id: string) => Promise<void>;
  deleteWordsBulk: (ids: string[]) => Promise<number>;

  // Category CRUD
  addCategory: (input: { name: string; description: string; color: string }) => Promise<Category>;
  updateCategory: (id: string, input: { name: string; description: string; color: string }) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  // Study / SRS
  recordStudyRating: (wordId: string, rating: ReviewRating) => Promise<Word | null>;

  // Profile & Multi-User & Backup
  updateProfile: (patch: { name?: string; dailyGoal?: number }) => Promise<void>;
  switchLocalProfile: (userId: string) => void;
  createAndSwitchLocalProfile: (name: string) => void;
  exportWorkspaceJson: () => string;
  importWorkspaceJson: (jsonText: string) => Promise<boolean>;
  resetDemoData: () => void;

  // Supabase Auth
  signInSupabase: (email: string, password: string) => Promise<void>;
  signUpSupabase: (
    email: string,
    password: string,
    name: string
  ) => Promise<'signed_in' | 'needs_confirmation'>;
  signOutSupabase: () => Promise<void>;
}

const VALID_WORD_TYPES = new Set<WordType>(WORD_TYPES.map((t) => t.value));
const VALID_STATUSES = new Set<LearningStatus>(['new', 'learning', 'learned']);
const VALID_RATINGS = new Set<ReviewRating>(['unknown', 'hard', 'known']);

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-posta veya şifre hatalı. Lütfen kontrol edip tekrar dene.';
  }
  if (lower.includes('email not confirmed')) {
    return 'E-posta adresin henüz doğrulanmamış. Gelen kutundaki onay bağlantısına tıkla.';
  }
  if (lower.includes('user already registered')) {
    return 'Bu e-posta adresiyle kayıtlı bir hesap zaten var.';
  }
  if (lower.includes('password should be at least')) {
    return 'Şifre en az 6 karakter olmalıdır.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar dene.';
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return 'İnternet bağlantısı kurulamadı. Bağlantını kontrol et.';
  }
  return message;
}

const VocabContext = createContext<VocabContextValue | null>(null);

export const VocabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [isSupabaseAuthenticated, setIsSupabaseAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [notebookFilterCategoryId, setNotebookFilterCategoryId] = useState<string | 'all'>('all');
  const [flashcardLaunch, setFlashcardLaunch] = useState<FlashcardLaunchConfig | null>(null);

  const [isWordModalOpen, setIsWordModalOpen] = useState(false);
  const [editingWord, setEditingWord] = useState<Word | null>(null);
  const [wordModalPrefill, setWordModalPrefill] = useState<{
    categoryId?: string | null;
  } | null>(null);

  const [localProfiles, setLocalProfiles] = useState<UserProfile[]>(() => getLocalProfiles());
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(() => {
    const activeId = getActiveLocalUserId();
    return loadLocalWorkspace(activeId);
  });

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const storageModeRef = useRef(storageMode);
  storageModeRef.current = storageMode;

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearOperationError = useCallback(() => setOperationError(null), []);

  // Check Supabase auth session on mount if configured
  useEffect(() => {
    let isMounted = true;

    async function init() {
      if (isSupabaseConfigured && supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data.session?.user && isMounted) {
            try {
              const remote = await loadSupabaseWorkspace(
                data.session.user.id,
                data.session.user.email || ''
              );
              if (isMounted) {
                setSnapshot(remote);
                setStorageMode('supabase');
                setIsSupabaseAuthenticated(true);
              }
            } catch {
              if (isMounted) {
                setStorageMode('local');
                setOperationError(
                  'Bulut verilerine ulaşılamadı; yerel verilerle devam ediliyor.'
                );
              }
            }
          }
        } catch {
          if (isMounted) {
            setStorageMode('local');
          }
        }
      }
      if (isMounted) setIsLoading(false);
    }

    init();

    if (isSupabaseConfigured && supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!isMounted) return;
        if (session?.user) {
          try {
            const remote = await loadSupabaseWorkspace(
              session.user.id,
              session.user.email || ''
            );
            if (!isMounted) return;
            setSnapshot(remote);
            setStorageMode('supabase');
            setIsSupabaseAuthenticated(true);
            setOperationError(null);
          } catch {
            if (!isMounted) return;
            setStorageMode('local');
            setOperationError(
              'Bulut hesabı senkronize edilemedi; yerel moda geçildi.'
            );
          }
        } else {
          setIsSupabaseAuthenticated(false);
          setStorageMode('local');
          const activeId = getActiveLocalUserId();
          setSnapshot(loadLocalWorkspace(activeId));
        }
      });
      return () => {
        isMounted = false;
        listener.subscription.unsubscribe();
      };
    }

    return () => {
      isMounted = false;
    };
  }, []);

  const commitState = useCallback(
    (updater: (prev: WorkspaceSnapshot) => WorkspaceSnapshot) => {
      setSnapshot((prev) => {
        const next = updater(prev);
        snapshotRef.current = next;
        if (storageModeRef.current === 'local') {
          try {
            saveLocalWorkspace(next.profile.id, next);
            setLocalProfiles(getLocalProfiles());
          } catch (err) {
            setOperationError(
              err instanceof Error ? err.message : 'Veriler yerel depolamaya kaydedilemedi.'
            );
          }
        }
        return next;
      });
    },
    []
  );

  // Word Modal Controls
  const openAddWordModal = useCallback(
    (prefill?: { categoryId?: string | null }) => {
      setEditingWord(null);
      setWordModalPrefill(prefill || null);
      setIsWordModalOpen(true);
    },
    []
  );

  const openEditWordModal = useCallback((word: Word) => {
    setEditingWord(word);
    setWordModalPrefill(null);
    setIsWordModalOpen(true);
  }, []);

  const closeWordModal = useCallback(() => {
    setIsWordModalOpen(false);
    setEditingWord(null);
    setWordModalPrefill(null);
  }, []);

  // Flashcard Launcher
  const launchFlashcards = useCallback((config: FlashcardLaunchConfig) => {
    setFlashcardLaunch(config);
    setActiveView('flashcards');
  }, []);

  const clearFlashcardLaunch = useCallback(() => {
    setFlashcardLaunch(null);
  }, []);

  // CRUD: Words
  const addWord = useCallback(
    async (input: WordInput) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const newWord = buildNewWord(prevSnap.profile.id, input);

      commitState((prev) => ({
        ...prev,
        words: [newWord, ...prev.words],
      }));

      try {
        await persistWordCreate(mode, prevSnap.profile.id, newWord);
        setOperationError(null);
        return newWord;
      } catch {
        commitState((prev) => ({
          ...prev,
          words: prev.words.filter((w) => w.id !== newWord.id),
        }));
        const msg = 'Kelime buluta kaydedilemedi. İnternet bağlantını kontrol et.';
        setOperationError(msg);
        throw new Error(msg);
      }
    },
    [commitState]
  );

  const addWordsBulk = useCallback(
    async (
      inputs: WordInput[],
      options?: { packCategoryId?: string }
    ): Promise<number> => {
      if (inputs.length === 0) return 0;

      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const packCategoryIds = new Set(
        prevSnap.categories.filter(isPackCategory).map((c) => c.id)
      );
      if (options?.packCategoryId) {
        packCategoryIds.add(options.packCategoryId);
      }
      const getScopeKey = (categoryId: string | null, english: string) => {
        const scope =
          categoryId && packCategoryIds.has(categoryId) ? categoryId : '__personal__';
        return `${scope}:${english.trim().toLowerCase()}`;
      };

      const existingKeys = new Set(
        prevSnap.words.map((w) => getScopeKey(w.categoryId, w.english))
      );
      const newWords: Word[] = [];

      for (const input of inputs) {
        const cleanEnglish = input.english.trim().toLowerCase();
        if (!cleanEnglish) continue;
        const key = getScopeKey(input.categoryId, cleanEnglish);
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        newWords.push(buildNewWord(prevSnap.profile.id, input));
      }

      if (newWords.length === 0) return 0;

      const insertedIds = new Set(newWords.map((w) => w.id));
      commitState((prev) => {
        const prevPackCategoryIds = new Set(
          prev.categories.filter(isPackCategory).map((c) => c.id)
        );
        if (options?.packCategoryId) {
          prevPackCategoryIds.add(options.packCategoryId);
        }
        const prevScopeKey = (categoryId: string | null, english: string) => {
          const scope =
            categoryId && prevPackCategoryIds.has(categoryId)
              ? categoryId
              : '__personal__';
          return `${scope}:${english.trim().toLowerCase()}`;
        };
        const prevKeys = new Set(
          prev.words.map((w) => prevScopeKey(w.categoryId, w.english))
        );
        const filtered = newWords.filter(
          (w) => !prevKeys.has(prevScopeKey(w.categoryId, w.english))
        );
        if (filtered.length === 0) return prev;
        return {
          ...prev,
          words: [...filtered, ...prev.words],
        };
      });

      try {
        await persistWordsBulkCreate(mode, prevSnap.profile.id, newWords);
        setOperationError(null);
        return newWords.length;
      } catch {
        commitState((prev) => ({
          ...prev,
          words: prev.words.filter((w) => !insertedIds.has(w.id)),
        }));
        const msg = 'Kelimeler buluta eklenemedi. Lütfen tekrar dene.';
        setOperationError(msg);
        throw new Error(msg);
      }
    },
    [commitState]
  );

  const updateWord = useCallback(
    async (id: string, input: WordInput) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const existing = prevSnap.words.find((w) => w.id === id);
      if (!existing) return;

      const updatedEntity: Word = {
        ...existing,
        english: input.english.trim(),
        turkish: input.turkish.trim(),
        wordType: input.wordType,
        exampleEn: input.exampleEn.trim(),
        exampleTr: input.exampleTr.trim(),
        note: input.note.trim(),
        categoryId: input.categoryId,
        status: input.status,
        updatedAt: new Date().toISOString(),
      };

      commitState((prev) => ({
        ...prev,
        words: prev.words.map((w) => (w.id === id ? updatedEntity : w)),
      }));

      try {
        await persistWordUpdate(mode, prevSnap.profile.id, updatedEntity);
        setOperationError(null);
      } catch {
        commitState((prev) => ({
          ...prev,
          words: prev.words.map((w) => (w.id === id ? existing : w)),
        }));
        const msg = 'Kelime güncellenemedi. Bağlantını kontrol edip tekrar dene.';
        setOperationError(msg);
        throw new Error(msg);
      }
    },
    [commitState]
  );

  const deleteWord = useCallback(
    async (id: string) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const removedWord = prevSnap.words.find((w) => w.id === id);
      if (!removedWord) return;
      const removedLogs = prevSnap.studyLogs.filter((l) => l.wordId === id);

      commitState((prev) => ({
        ...prev,
        words: prev.words.filter((w) => w.id !== id),
        studyLogs: prev.studyLogs.filter((l) => l.wordId !== id),
      }));

      try {
        await persistWordDelete(mode, prevSnap.profile.id, id);
        setOperationError(null);
      } catch {
        commitState((prev) => ({
          ...prev,
          words: [removedWord, ...prev.words],
          studyLogs: [...removedLogs, ...prev.studyLogs],
        }));
        setOperationError('Kelime silinemedi. Lütfen tekrar dene.');
      }
    },
    [commitState]
  );

  const deleteWordsBulk = useCallback(
    async (ids: string[]): Promise<number> => {
      if (ids.length === 0) return 0;

      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const targetIdSet = new Set(ids);
      const removedWords = prevSnap.words.filter((w) => targetIdSet.has(w.id));
      if (removedWords.length === 0) return 0;

      const removedIds = removedWords.map((w) => w.id);
      const removedIdSet = new Set(removedIds);
      const removedLogs = prevSnap.studyLogs.filter((l) => removedIdSet.has(l.wordId));

      commitState((prev) => ({
        ...prev,
        words: prev.words.filter((w) => !removedIdSet.has(w.id)),
        studyLogs: prev.studyLogs.filter((l) => !removedIdSet.has(l.wordId)),
      }));

      try {
        await persistWordsBulkDelete(mode, prevSnap.profile.id, removedIds);
        setOperationError(null);
        return removedWords.length;
      } catch {
        commitState((prev) => ({
          ...prev,
          words: [...removedWords, ...prev.words],
          studyLogs: [...removedLogs, ...prev.studyLogs],
        }));
        const msg = 'Kelimeler kaldırılamadı. Lütfen tekrar dene.';
        setOperationError(msg);
        throw new Error(msg);
      }
    },
    [commitState]
  );

  // CRUD: Categories
  const addCategory = useCallback(
    async (input: { name: string; description: string; color: string }) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const newCat = createCategoryEntity(prevSnap.profile.id, input);

      commitState((prev) => ({
        ...prev,
        categories: [...prev.categories, newCat],
      }));

      try {
        await persistCategoryCreate(mode, prevSnap.profile.id, newCat);
        setOperationError(null);
        return newCat;
      } catch {
        commitState((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== newCat.id),
        }));
        const msg = 'Kategori oluşturulamadı. Lütfen tekrar dene.';
        setOperationError(msg);
        throw new Error(msg);
      }
    },
    [commitState]
  );

  const updateCategory = useCallback(
    async (id: string, input: { name: string; description: string; color: string }) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const existing = prevSnap.categories.find((c) => c.id === id);
      if (!existing) return;

      const updatedCat: Category = {
        ...existing,
        name: input.name.trim(),
        description: input.description.trim(),
        color: input.color,
      };

      commitState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? updatedCat : c)),
      }));

      try {
        await persistCategoryUpdate(mode, prevSnap.profile.id, updatedCat);
        setOperationError(null);
      } catch {
        commitState((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === id ? existing : c)),
        }));
        const msg = 'Kategori güncellenemedi. Lütfen tekrar dene.';
        setOperationError(msg);
        throw new Error(msg);
      }
    },
    [commitState]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const removedCat = prevSnap.categories.find((c) => c.id === id);
      if (!removedCat) return;
      const affectedWordIds = new Set(
        prevSnap.words.filter((w) => w.categoryId === id).map((w) => w.id)
      );

      commitState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
        words: prev.words.map((w) => (w.categoryId === id ? { ...w, categoryId: null } : w)),
      }));

      if (notebookFilterCategoryId === id) {
        setNotebookFilterCategoryId('all');
      }

      try {
        await persistCategoryDelete(mode, prevSnap.profile.id, id);
        setOperationError(null);
      } catch {
        commitState((prev) => ({
          ...prev,
          categories: [...prev.categories, removedCat],
          words: prev.words.map((w) =>
            affectedWordIds.has(w.id) ? { ...w, categoryId: id } : w
          ),
        }));
        setOperationError('Kategori silinemedi. Lütfen tekrar dene.');
      }
    },
    [commitState, notebookFilterCategoryId]
  );

  // Study / SRS Review
  const recordStudyRating = useCallback(
    async (wordId: string, rating: ReviewRating) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const targetWord = prevSnap.words.find((w) => w.id === wordId);
      if (!targetWord) return null;

      const { updatedWord, log } = applyStudyRating(targetWord, rating);
      commitState((prev) => ({
        ...prev,
        words: prev.words.map((w) => (w.id === wordId ? updatedWord : w)),
        studyLogs: [log, ...prev.studyLogs],
      }));

      try {
        await persistReview(mode, prevSnap.profile.id, updatedWord, log);
        setOperationError(null);
        return updatedWord;
      } catch {
        commitState((prev) => ({
          ...prev,
          words: prev.words.map((w) => (w.id === wordId ? targetWord : w)),
          studyLogs: prev.studyLogs.filter((l) => l.id !== log.id),
        }));
        setOperationError('Çalışma kaydı buluta yazılamadı.');
        return null;
      }
    },
    [commitState]
  );

  // Profile & Multi-user & Backup
  const updateProfile = useCallback(
    async (patch: { name?: string; dailyGoal?: number }) => {
      const prevSnap = snapshotRef.current;
      const mode = storageModeRef.current;
      const prevProfile = prevSnap.profile;

      const nextProfile: UserProfile = {
        ...prevProfile,
        name:
          patch.name !== undefined
            ? patch.name.trim() || prevProfile.name
            : prevProfile.name,
        dailyGoal:
          patch.dailyGoal !== undefined && Number.isFinite(patch.dailyGoal)
            ? Math.max(1, Math.min(200, Math.round(patch.dailyGoal)))
            : prevProfile.dailyGoal,
      };

      commitState((prev) => ({
        ...prev,
        profile: nextProfile,
      }));

      try {
        await persistProfileUpdate(mode, nextProfile);
        setOperationError(null);
      } catch {
        commitState((prev) => ({
          ...prev,
          profile: prevProfile,
        }));
        const msg = 'Profil ayarları kaydedilemedi.';
        setOperationError(msg);
        throw new Error(msg);
      }
    },
    [commitState]
  );

  const switchLocalProfile = useCallback((userId: string) => {
    setActiveLocalUserId(userId);
    const loaded = loadLocalWorkspace(userId);
    snapshotRef.current = loaded;
    setSnapshot(loaded);
    setLocalProfiles(getLocalProfiles());
    setNotebookFilterCategoryId('all');
    setOperationError(null);
  }, []);

  const createAndSwitchLocalProfile = useCallback((name: string) => {
    const created = createLocalProfile(name);
    const loaded = loadLocalWorkspace(created.id);
    snapshotRef.current = loaded;
    setSnapshot(loaded);
    setLocalProfiles(getLocalProfiles());
    setNotebookFilterCategoryId('all');
    setOperationError(null);
  }, []);

  const exportWorkspaceJson = useCallback(() => {
    return JSON.stringify(snapshotRef.current, null, 2);
  }, []);

  const importWorkspaceJson = useCallback(
    async (jsonText: string): Promise<boolean> => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<WorkspaceSnapshot>;
        if (!parsed || typeof parsed !== 'object') return false;
        if (!Array.isArray(parsed.words) || !Array.isArray(parsed.categories)) {
          return false;
        }

        const prevSnap = snapshotRef.current;
        const userId = prevSnap.profile.id;
        const nowIso = new Date().toISOString();

        const catIdMap = new Map<string, string>();
        const cleanCategories: Category[] = parsed.categories
          .filter(
            (c): c is Category =>
              Boolean(c) && typeof c === 'object' && typeof c.name === 'string' && c.name.trim().length > 0
          )
          .slice(0, 500)
          .map((c, idx) => {
            const newId = createEntityId('cat');
            if (typeof c.id === 'string') catIdMap.set(c.id, newId);
            return {
              id: newId,
              userId,
              name: c.name.trim().slice(0, 80),
              description: typeof c.description === 'string' ? c.description.trim().slice(0, 300) : '',
              color:
                typeof c.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.color)
                  ? c.color
                  : PALETTE_SWATCHES[idx % PALETTE_SWATCHES.length],
              createdAt: typeof c.createdAt === 'string' ? c.createdAt : nowIso,
            };
          });

        const wordIdMap = new Map<string, string>();
        const cleanWords: Word[] = parsed.words
          .filter(
            (w): w is Word =>
              Boolean(w) &&
              typeof w === 'object' &&
              typeof w.english === 'string' &&
              w.english.trim().length > 0 &&
              typeof w.turkish === 'string' &&
              w.turkish.trim().length > 0
          )
          .slice(0, 10000)
          .map((w) => {
            const newId = createEntityId('word');
            if (typeof w.id === 'string') wordIdMap.set(w.id, newId);
            return {
              id: newId,
              userId,
              english: w.english.trim().slice(0, 120),
              turkish: w.turkish.trim().slice(0, 200),
              wordType: VALID_WORD_TYPES.has(w.wordType) ? w.wordType : 'Other',
              exampleEn: typeof w.exampleEn === 'string' ? w.exampleEn.trim().slice(0, 400) : '',
              exampleTr: typeof w.exampleTr === 'string' ? w.exampleTr.trim().slice(0, 400) : '',
              note: typeof w.note === 'string' ? w.note.trim().slice(0, 500) : '',
              categoryId:
                typeof w.categoryId === 'string' ? catIdMap.get(w.categoryId) || null : null,
              status: VALID_STATUSES.has(w.status) ? w.status : 'new',
              repetitions: typeof w.repetitions === 'number' && w.repetitions >= 0 ? w.repetitions : 0,
              easeFactor:
                typeof w.easeFactor === 'number' && w.easeFactor >= 1.3 && w.easeFactor <= 3
                  ? w.easeFactor
                  : 2.5,
              intervalDays:
                typeof w.intervalDays === 'number' && w.intervalDays >= 0 ? w.intervalDays : 0,
              nextReviewAt: typeof w.nextReviewAt === 'string' ? w.nextReviewAt : nowIso,
              lastReviewedAt: typeof w.lastReviewedAt === 'string' ? w.lastReviewedAt : null,
              unknownCount:
                typeof w.unknownCount === 'number' && w.unknownCount >= 0 ? w.unknownCount : 0,
              hardCount: typeof w.hardCount === 'number' && w.hardCount >= 0 ? w.hardCount : 0,
              knownCount: typeof w.knownCount === 'number' && w.knownCount >= 0 ? w.knownCount : 0,
              createdAt: typeof w.createdAt === 'string' ? w.createdAt : nowIso,
              updatedAt: typeof w.updatedAt === 'string' ? w.updatedAt : nowIso,
            };
          });

        const cleanLogs: StudyLog[] = (Array.isArray(parsed.studyLogs) ? parsed.studyLogs : [])
          .filter(
            (l): l is StudyLog =>
              Boolean(l) &&
              typeof l === 'object' &&
              typeof l.wordId === 'string' &&
              wordIdMap.has(l.wordId) &&
              VALID_RATINGS.has(l.rating)
          )
          .slice(0, 20000)
          .map((l) => ({
            id: createEntityId('log'),
            userId,
            wordId: wordIdMap.get(l.wordId)!,
            rating: l.rating,
            studiedAt: typeof l.studiedAt === 'string' ? l.studiedAt : nowIso,
          }));

        const goalRaw = parsed.profile?.dailyGoal;
        const cleanGoal =
          typeof goalRaw === 'number' && Number.isFinite(goalRaw)
            ? Math.max(1, Math.min(200, Math.round(goalRaw)))
            : prevSnap.profile.dailyGoal;

        const merged: WorkspaceSnapshot = {
          profile: {
            ...prevSnap.profile,
            dailyGoal: cleanGoal,
          },
          categories: cleanCategories,
          words: cleanWords,
          studyLogs: cleanLogs,
        };

        if (storageModeRef.current === 'supabase') {
          await persistWorkspaceReplaceSupabase(userId, merged);
          await persistProfileUpdate('supabase', merged.profile);
        } else {
          saveLocalWorkspace(merged.profile.id, merged);
          setLocalProfiles(getLocalProfiles());
        }

        snapshotRef.current = merged;
        setSnapshot(merged);
        setNotebookFilterCategoryId('all');
        setOperationError(null);
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const resetDemoData = useCallback(() => {
    const fresh = resetLocalWorkspace(snapshotRef.current.profile.id);
    snapshotRef.current = fresh;
    setSnapshot(fresh);
    setNotebookFilterCategoryId('all');
    setOperationError(null);
  }, []);

  // Supabase Auth Handlers
  const signInSupabase = useCallback(async (email: string, password: string) => {
    if (!supabase) return;
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setAuthError(translateAuthError(error.message));
      throw error;
    }
  }, []);

  const signUpSupabase = useCallback(
    async (
      email: string,
      password: string,
      name: string
    ): Promise<'signed_in' | 'needs_confirmation'> => {
      if (!supabase) return 'needs_confirmation';
      setAuthError(null);
      const cleanEmail = email.trim();
      const cleanName = name.trim();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { name: cleanName },
        },
      });
      if (error) {
        setAuthError(translateAuthError(error.message));
        throw error;
      }
      if (data.session && data.user) {
        await supabase.from('profiles').upsert({
          id: data.user.id,
          name: cleanName || cleanEmail.split('@')[0],
          email: cleanEmail,
          daily_goal: 15,
        });
        return 'signed_in';
      }
      return 'needs_confirmation';
    },
    []
  );

  const signOutSupabase = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<VocabContextValue>(
    () => ({
      storageMode,
      isSupabaseReady: isSupabaseConfigured,
      isSupabaseAuthenticated,
      isLoading,
      authError,
      clearAuthError,
      operationError,
      clearOperationError,
      activeView,
      setActiveView,
      notebookFilterCategoryId,
      setNotebookFilterCategoryId,
      flashcardLaunch,
      launchFlashcards,
      clearFlashcardLaunch,
      isWordModalOpen,
      editingWord,
      openAddWordModal,
      openEditWordModal,
      closeWordModal,
      wordModalPrefill,
      profile: snapshot.profile,
      localProfiles,
      categories: snapshot.categories,
      words: snapshot.words,
      studyLogs: snapshot.studyLogs,
      addWord,
      addWordsBulk,
      updateWord,
      deleteWord,
      deleteWordsBulk,
      addCategory,
      updateCategory,
      deleteCategory,
      recordStudyRating,
      updateProfile,
      switchLocalProfile,
      createAndSwitchLocalProfile,
      exportWorkspaceJson,
      importWorkspaceJson,
      resetDemoData,
      signInSupabase,
      signUpSupabase,
      signOutSupabase,
    }),
    [
      storageMode,
      isSupabaseAuthenticated,
      isLoading,
      authError,
      clearAuthError,
      operationError,
      clearOperationError,
      activeView,
      notebookFilterCategoryId,
      flashcardLaunch,
      launchFlashcards,
      clearFlashcardLaunch,
      isWordModalOpen,
      editingWord,
      openAddWordModal,
      openEditWordModal,
      closeWordModal,
      wordModalPrefill,
      snapshot,
      localProfiles,
      addWord,
      addWordsBulk,
      updateWord,
      deleteWord,
      deleteWordsBulk,
      addCategory,
      updateCategory,
      deleteCategory,
      recordStudyRating,
      updateProfile,
      switchLocalProfile,
      createAndSwitchLocalProfile,
      exportWorkspaceJson,
      importWorkspaceJson,
      resetDemoData,
      signInSupabase,
      signUpSupabase,
      signOutSupabase,
    ]
  );

  return <VocabContext.Provider value={value}>{children}</VocabContext.Provider>;
};

export function useVocab(): VocabContextValue {
  const ctx = useContext(VocabContext);
  if (!ctx) {
    throw new Error('useVocab must be used within VocabProvider');
  }
  return ctx;
}

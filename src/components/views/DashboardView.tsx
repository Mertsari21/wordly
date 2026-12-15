import React, { useMemo } from 'react';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  ChevronRight,
  Clock,
  Compass,
  FolderOpen,
  GraduationCap,
  Laptop,
  LayoutGrid,
  Plane,
  Play,
  Plus,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { TOP_1000_WORDS } from '../../data/top1000Words';
import { isPackCategory } from '../../data/wordPacks';
import { formatShortTurkishDate, getLocalDateKey, isWordDueToday } from '../../utils/srs';
import { speakEnglish } from '../../utils/speech';
import { useActiveSpeech } from '../../hooks/useActiveSpeech';

function getTurkishGreeting(name: string): string {
  const hour = new Date().getHours();
  let base = 'İyi günler';
  if (hour >= 5 && hour < 12) base = 'Günaydın';
  else if (hour >= 18 || hour < 5) base = 'İyi akşamlar';

  const trimmedName = name.trim();
  if (trimmedName && trimmedName !== 'Öğrenci') {
    return `${base}, ${trimmedName}!`;
  }
  return `${base}!`;
}

function getCategoryIcon(categoryName: string): React.ComponentType<{ className?: string }> {
  const lower = categoryName.toLowerCase();
  if (lower.includes('daily') || lower.includes('günlük') || lower.includes('travel') || lower.includes('seyahat')) {
    return Plane;
  }
  if (lower.includes('tech') || lower.includes('teknoloji') || lower.includes('yazılım') || lower.includes('software')) {
    return Laptop;
  }
  if (lower.includes('business') || lower.includes('iş') || lower.includes('work')) {
    return Briefcase;
  }
  if (lower.includes('akademik') || lower.includes('academic') || lower.includes('okul') || lower.includes('sınav')) {
    return GraduationCap;
  }
  if (lower.includes('genel') || lower.includes('keşif')) {
    return Compass;
  }
  return FolderOpen;
}

export const DashboardView: React.FC = () => {
  const {
    profile,
    words,
    categories,
    studyLogs,
    setActiveView,
    setNotebookFilterCategoryId,
    openAddWordModal,
    openEditWordModal,
    launchFlashcards,
  } = useVocab();
  const activeSpeechText = useActiveSpeech();

  const packCategoryIds = useMemo(
    () => new Set(categories.filter(isPackCategory).map((c) => c.id)),
    [categories]
  );

  const personalWords = useMemo(
    () => words.filter((w) => !w.categoryId || !packCategoryIds.has(w.categoryId)),
    [words, packCategoryIds]
  );

  const stats = useMemo(() => {
    const totalWords = personalWords.length;
    const learnedWords = personalWords.filter((w) => w.status === 'learned').length;
    const unlearnedWords = totalWords - learnedWords;

    const todayKey = getLocalDateKey(new Date());
    const studiedTodayCount = studyLogs.filter(
      (log) => getLocalDateKey(log.studiedAt) === todayKey
    ).length;

    const dueWords = personalWords.filter((w) => isWordDueToday(w));
    const recentWords = [...personalWords]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);

    const goalPct =
      profile.dailyGoal > 0
        ? Math.min(100, Math.round((studiedTodayCount / profile.dailyGoal) * 100))
        : 0;

    const pack1000Category = categories.find((c) => c.name === '📦 1000 Kelime');
    const pack1000WordKeys = new Set(
      pack1000Category
        ? words
            .filter((w) => w.categoryId === pack1000Category.id)
            .map((w) => w.english.trim().toLowerCase())
        : []
    );
    let bankAddedCount = 0;
    for (const item of TOP_1000_WORDS) {
      if (pack1000WordKeys.has(item.english.toLowerCase())) bankAddedCount += 1;
    }

    return {
      totalWords,
      learnedWords,
      unlearnedWords,
      studiedTodayCount,
      dueWords,
      recentWords,
      goalPct,
      bankAddedCount,
    };
  }, [personalWords, words, categories, studyLogs, profile.dailyGoal]);

  const categoryCards = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const word of personalWords) {
      if (word.categoryId) {
        countMap.set(word.categoryId, (countMap.get(word.categoryId) || 0) + 1);
      }
    }
    return categories
      .filter((category) => !isPackCategory(category))
      .map((category) => ({
        ...category,
        count: countMap.get(category.id) || 0,
      }))
      .slice(0, 4);
  }, [categories, personalWords]);

  const greetingText = getTurkishGreeting(profile.name);
  const subtitleText =
    stats.studiedTodayCount >= profile.dailyGoal
      ? 'Bugünkü hedefini tamamladın, harikasın!'
      : 'Harika gidiyorsun, çalışmaya devam et!';

  return (
    <div className="space-y-6">
      {/* Greeting Hero */}
      <div className="flex items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
            {greetingText}
          </h1>
          <p className="text-sm sm:text-base text-[#475569] mt-1">
            {subtitleText}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddWordModal()}
          className="hidden sm:inline-flex items-center justify-center gap-2 rounded-2xl bg-white border border-[#E3ECF8] px-4 py-2.5 text-sm font-semibold text-[#0F172A] shadow-[0_4px_14px_-4px_rgba(23,67,165,0.08)] hover:border-[#BFD4FA] hover:text-[#1D5CE5] active:scale-[0.98] transition-all min-h-[44px] whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-[#1D5CE5] shrink-0" />
          <span>Kelime Ekle</span>
        </button>
      </div>

      {/* Primary Hero Summary Card (Total Words + Daily Goal Split + Gradient Progress) */}
      <section className="rounded-3xl bg-white border border-[#E3ECF8] p-5 sm:p-6 shadow-[0_10px_30px_-8px_rgba(23,67,165,0.08)]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
          {/* Left: Total Words */}
          <button
            type="button"
            onClick={() => setActiveView('words')}
            className="flex items-center gap-3 sm:gap-4 text-left group min-w-0"
          >
            <div className="w-13 h-13 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#EAF1FF] to-[#DCE8FC] text-[#1D5CE5] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <BookOpen className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-2xl sm:text-4xl font-bold text-[#0F172A] tabular-nums leading-none">
                {stats.totalWords}
              </p>
              <p className="text-xs sm:text-sm font-medium text-[#64748B] mt-1.5 truncate">
                Toplam Kelime
              </p>
            </div>
          </button>

          {/* Hairline Vertical Divider */}
          <div className="w-px h-14 bg-[#E6EEF9]" aria-hidden="true" />

          {/* Right: Daily Goal % */}
          <div className="text-center px-1">
            <p className="font-display text-2xl sm:text-4xl font-bold text-[#1D5CE5] tabular-nums leading-none">
              %{stats.goalPct}
            </p>
            <p className="text-xs sm:text-sm font-medium text-[#64748B] mt-1.5">
              Günlük Hedef
            </p>
            <p className="text-[11px] font-mono text-[#64748B] mt-0.5 tabular-nums">
              {stats.studiedTodayCount} / {profile.dailyGoal}
            </p>
          </div>
        </div>

        {/* Sleek Gradient Progress Track */}
        <div className="mt-5 w-full h-3 rounded-full bg-[#EAF1FF] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#1D5CE5] via-[#2563EB] to-[#60A5FA] transition-all duration-500"
            style={{ width: `${stats.goalPct}%` }}
          />
        </div>
      </section>

      {/* Due for Review Card */}
      <section className="rounded-3xl bg-white border border-[#E3ECF8] p-4 sm:p-5 shadow-[0_8px_24px_-8px_rgba(23,67,165,0.07)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap className="w-[18px] h-[18px] text-[#1D5CE5] fill-[#1D5CE5] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
              Bugün Tekrar
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('words')}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#1D5CE5] hover:text-[#1446B8] py-1 px-1.5 rounded-lg hover:bg-[#EAF1FF]/60 transition-colors"
          >
            <span>Tümünü Gör</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3.5 rounded-2xl bg-[#F6F9FF] border border-[#E7EFFC] p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#EAF1FF] text-[#1D5CE5] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] tabular-nums leading-none">
                {stats.dueWords.length}
              </p>
              <p className="text-xs font-medium text-[#64748B] mt-1">
                kelime bugün
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              launchFlashcards({
                mode: stats.dueWords.length > 0 ? 'due' : 'random',
                autoStart: true,
              })
            }
            className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#1D5CE5] to-[#2B6EF2] px-4 sm:px-6 py-3 text-xs sm:text-sm font-semibold text-white shadow-[0_8px_20px_-4px_rgba(29,92,229,0.45)] hover:from-[#164BC4] hover:to-[#1D5CE5] active:scale-[0.98] transition-all min-h-[44px] whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-white shrink-0" />
            <span>{stats.dueWords.length > 0 ? 'Çalışmaya Başla' : 'Rastgele Çalış'}</span>
          </button>
        </div>
      </section>

      {/* Categories Grid Section */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-3 px-0.5">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-[18px] h-[18px] text-[#1D5CE5] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
              Kategorilerin
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('categories')}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#1D5CE5] hover:text-[#1446B8] py-1 px-1.5 rounded-lg hover:bg-[#EAF1FF]/60 transition-colors"
          >
            <span>Tümü</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {categoryCards.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {categoryCards.map((category) => {
              const Icon = getCategoryIcon(category.name);
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => {
                    setNotebookFilterCategoryId(category.id);
                    setActiveView('words');
                  }}
                  className="group rounded-3xl bg-white border border-[#E3ECF8] p-4 shadow-[0_6px_20px_-6px_rgba(23,67,165,0.06)] hover:border-[#BFD4FA] hover:shadow-[0_10px_24px_-6px_rgba(23,67,165,0.12)] active:scale-[0.99] transition-all text-left flex flex-col justify-between min-h-[126px]"
                >
                  <div className="w-11 h-11 rounded-full bg-[#EAF1FF] text-[#1D5CE5] flex items-center justify-center group-hover:bg-[#DCE8FC] transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="font-display text-sm sm:text-base font-bold text-[#0F172A] truncate">
                        {category.name}
                      </p>
                      <ChevronRight className="w-4 h-4 text-[#1D5CE5] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <p className="text-xs font-medium text-[#64748B] mt-0.5 tabular-nums">
                      {category.count} kelime
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl bg-white border border-[#E3ECF8] p-6 text-center shadow-[0_6px_20px_-6px_rgba(23,67,165,0.06)]">
            <p className="text-sm font-medium text-[#475569]">Henüz kategori oluşturulmadı.</p>
            <button
              type="button"
              onClick={() => setActiveView('categories')}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#EAF1FF] px-4 py-2 text-xs font-semibold text-[#1D5CE5] hover:bg-[#DCE8FC] min-h-[40px]"
            >
              <span>Kategori Ekle</span>
            </button>
          </div>
        )}
      </section>

      {/* 1000 Common Words Quick Entry Banner */}
      <button
        type="button"
        onClick={() => setActiveView('bank')}
        className="w-full group rounded-3xl bg-white border border-[#E3ECF8] p-4 sm:p-5 shadow-[0_6px_20px_-6px_rgba(23,67,165,0.06)] hover:border-[#BFD4FA] hover:shadow-[0_10px_24px_-6px_rgba(23,67,165,0.12)] transition-all flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full bg-[#EAF1FF] text-[#1D5CE5] flex items-center justify-center shrink-0 group-hover:bg-[#DCE8FC] transition-colors">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm sm:text-base font-bold text-[#0F172A] truncate">
              Kelime Paketleri · 1000 Kelime
            </p>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {stats.bankAddedCount} / 1000 indirildi · Paketlerden kelimeleri seçip indir
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF1FF] px-3.5 py-2 text-xs font-semibold text-[#1446B8] shrink-0 group-hover:bg-[#1D5CE5] group-hover:text-white transition-colors">
          <span>Aç</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </button>

      {/* Compact Learning Breakdown & Quick Links */}
      <section className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white border border-[#E3ECF8] px-3.5 py-3 shadow-[0_4px_14px_-6px_rgba(23,67,165,0.05)]">
          <p className="text-[11px] font-medium text-[#64748B]">Öğrenilen</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#059669] tabular-nums">
            {stats.learnedWords}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3ECF8] px-3.5 py-3 shadow-[0_4px_14px_-6px_rgba(23,67,165,0.05)]">
          <p className="text-[11px] font-medium text-[#64748B]">Devam Eden</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#D97706] tabular-nums">
            {stats.unlearnedWords}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveView('stats')}
          className="col-span-2 sm:col-span-1 rounded-2xl bg-white border border-[#E3ECF8] px-3.5 py-3 shadow-[0_4px_14px_-6px_rgba(23,67,165,0.05)] hover:border-[#BFD4FA] text-left transition-colors"
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-medium text-[#64748B]">İstatistikler</p>
            <BarChart3 className="w-3.5 h-3.5 text-[#1D5CE5]" />
          </div>
          <p className="mt-1 text-xs font-semibold text-[#1D5CE5] flex items-center gap-0.5">
            <span>Raporu Gör</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </p>
        </button>
      </section>

      {/* Recent Words List */}
      <section className="rounded-3xl bg-white border border-[#E3ECF8] shadow-[0_8px_24px_-8px_rgba(23,67,165,0.06)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEF3FB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#1D5CE5]" />
            <h2 className="font-display text-base font-bold text-[#0F172A]">
              Son Eklenen Kelimeler
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('words')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D5CE5] hover:text-[#1446B8] py-1.5 px-2 rounded-lg hover:bg-[#EAF1FF]/60 whitespace-nowrap"
          >
            <span>Deftere Git</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[#F1F5FB]">
          {stats.recentWords.map((word) => (
            <div
              key={word.id}
              className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8FAFF] transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditWordModal(word)}
                    className="text-sm font-semibold text-[#0F172A] hover:text-[#1D5CE5] truncate text-left"
                  >
                    {word.english}
                  </button>
                  <button
                    type="button"
                    onClick={() => void speakEnglish(word.english, { mode: 'word' })}
                    aria-label={`${word.english} telaffuzunu dinle`}
                    className={`p-1.5 rounded-lg transition-colors ${
                      activeSpeechText === word.english.replace(/\s+/g, ' ').trim()
                        ? 'bg-[#1D5CE5] text-white'
                        : 'text-[#64748B] hover:text-[#1D5CE5] hover:bg-[#EAF1FF]'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-[#64748B] truncate mt-0.5">{word.turkish}</p>
              </div>

              <span className="text-xs font-mono text-[#64748B] tabular-nums shrink-0">
                {formatShortTurkishDate(word.createdAt)}
              </span>
            </div>
          ))}

          {stats.recentWords.length === 0 && (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-[#0F172A]">Henüz kelime eklenmedi.</p>
              <button
                type="button"
                onClick={() => openAddWordModal()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#1D5CE5] to-[#2B6EF2] px-4 py-2 text-xs font-semibold text-white hover:from-[#164BC4] hover:to-[#1D5CE5] min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>İlk Kelimeni Ekle</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

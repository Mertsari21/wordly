import React, { useMemo } from 'react';
import { Layers } from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { isPackCategory } from '../../data/wordPacks';
import { getEndOfLocalDayMs, getLastNDaysKeys, getLocalDateKey } from '../../utils/srs';

export const StatsView: React.FC = () => {
  const { words, categories, studyLogs, profile, setActiveView, launchFlashcards } =
    useVocab();

  const packCategoryIds = useMemo(
    () => new Set(categories.filter(isPackCategory).map((c) => c.id)),
    [categories]
  );

  const personalWords = useMemo(
    () => words.filter((w) => !w.categoryId || !packCategoryIds.has(w.categoryId)),
    [words, packCategoryIds]
  );

  const overview = useMemo(() => {
    const total = personalWords.length;
    const learned = personalWords.filter((w) => w.status === 'learned').length;
    const learning = personalWords.filter((w) => w.status === 'learning').length;
    const newCount = personalWords.filter((w) => w.status === 'new').length;
    const learnedPct = total > 0 ? Math.round((learned / total) * 100) : 0;
    return { total, learned, learning, newCount, learnedPct };
  }, [personalWords]);

  // Last 7 days study breakdown
  const weeklyData = useMemo(() => {
    const dayKeys = getLastNDaysKeys(7);
    const formatter = new Intl.DateTimeFormat('tr-TR', { weekday: 'short' });

    return dayKeys.map((key) => {
      const logsForDay = studyLogs.filter((l) => getLocalDateKey(l.studiedAt) === key);
      const known = logsForDay.filter((l) => l.rating === 'known').length;
      const hard = logsForDay.filter((l) => l.rating === 'hard').length;
      const unknown = logsForDay.filter((l) => l.rating === 'unknown').length;
      const [y, m, d] = key.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d, 12, 0, 0);
      return {
        key,
        dayLabel: formatter.format(dateObj),
        dateShort: `${dateObj.getDate()}/${dateObj.getMonth() + 1}`,
        total: logsForDay.length,
        known,
        hard,
        unknown,
      };
    });
  }, [studyLogs]);

  const maxWeeklyCount = useMemo(
    () => Math.max(profile.dailyGoal, ...weeklyData.map((d) => d.total), 5),
    [weeklyData, profile.dailyGoal]
  );

  // Cumulative words & learned growth over last 7 days
  const growthSeries = useMemo(() => {
    const dayKeys = getLastNDaysKeys(7);
    return dayKeys.map((key) => {
      const endOfDayMs = getEndOfLocalDayMs(key);
      const addedByDay = personalWords.filter(
        (w) => new Date(w.createdAt).getTime() <= endOfDayMs
      ).length;
      const learnedByDay = personalWords.filter(
        (w) =>
          w.status === 'learned' &&
          new Date(w.lastReviewedAt || w.updatedAt).getTime() <= endOfDayMs
      ).length;
      return {
        key,
        label: key.slice(5).replace('-', '/'),
        added: addedByDay,
        learned: learnedByDay,
      };
    });
  }, [personalWords]);

  // Top difficult words
  const difficultWords = useMemo(() => {
    return [...personalWords]
      .filter((w) => w.hardCount + w.unknownCount > 0)
      .sort(
        (a, b) =>
          b.hardCount + b.unknownCount - (a.hardCount + a.unknownCount)
      )
      .slice(0, 5);
  }, [personalWords]);

  // Best categories by mastery %
  const categoryStats = useMemo(() => {
    return categories
      .filter((cat) => !isPackCategory(cat))
      .map((cat) => {
        const catWords = personalWords.filter((w) => w.categoryId === cat.id);
        const learned = catWords.filter((w) => w.status === 'learned').length;
        const pct = catWords.length > 0 ? Math.round((learned / catWords.length) * 100) : 0;
        return {
          category: cat,
          total: catWords.length,
          learned,
          pct,
        };
      })
      .filter((item) => item.total > 0)
      .sort((a, b) => b.pct - a.pct || b.learned - a.learned);
  }, [categories, personalWords]);

  // SVG path helper for cumulative growth chart
  const growthChartPoints = useMemo(() => {
    const width = 420;
    const height = 140;
    const padX = 16;
    const padY = 16;
    const maxVal = Math.max(1, ...growthSeries.map((g) => g.added));

    const mapPoint = (idx: number, val: number) => {
      const x =
        padX + (idx / Math.max(1, growthSeries.length - 1)) * (width - padX * 2);
      const y = height - padY - (val / maxVal) * (height - padY * 2);
      return { x, y };
    };

    const addedPoints = growthSeries.map((g, idx) => mapPoint(idx, g.added));
    const learnedPoints = growthSeries.map((g, idx) => mapPoint(idx, g.learned));

    const toPolyline = (pts: { x: number; y: number }[]) =>
      pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return { width, height, addedPoints, learnedPoints, toPolyline };
  }, [growthSeries]);

  return (
    <div className="space-y-6">
      {/* Mobile Sub-nav between Profile & Stats */}
      <div className="md:hidden flex items-center gap-1 p-1 bg-white border border-[#E3ECF8] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveView('settings')}
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg text-[#475569] hover:text-[#0F172A] min-h-[36px]"
        >
          Profil ve Ayarlar
        </button>
        <button
          type="button"
          onClick={() => setActiveView('stats')}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1D5CE5] text-white min-h-[36px]"
        >
          İstatistikler
        </button>
      </div>

      {/* Header */}
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Öğrenme İstatistikleri
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Kelime birikimini, haftalık çalışma düzenini ve zorlandığın kelimeleri takip et.
        </p>
      </div>

      {/* Top KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#475569]">Toplam Kelime</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-[#0F172A] tabular-nums">
            {overview.total}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {overview.newCount} yeni · {overview.learning} öğreniliyor
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#475569]">Öğrenilen Kelime</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-[#16A34A] tabular-nums">
            {overview.learned}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">Aralıklı tekrarda kalıcı</p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#475569]">Öğrenme Yüzdesi</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-[#1D5CE5] tabular-nums">
            %{overview.learnedPct}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#E6EEF9] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1D5CE5]"
              style={{ width: `${overview.learnedPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E3ECF8] p-4 sm:p-5">
          <p className="text-xs font-medium text-[#475569]">Toplam Tekrar</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-bold text-[#0F172A] tabular-nums">
            {studyLogs.length}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">Tüm flashcard oturumları</p>
        </div>
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weekly Study Bar Chart */}
        <section className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Haftalık Çalışma Grafiği</h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Son 7 günde çalışılan kelime sayısı (Hedef: {profile.dailyGoal})
              </p>
            </div>
          </div>

          <div className="h-44 flex items-end justify-between gap-2 sm:gap-3 pt-4 border-b border-[#E3ECF8] pb-2">
            {weeklyData.map((day) => {
              const heightPct = Math.round((day.total / maxWeeklyCount) * 100);
              const metGoal = day.total >= profile.dailyGoal;
              return (
                <div key={day.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-[11px] font-medium text-[#475569] tabular-nums">
                    {day.total}
                  </span>
                  <div className="w-full max-w-[36px] flex-1 flex items-end justify-center">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        metGoal ? 'bg-[#1D5CE5]' : day.total > 0 ? 'bg-[#93C5FD]' : 'bg-[#E6EEF9]'
                      }`}
                      style={{ height: `${Math.max(6, heightPct)}%` }}
                      title={`${day.dateShort}: ${day.total} kelime`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 sm:gap-3 pt-2">
            {weeklyData.map((day) => (
              <div key={day.key} className="flex-1 text-center">
                <p className="text-xs font-medium text-[#0F172A]">{day.dayLabel}</p>
                <p className="text-[10px] font-mono text-[#64748B] tabular-nums">
                  {day.dateShort}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Vocabulary Growth Over Time Line Chart */}
        <section className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Zaman İçindeki Gelişim
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Son 7 günde toplam kelime ve öğrenilen kelime eğilimi
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#475569]">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F172A]" />
                Toplam
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#1446B8]">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#1D5CE5]" />
                Öğrenilen
              </span>
            </div>
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${growthChartPoints.width} ${growthChartPoints.height}`}
              className="w-full h-44"
              role="img"
              aria-label="Öğrenilen kelimelerin zaman içindeki gelişim grafiği"
            >
              {/* Subtle horizontal gridlines */}
              {[0.25, 0.5, 0.75].map((ratio) => (
                <line
                  key={ratio}
                  x1={16}
                  x2={growthChartPoints.width - 16}
                  y1={growthChartPoints.height * ratio}
                  y2={growthChartPoints.height * ratio}
                  stroke="#E6EEF9"
                  strokeWidth="1"
                />
              ))}

              <polyline
                fill="none"
                stroke="#0F172A"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={growthChartPoints.toPolyline(growthChartPoints.addedPoints)}
              />

              <polyline
                fill="none"
                stroke="#1D5CE5"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={growthChartPoints.toPolyline(growthChartPoints.learnedPoints)}
              />

              {growthChartPoints.addedPoints.map((pt, idx) => (
                <circle
                  key={`added-${idx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.5"
                  fill="#0F172A"
                />
              ))}

              {growthChartPoints.learnedPoints.map((pt, idx) => (
                <circle
                  key={`learned-${idx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.5"
                  fill="#1D5CE5"
                />
              ))}
            </svg>
          </div>

          <div className="flex items-center justify-between px-2 text-[11px] font-mono text-[#64748B] tabular-nums">
            {growthSeries.map((g) => (
              <span key={g.key}>{g.label}</span>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom 3 Panels: Difficult Words, Category Mastery, Daily History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Most Difficult Words */}
        <section className="rounded-2xl bg-white border border-[#E3ECF8] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3ECF8] flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">En Çok Zorlanılanlar</h2>
            {difficultWords.length > 0 && (
              <button
                type="button"
                onClick={() => launchFlashcards({ mode: 'hard', autoStart: true })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D5CE5] hover:text-[#1446B8]"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Çalış</span>
              </button>
            )}
          </div>
          <div className="divide-y divide-[#E6EEF9]">
            {difficultWords.map((word) => (
              <div key={word.id} className="px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0F172A] truncate">{word.english}</p>
                  <p className="text-xs text-[#475569] truncate">{word.turkish}</p>
                </div>
                <span className="font-mono text-xs font-medium text-[#D97706] tabular-nums shrink-0">
                  {word.hardCount + word.unknownCount} hata
                </span>
              </div>
            ))}
            {difficultWords.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-[#475569]">
                Henüz zorlanılan kelime kaydı yok.
              </p>
            )}
          </div>
        </section>

        {/* Top Categories */}
        <section className="rounded-2xl bg-white border border-[#E3ECF8] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3ECF8]">
            <h2 className="text-base font-semibold text-[#0F172A]">En Başarılı Kategoriler</h2>
          </div>
          <div className="p-5 space-y-4">
            {categoryStats.slice(0, 5).map(({ category, total, learned, pct }) => (
              <div key={category.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F172A] flex items-center gap-2 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: category.color }}
                    />
                    <span className="truncate">{category.name}</span>
                  </span>
                  <span className="font-mono text-[#475569] tabular-nums shrink-0">
                    {learned}/{total} (%{pct})
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#E6EEF9] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: category.color }}
                  />
                </div>
              </div>
            ))}
            {categoryStats.length === 0 && (
              <p className="py-4 text-center text-xs text-[#475569]">
                Kategorilere kelime eklendikçe başarı oranları burada görünür.
              </p>
            )}
          </div>
        </section>

        {/* Daily Study History */}
        <section className="rounded-2xl bg-white border border-[#E3ECF8] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E3ECF8]">
            <h2 className="text-base font-semibold text-[#0F172A]">Günlük Çalışma Geçmişi</h2>
          </div>
          <div className="divide-y divide-[#E6EEF9]">
            {[...weeklyData].reverse().map((day) => (
              <div key={day.key} className="px-5 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-[#0F172A]">{day.dayLabel}</span>
                  <span className="mx-1.5 text-[#CBD2D9]">·</span>
                  <span className="font-mono text-[#64748B] tabular-nums">{day.dateShort}</span>
                </div>
                <div className="font-mono tabular-nums text-[#475569]">
                  {day.total > 0 ? (
                    <span>
                      <span className="text-[#16A34A]">{day.known}</span>
                      {' / '}
                      <span className="text-[#D97706]">{day.hard}</span>
                      {' / '}
                      <span className="text-[#E11D48]">{day.unknown}</span>
                    </span>
                  ) : (
                    <span>Çalışma yok</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Annoyed, BookHeart, CalendarDays, ChevronLeft, ChevronRight, Frown, Laugh, LayoutList, Meh, Smile } from 'lucide-react';
import { Card, DatePickButton, PageHead, PrevNext } from '../components/ui';
import { useStore } from '../store/store';
import { addDays, addMonths, dowLong, mdDow, mdKorean, monthLabel } from '../lib/date';
import { useDraft, useToday } from '../lib/hooks';
import { go } from '../lib/router';
import type { DiaryMood } from '../store/types';

export const MOODS: { value: DiaryMood; label: string; icon: ReactNode }[] = [
  { value: 'great', label: '아주 좋음', icon: <Laugh /> },
  { value: 'good', label: '좋음', icon: <Smile /> },
  { value: 'okay', label: '보통', icon: <Meh /> },
  { value: 'low', label: '별로', icon: <Annoyed /> },
  { value: 'bad', label: '힘듦', icon: <Frown /> },
];

export function DiaryPage({ date }: { date: string }) {
  const today = useToday();
  const isToday = date === today;
  return (
    <div className="page">
      <PageHead
        eyebrow={isToday ? 'Diary / Today' : 'Diary'}
        title={mdKorean(date)}
        sub={dowLong(date)}
        desc="하루를 짧게 돌아보고, 그날의 기분과 생각을 남기세요."
        side={
          <PrevNext onPrev={() => go(`diary/${addDays(date, -1)}`)} onNext={() => go(`diary/${addDays(date, 1)}`)}>
            <DatePickButton value={date} onChange={(v) => go(`diary/${v}`)} />
          </PrevNext>
        }
      />
      <div className="grid-2">
        {/* key: a pending draft must save to its own day before the editor shows another day */}
        <DiaryEditor key={date} date={date} isToday={isToday} />
        <MonthEntries date={date} />
      </div>
    </div>
  );
}

function DiaryEditor({ date, isToday }: { date: string; isToday: boolean }) {
  const entry = useStore((s) => s.diary[date]);
  const setDiary = useStore((s) => s.setDiary);
  const [draft, update, flush] = useDraft(entry?.text ?? '', (v) => setDiary(date, { text: v }));
  const mood = entry?.mood ?? null;
  return (
    <Card
      icon={<BookHeart />}
      kicker="Diary"
      title={isToday ? '오늘의 일기' : '이날의 일기'}
      actions={
        <button className="btn btn-ghost btn-sm" onClick={() => go(`daily/${date}`)}>
          <LayoutList /> Daily
        </button>
      }
    >
      <div className="diary-moods" role="radiogroup" aria-label="그날의 기분">
        {MOODS.map((m) => (
          <button
            key={m.value}
            className={`diary-mood ${mood === m.value ? 'on' : ''}`}
            role="radio"
            aria-checked={mood === m.value}
            onClick={() => {
              flush();
              setDiary(date, { mood: mood === m.value ? null : m.value });
            }}
          >
            {m.icon}
            <span>{m.label}</span>
          </button>
        ))}
      </div>
      <textarea
        className="lined diary-text"
        rows={Math.max(8, draft.split('\n').length + 1)}
        placeholder="오늘 있었던 일, 느낀 점, 고마웠던 것..."
        value={draft}
        onChange={(e) => update(e.target.value)}
        onBlur={flush}
        aria-label="일기"
      />
      <div className="tiny muted diary-foot">자동 저장 · {draft.trim().length}자</div>
    </Card>
  );
}

function MonthEntries({ date }: { date: string }) {
  const [month, setMonth] = useState(date.slice(0, 7));
  useEffect(() => setMonth(date.slice(0, 7)), [date]);
  const diary = useStore((s) => s.diary);
  const entries = useMemo(
    () =>
      Object.entries(diary)
        .filter(([d]) => d.startsWith(`${month}-`))
        .sort((a, b) => (a[0] < b[0] ? 1 : -1)),
    [diary, month],
  );
  const moodCounts = MOODS.map((m) => ({ ...m, n: entries.filter(([, e]) => e.mood === m.value).length })).filter((m) => m.n > 0);
  return (
    <Card
      icon={<CalendarDays />}
      kicker={`${entries.length}편`}
      title={monthLabel(month)}
      actions={
        <div className="navgroup">
          <button className="icon-btn plain sm" aria-label="이전 달" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft />
          </button>
          <button className="icon-btn plain sm" aria-label="다음 달" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight />
          </button>
        </div>
      }
    >
      {moodCounts.length > 0 && (
        <div className="diary-summary" aria-label="이달의 기분">
          {moodCounts.map((m) => (
            <span key={m.value} title={m.label}>
              {m.icon}
              {m.label} {m.n}
            </span>
          ))}
        </div>
      )}
      {entries.length === 0 && <div className="empty">이달에 쓴 일기가 없습니다.</div>}
      <div className="diary-list">
        {entries.map(([d, e]) => {
          const m = MOODS.find((x) => x.value === e.mood);
          return (
            <button
              key={d}
              className={`diary-item ${d === date ? 'on' : ''}`}
              aria-current={d === date ? 'date' : undefined}
              onClick={() => go(`diary/${d}`)}
            >
              <span className="diary-item-mood" title={m?.label ?? '기분 없음'}>
                {m ? m.icon : <BookHeart />}
              </span>
              <span className="diary-item-body">
                <span className="diary-item-date">{mdDow(d)}</span>
                {e.text.trim() && <span className="diary-item-text">{e.text.trim()}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

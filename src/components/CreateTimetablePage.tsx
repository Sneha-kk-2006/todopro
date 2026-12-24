import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { StudyDifficulty } from '../types';
import {
  addDaysToDateInput,
  formatDateKeyFull,
  isValidDateInput,
  toDateInputValue,
} from '../lib/date';
import {
  EXAMPLE_TOPICS,
  STUDY_DEFAULT_TIME,
  STUDY_DIFFICULTIES,
  STUDY_DIFFICULTY_META,
  STUDY_MAX_DAYS,
  STUDY_MAX_TOPICS,
  generateTimetable,
  parseTopics,
  predictTimetable,
  type CreateTimetableInput,
  type TimetablePrediction,
} from '../lib/study';
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CheckIcon,
  ClockIcon,
  InfoIcon,
  MinusIcon,
  PlusIcon,
  SparklesIcon,
} from './Icons';
import { PageHeader } from './PageHeader';

interface CreateTimetablePageProps {
  now: number;
  onGenerate: (input: CreateTimetableInput) => void;
}

const DAY_CHIPS = [3, 5, 7, 10];

const VERDICT_LABEL: Record<TimetablePrediction['verdict'], string> = {
  empty: 'Waiting for topics',
  extra: 'Extra days needed',
  tight: 'Tight fit',
  comfortable: 'Comfortable fit',
};

export function CreateTimetablePage({ now, onGenerate }: CreateTimetablePageProps) {
  const todayStr = toDateInputValue(now);
  const [title, setTitle] = useState('');
  const [topicsText, setTopicsText] = useState('');
  const [daysText, setDaysText] = useState('5');
  const [difficulty, setDifficulty] = useState<StudyDifficulty>('simple');
  const [startDate, setStartDate] = useState(todayStr);
  const [studyTime, setStudyTime] = useState(STUDY_DEFAULT_TIME);
  const [bufferDay, setBufferDay] = useState(true);
  const [revisionMode, setRevisionMode] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const topics = useMemo(() => parseTopics(topicsText), [topicsText]);
  const parsedDays = (() => {
    const value = Number(daysText);
    if (!Number.isFinite(value)) return 1;
    return Math.min(STUDY_MAX_DAYS, Math.max(1, Math.floor(value)));
  })();

  const prediction = useMemo(
    () => predictTimetable({ topics, days: parsedDays, difficulty, revisionMode }),
    [topics, parsedDays, difficulty, revisionMode],
  );

  const safeStartDate = isValidDateInput(startDate) ? startDate : todayStr;
  const previewPlan = useMemo(() => {
    if (topics.length === 0) return null;
    return generateTimetable(
      {
        title: title || 'Preview',
        topics,
        days: parsedDays,
        difficulty,
        startDate: safeStartDate,
        studyTime: '19:00',
        bufferDay,
        revisionMode,
      },
      now,
      { id: 'preview', createdAt: 0 },
    );
  }, [topics, title, parsedDays, difficulty, safeStartDate, bufferDay, revisionMode, now]);

  const applyExample = () => {
    setTitle('Frontend Interview Sprint');
    setTopicsText(EXAMPLE_TOPICS.join('\n'));
    setDaysText('5');
    setDifficulty('interview');
    setStartDate(todayStr);
    setStudyTime(STUDY_DEFAULT_TIME);
    setBufferDay(true);
    setRevisionMode(true);
    setError(null);
  };

  const stepDays = (delta: number) => {
    const next = Math.min(STUDY_MAX_DAYS, Math.max(1, parsedDays + delta));
    setDaysText(String(next));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (topics.length === 0) {
      setError('Add at least one topic — one per line.');
      return;
    }
    if (topics.length > STUDY_MAX_TOPICS) {
      setError(`Please keep it to ${STUDY_MAX_TOPICS} topics or fewer.`);
      return;
    }
    if (!isValidDateInput(startDate)) {
      setError('Choose a valid starting date.');
      return;
    }
    if (!studyTime) {
      setError('Choose a daily study time.');
      return;
    }
    setError(null);
    onGenerate({
      title,
      topics,
      days: parsedDays,
      difficulty,
      startDate: safeStartDate,
      studyTime,
      bufferDay,
      revisionMode,
    });
  };

  const totalCalendarDays = previewPlan ? previewPlan.days.length : 0;
  const endDate = previewPlan
    ? addDaysToDateInput(safeStartDate, totalCalendarDays - 1)
    : null;

  return (
    <div className="page-body create-page">
      <PageHeader
        eyebrow="AI Study Planner"
        title="Create Timetable"
        subtitle="Tell us what you want to learn. We'll balance the topics across your days, protect you from overload, and plan catch-up time automatically."
        actions={
          <button type="button" className="btn-soft" onClick={applyExample}>
            <SparklesIcon size={15} />
            Try the example
          </button>
        }
      />

      <form className="create-grid" onSubmit={handleSubmit} noValidate>
        <div className="create-form">
          <section className="form-card" aria-labelledby="basics-title">
            <div className="form-card-head">
              <span className="step-pill">1</span>
              <div>
                <h2 id="basics-title">Plan basics</h2>
                <p>Name your plan, when you start and what time you like to study.</p>
              </div>
            </div>

            <div className="field-stack">
              <label className="form-field" htmlFor="plan-title">
                <span className="field-label">Plan name (optional)</span>
                <input
                  id="plan-title"
                  className="text-field"
                  type="text"
                  value={title}
                  maxLength={80}
                  placeholder="e.g. Frontend Interview Sprint"
                  autoComplete="off"
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>

              <div className="form-row-3">
                <label className="form-field" htmlFor="plan-start">
                  <span className="field-label">Starting date</span>
                  <input
                    id="plan-start"
                    className="text-field"
                    type="date"
                    value={startDate}
                    onChange={(event) => {
                      setStartDate(event.target.value);
                      if (error) setError(null);
                    }}
                  />
                </label>
                <label className="form-field" htmlFor="plan-time">
                  <span className="field-label">Daily study time</span>
                  <input
                    id="plan-time"
                    className="text-field"
                    type="time"
                    value={studyTime}
                    onChange={(event) => {
                      setStudyTime(event.target.value);
                      if (error) setError(null);
                    }}
                  />
                </label>
                <div className="form-field">
                  <span className="field-label" id="days-label">
                    Days to complete
                  </span>
                  <div className="days-stepper" role="group" aria-labelledby="days-label">
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="Fewer days"
                      disabled={parsedDays <= 1}
                      onClick={() => stepDays(-1)}
                    >
                      <MinusIcon size={14} />
                    </button>
                    <input
                      className="stepper-input"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={STUDY_MAX_DAYS}
                      value={daysText}
                      aria-labelledby="days-label"
                      onChange={(event) => {
                        const raw = event.target.value.replace(/[^\d]/g, '').slice(0, 2);
                        setDaysText(raw);
                        if (error) setError(null);
                      }}
                      onBlur={() => setDaysText(String(parsedDays))}
                    />
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label="More days"
                      disabled={parsedDays >= STUDY_MAX_DAYS}
                      onClick={() => stepDays(1)}
                    >
                      <PlusIcon size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="day-chips" role="group" aria-label="Quick day presets">
                {DAY_CHIPS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={`chip-btn${parsedDays === count ? ' active' : ''}`}
                    onClick={() => setDaysText(String(count))}
                  >
                    {count} days
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="form-card" aria-labelledby="topics-title">
            <div className="form-card-head">
              <span className="step-pill">2</span>
              <div>
                <h2 id="topics-title">Topics to cover</h2>
                <p>Paste one topic per line. Numbering, bullets and duplicates are cleaned up.</p>
              </div>
            </div>

            <label className="sr-only" htmlFor="plan-topics">
              Topics, one per line
            </label>
            <textarea
              id="plan-topics"
              className={`topics-input${error && topics.length === 0 ? ' invalid' : ''}`}
              value={topicsText}
              rows={7}
              placeholder={'React Basics\nComponents\nHooks\nState Management\n...'}
              spellCheck={false}
              onChange={(event) => {
                setTopicsText(event.target.value);
                if (error) setError(null);
              }}
            />
            <div className="topics-meta">
              <span className="topic-count">
                {topics.length} {topics.length === 1 ? 'topic' : 'topics'} detected
              </span>
              <span className="topics-limit">
                {topics.length}/{STUDY_MAX_TOPICS} max
              </span>
              {topicsText.trim().length > 0 && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setTopicsText('');
                    if (error) setError(null);
                  }}
                >
                  Clear topics
                </button>
              )}
            </div>
            {topics.length > 0 && (
              <ul className="parsed-topics" aria-label="Topics that will be scheduled">
                {topics.slice(0, 12).map((topic, index) => (
                  <li key={`${topic}-${index}`}>{topic}</li>
                ))}
                {topics.length > 12 && <li className="more">+{topics.length - 12} more</li>}
              </ul>
            )}
          </section>

          <section className="form-card" aria-labelledby="difficulty-title">
            <div className="form-card-head">
              <span className="step-pill">3</span>
              <div>
                <h2 id="difficulty-title">Difficulty level</h2>
                <p>Harder levels put fewer topics on each day so you can go deeper.</p>
              </div>
            </div>

            <div className="difficulty-grid" role="radiogroup" aria-labelledby="difficulty-title">
              {STUDY_DIFFICULTIES.map((level) => {
                const meta = STUDY_DIFFICULTY_META[level];
                const selected = difficulty === level;
                return (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`difficulty-card${selected ? ' selected' : ''}`}
                    onClick={() => setDifficulty(level)}
                  >
                    <span className="difficulty-top">
                      <span className="difficulty-name">{meta.label}</span>
                      {selected && (
                        <span className="difficulty-check" aria-hidden="true">
                          <CheckIcon size={12} strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="difficulty-sub">{meta.subtitle}</span>
                    <span className="difficulty-desc">
                      Up to {meta.cap} {meta.cap === 1 ? 'topic' : 'topics'} per day
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="form-card" aria-labelledby="options-title">
            <div className="form-card-head">
              <span className="step-pill">4</span>
              <div>
                <h2 id="options-title">Smart options</h2>
                <p>Recommended extras that keep your plan realistic.</p>
              </div>
            </div>

            <div className="option-list">
              <div className="option-row">
                <div className="option-copy">
                  <span className="option-title">Extra buffer day</span>
                  <span className="option-desc">
                    Adds one catch-up day at the end. If you fall behind, it gets used before any
                    extra day is added.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={bufferDay}
                  aria-label="Extra buffer day"
                  className={`switch${bufferDay ? ' on' : ''}`}
                  onClick={() => setBufferDay((value) => !value)}
                >
                  <span className="switch-thumb" />
                </button>
              </div>
              <div className="option-row">
                <div className="option-copy">
                  <span className="option-title">Revision mode</span>
                  <span className="option-desc">
                    Reserves a revision session on the final study day and turns spare days into
                    practice &amp; revision time.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={revisionMode}
                  aria-label="Revision mode"
                  className={`switch${revisionMode ? ' on' : ''}`}
                  onClick={() => setRevisionMode((value) => !value)}
                >
                  <span className="switch-thumb" />
                </button>
              </div>
            </div>
          </section>

          {error && (
            <p className="form-error" role="alert">
              <AlertTriangleIcon size={15} />
              {error}
            </p>
          )}

          <div className="create-submit-row">
            <button type="submit" className="btn-primary btn-lg">
              <SparklesIcon size={16} />
              Generate timetable
            </button>
            <p>
              You&apos;ll see every day before anything is final. Missed days are recovered
              automatically later.
            </p>
          </div>
        </div>

        <aside className="preview-panel" aria-label="Smart preview">
          <div className="preview-card">
            <div className="preview-head">
              <div>
                <span className="preview-eyebrow">
                  <SparklesIcon size={14} /> Smart preview
                </span>
                <h2>Your plan at a glance</h2>
              </div>
              <span className={`verdict-pill ${prediction.verdict}`}>
                {VERDICT_LABEL[prediction.verdict]}
              </span>
            </div>

            <div className={`prediction-box ${prediction.verdict}`}>
              <h3>{prediction.headline}</h3>
              <p>{prediction.detail}</p>
            </div>

            <div className="prediction-stats">
              <div className="pstat">
                <span className="pstat-value">{prediction.topicCount}</span>
                <span className="pstat-label">Topics</span>
              </div>
              <div className="pstat">
                <span className="pstat-value">{prediction.neededStudyDays}</span>
                <span className="pstat-label">Days needed</span>
              </div>
              <div className="pstat">
                <span className="pstat-value">{prediction.maxPerDay}</span>
                <span className="pstat-label">Busiest day</span>
              </div>
              <div className="pstat">
                <span className="pstat-value">
                  {prediction.capacityPerDay}
                  <small>/day</small>
                </span>
                <span className="pstat-label">Capacity</span>
              </div>
            </div>

            {prediction.extraDays > 0 && (
              <div className="extra-callout" role="status">
                <CalendarClockIcon size={16} />
                <span>
                  Your {prediction.requestedDays}{' '}
                  {prediction.requestedDays === 1 ? 'day is' : 'days are'} not enough —{' '}
                  <strong>
                    {prediction.extraDays} extra{' '}
                    {prediction.extraDays === 1 ? 'day' : 'days'} will be added
                  </strong>{' '}
                  automatically so no day is overloaded.
                </span>
              </div>
            )}

            {previewPlan ? (
              <>
                <div className="preview-summary">
                  <span>
                    <CalendarClockIcon size={14} />
                    {formatDateKeyFull(safeStartDate)}
                    {endDate && endDate !== safeStartDate ? ` → ${formatDateKeyFull(endDate)}` : ''}
                  </span>
                  <span>
                    <ClockIcon size={14} />
                    Daily at {studyTime}
                  </span>
                </div>

                <div className="preview-days" aria-label="Day-by-day preview">
                  {previewPlan.days.map((day) => (
                    <div
                      key={day.dayNumber}
                      className={`preview-day${day.kind === 'buffer' ? ' buffer' : ''}`}
                    >
                      <div className="preview-day-head">
                        <span className="preview-day-num">Day {day.dayNumber}</span>
                        <span className="preview-day-date">{formatDateKeyFull(day.date)}</span>
                      </div>
                      {day.kind === 'buffer' ? (
                        <p className="preview-buffer">Extra buffer day — catch up or rest</p>
                      ) : day.items.length === 0 ? (
                        <p className="preview-flex">{day.note ?? 'Flex day — no new topics'}</p>
                      ) : (
                        <div className="preview-chips">
                          {day.items.map((item, index) => (
                            <span
                              key={`${day.dayNumber}-${item.id}-${index}`}
                              className={`preview-chip${item.kind === 'revision' ? ' revision' : ''}`}
                            >
                              {item.title}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="preview-empty">
                <InfoIcon size={20} />
                <p>
                  Add topics on the left and your day-by-day schedule will appear here
                  instantly, along with a warning if your days are too tight.
                </p>
              </div>
            )}
          </div>
        </aside>
      </form>
    </div>
  );
}

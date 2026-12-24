import type {
  StudyDay,
  StudyDifficulty,
  StudyFollowUpMinutes,
  StudyItem,
  StudyLeadMinutes,
  Timetable,
} from '../types';
import {
  addDaysToDateInput,
  fromDateTimeInputs,
  isValidDateInput,
  isValidTimeInput,
  parseDateInput,
  toDateInputValue,
} from './date';
import { makeId } from './id';

export const STUDY_DIFFICULTIES: StudyDifficulty[] = ['simple', 'advanced', 'interview'];
export const STUDY_LEAD_OPTIONS: StudyLeadMinutes[] = [5, 10, 15, 30];
export const STUDY_FOLLOW_UP_OPTIONS: StudyFollowUpMinutes[] = [15, 30, 45, 60];
export const STUDY_MAX_DAYS = 60;
export const STUDY_MAX_TOPICS = 60;
export const STUDY_DEFAULT_TIME = '19:00';

export const STUDY_DIFFICULTY_META: Record<
  StudyDifficulty,
  { label: string; subtitle: string; description: string; cap: number }
> = {
  simple: {
    label: 'Simple',
    subtitle: 'Basics',
    description: 'Quick concepts — up to 4 topics a day.',
    cap: 4,
  },
  advanced: {
    label: 'Advanced',
    subtitle: 'Deep Dive',
    description: 'More practice — up to 3 topics a day.',
    cap: 3,
  },
  interview: {
    label: 'Interview Level',
    subtitle: 'Interview preparation',
    description: 'Intense prep — up to 2 topics a day.',
    cap: 2,
  },
};

export const EXAMPLE_TOPICS = [
  'React Basics',
  'Components',
  'Hooks',
  'State Management',
  'Routing',
  'API Integration',
  'Performance',
  'System Design',
  'DSA',
];

export interface CreateTimetableInput {
  title?: string;
  topics: string[];
  days: number;
  difficulty: StudyDifficulty;
  startDate: string;
  studyTime: string;
  bufferDay: boolean;
  revisionMode: boolean;
}

export function getDailyCapacity(difficulty: StudyDifficulty): number {
  return STUDY_DIFFICULTY_META[difficulty].cap;
}

export function parseTopics(raw: string): string[] {
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line
      .trim()
      .replace(/^(?:[-*•]+|\d+[.)])\s+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    topics.push(cleaned.slice(0, 120));
  }
  return topics;
}

export function suggestTimetableTitle(topics: string[], explicitTitle?: string): string {
  const explicit = (explicitTitle ?? '').trim().replace(/\s+/g, ' ');
  if (explicit) return explicit.slice(0, 80);
  if (topics.length === 0) return 'Study plan';
  if (topics.length === 1) return topics[0].slice(0, 64);
  return `${topics[0]} + ${topics.length - 1} more`.slice(0, 64);
}

export interface TimetablePrediction {
  topicCount: number;
  revisionUnits: number;
  units: number;
  capacityPerDay: number;
  neededStudyDays: number;
  requestedDays: number;
  plannedStudyDays: number;
  extraDays: number;
  maxPerDay: number;
  verdict: 'empty' | 'extra' | 'tight' | 'comfortable';
  headline: string;
  detail: string;
}

function buildStudyDays(
  params: {
    topics: string[];
    plannedStudyDays: number;
    startDate: string;
    revisionMode: boolean;
  },
): { days: StudyDay[]; maxPerDay: number } {
  const { topics, plannedStudyDays, startDate, revisionMode } = params;
  const total = topics.length;
  const base = Math.floor(total / plannedStudyDays);
  const remainder = total % plannedStudyDays;
  const days: StudyDay[] = [];
  let cursor = 0;
  let maxPerDay = 0;

  for (let index = 0; index < plannedStudyDays; index += 1) {
    const isLast = index === plannedStudyDays - 1;
    const count = base + (index < remainder ? 1 : 0);
    const items: StudyItem[] = [];
    for (let n = 0; n < count; n += 1) {
      const title = topics[cursor];
      cursor += 1;
      items.push({
        id: makeId('item'),
        title,
        kind: 'topic',
        status: 'pending',
        completedAt: null,
        carriedFromDay: null,
        timesMoved: 0,
      });
    }

    let note: string | null = null;
    if (revisionMode) {
      if (isLast) {
        items.push({
          id: makeId('item'),
          title: 'Revision',
          kind: 'revision',
          status: 'pending',
          completedAt: null,
          carriedFromDay: null,
          timesMoved: 0,
        });
      } else if (items.length === 0) {
        items.push({
          id: makeId('item'),
          title: 'Practice & revision',
          kind: 'revision',
          status: 'pending',
          completedAt: null,
          carriedFromDay: null,
          timesMoved: 0,
        });
      }
    } else if (items.length === 0) {
      note = 'Flex day — no new topics. Rest or catch up.';
    }

    maxPerDay = Math.max(maxPerDay, items.length);
    days.push({
      id: makeId('day'),
      dayNumber: index + 1,
      date: addDaysToDateInput(startDate, index),
      kind: 'study',
      wasBuffer: false,
      items,
      movedOut: [],
      note,
      beforeNotifiedAt: null,
      afterNotifiedAt: null,
    });
  }

  return { days, maxPerDay };
}

export function predictTimetable(params: {
  topics: string[];
  days: number;
  difficulty: StudyDifficulty;
  revisionMode: boolean;
}): TimetablePrediction {
  const { topics, difficulty, revisionMode } = params;
  const cap = getDailyCapacity(difficulty);
  const requested = Math.min(
    STUDY_MAX_DAYS,
    Math.max(1, Number.isFinite(params.days) ? Math.round(params.days) : 1),
  );
  const topicCount = topics.length;

  if (topicCount === 0) {
    return {
      topicCount: 0,
      revisionUnits: 0,
      units: 0,
      capacityPerDay: cap,
      neededStudyDays: 0,
      requestedDays: requested,
      plannedStudyDays: 0,
      extraDays: 0,
      maxPerDay: 0,
      verdict: 'empty',
      headline: 'Add topics to see your prediction',
      detail:
        'Paste one topic per line, choose your days and difficulty, and we will check whether the plan fits.',
    };
  }

  const revisionUnits = revisionMode ? 1 : 0;
  const units = topicCount + revisionUnits;
  const needed = Math.ceil(units / cap);
  const planned = Math.max(requested, needed);
  const extra = planned - requested;
  const { maxPerDay } = buildStudyDays({
    topics,
    plannedStudyDays: planned,
    startDate: '2000-01-01',
    revisionMode,
  });
  const meta = STUDY_DIFFICULTY_META[difficulty];
  const topicWord = topicCount === 1 ? 'topic' : 'topics';
  const dayWord = (n: number) => (n === 1 ? 'day' : 'days');
  const itemWord = maxPerDay === 1 ? 'item' : 'items';
  const revisionText = revisionMode ? ' + revision' : '';

  if (extra > 0) {
    return {
      topicCount,
      revisionUnits,
      units,
      capacityPerDay: cap,
      neededStudyDays: needed,
      requestedDays: requested,
      plannedStudyDays: planned,
      extraDays: extra,
      maxPerDay,
      verdict: 'extra',
      headline: `Not enough days — needs ${needed} study ${dayWord(needed)}`,
      detail: `${topicCount} ${topicWord}${revisionText} at ${meta.label} level fit ${cap} per day. Generating now will add ${extra} extra ${dayWord(extra)} automatically.`,
    };
  }

  if (requested === needed) {
    return {
      topicCount,
      revisionUnits,
      units,
      capacityPerDay: cap,
      neededStudyDays: needed,
      requestedDays: requested,
      plannedStudyDays: planned,
      extraDays: 0,
      maxPerDay,
      verdict: 'tight',
      headline: `Tight fit — your ${requested} ${dayWord(requested)} are just enough`,
      detail: `${topicCount} ${topicWord}${revisionText} fit ${cap} per day with no slack. Busiest day: ${maxPerDay} ${itemWord}.`,
    };
  }

  const slack = requested - needed;
  return {
    topicCount,
    revisionUnits,
    units,
    capacityPerDay: cap,
    neededStudyDays: needed,
    requestedDays: requested,
    plannedStudyDays: planned,
    extraDays: 0,
    maxPerDay,
    verdict: 'comfortable',
    headline: `Your ${requested} ${dayWord(requested)} are enough`,
    detail: `${topicCount} ${topicWord}${revisionText} at ${meta.label} level fit ${cap} per day. Busiest day: ${maxPerDay} ${itemWord}, leaving ${slack} ${dayWord(slack)} of breathing room.`,
  };
}

export function generateTimetable(
  input: CreateTimetableInput,
  now: number,
  options: { id?: string; createdAt?: number } = {},
): Timetable {
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const raw of input.topics) {
    const cleaned = raw.trim().replace(/\s+/g, ' ');
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    topics.push(cleaned.slice(0, 120));
  }
  if (topics.length === 0) throw new Error('A timetable needs at least one topic.');
  if (topics.length > STUDY_MAX_TOPICS) {
    throw new Error(`A timetable can hold up to ${STUDY_MAX_TOPICS} topics.`);
  }

  const requestedDays = Math.min(
    STUDY_MAX_DAYS,
    Math.max(1, Number.isFinite(input.days) ? Math.floor(input.days) : 1),
  );
  const difficulty = STUDY_DIFFICULTIES.includes(input.difficulty) ? input.difficulty : 'simple';
  const startDate = isValidDateInput(input.startDate)
    ? input.startDate
    : toDateInputValue(now);
  const studyTime = isValidTimeInput(input.studyTime) ? input.studyTime : STUDY_DEFAULT_TIME;
  const revisionMode = input.revisionMode === true;
  const bufferDay = input.bufferDay === true;

  const prediction = predictTimetable({
    topics,
    days: requestedDays,
    difficulty,
    revisionMode,
  });
  const plannedStudyDays = prediction.plannedStudyDays;
  const { days } = buildStudyDays({
    topics,
    plannedStudyDays,
    startDate,
    revisionMode,
  });

  if (bufferDay) {
    days.push({
      id: makeId('day'),
      dayNumber: plannedStudyDays + 1,
      date: addDaysToDateInput(startDate, plannedStudyDays),
      kind: 'buffer',
      wasBuffer: false,
      items: [],
      movedOut: [],
      note: 'Extra buffer day',
      beforeNotifiedAt: null,
      afterNotifiedAt: null,
    });
  }

  const timestamp = options.createdAt ?? now;
  return {
    id: options.id ?? makeId('plan'),
    title: suggestTimetableTitle(topics, input.title),
    topics,
    requestedDays,
    difficulty,
    startDate,
    studyTime,
    bufferDay,
    revisionMode,
    days,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function getExtraDaysRequired(timetable: Timetable): number {
  const plannedCalendarDays = timetable.requestedDays + (timetable.bufferDay ? 1 : 0);
  return Math.max(0, timetable.days.length - plannedCalendarDays);
}

export type StudyDayStatus =
  | 'done'
  | 'today'
  | 'upcoming'
  | 'missed'
  | 'partial'
  | 'buffer'
  | 'flex';

export function getStudyDayStatus(day: StudyDay, todayStr: string): StudyDayStatus {
  if (day.kind === 'buffer') return 'buffer';
  if (day.movedOut.length > 0) {
    return day.items.length > 0 ? 'partial' : 'missed';
  }
  if (day.items.length === 0) return 'flex';
  const done = day.items.filter((item) => item.status === 'completed').length;
  if (done === day.items.length) return 'done';
  if (day.date < todayStr) return 'missed';
  if (day.date === todayStr) return 'today';
  return 'upcoming';
}

export const STUDY_DAY_STATUS_LABELS: Record<StudyDayStatus, string> = {
  done: 'Done',
  today: 'Today',
  upcoming: 'Upcoming',
  missed: 'Missed',
  partial: 'Partly done',
  buffer: 'Buffer day',
  flex: 'Flex day',
};

export interface TimetableStats {
  totalItems: number;
  completedItems: number;
  pendingItems: number;
  percent: number;
  completed: boolean;
  totalDays: number;
  studyDays: number;
  bufferDays: number;
  todayDay: StudyDay | null;
  nextPendingDay: StudyDay | null;
  missedDays: StudyDay[];
  movedItems: number;
  sourceDayNumbers: number[];
  extraDaysRequired: number;
  bufferUsed: boolean;
  adjusted: boolean;
  firstDate: string;
  lastDate: string;
}

export function getTimetableStats(timetable: Timetable, now: number): TimetableStats {
  const todayStr = toDateInputValue(now);
  const sortedDays = [...timetable.days].sort((a, b) => a.dayNumber - b.dayNumber);
  const allItems = sortedDays.flatMap((day) => day.items);
  const completedItems = allItems.filter((item) => item.status === 'completed').length;
  const totalItems = allItems.length;
  const pendingItems = totalItems - completedItems;
  const missedDays = sortedDays.filter((day) => day.movedOut.length > 0);
  const carried = allItems.filter((item) => item.carriedFromDay !== null);
  const sourceDayNumbers = [
    ...new Set(carried.map((item) => item.carriedFromDay as number)),
  ].sort((a, b) => a - b);

  return {
    totalItems,
    completedItems,
    pendingItems,
    percent: totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100),
    completed: totalItems > 0 && pendingItems === 0,
    totalDays: sortedDays.length,
    studyDays: sortedDays.filter((day) => day.kind === 'study').length,
    bufferDays: sortedDays.filter((day) => day.kind === 'buffer').length,
    todayDay: sortedDays.find((day) => day.date === todayStr) ?? null,
    nextPendingDay:
      sortedDays.find((day) => day.items.some((item) => item.status === 'pending')) ?? null,
    missedDays,
    movedItems: carried.length,
    sourceDayNumbers,
    extraDaysRequired: getExtraDaysRequired(timetable),
    bufferUsed: sortedDays.some((day) => day.wasBuffer),
    adjusted: missedDays.length > 0 || carried.length > 0,
    firstDate: sortedDays[0]?.date ?? timetable.startDate,
    lastDate: sortedDays[sortedDays.length - 1]?.date ?? timetable.startDate,
  };
}

function buildAdjustmentMessage(params: {
  movedCount: number;
  sourceDays: number[];
  extraDaysAdded: number;
  bufferUsed: boolean;
}): string {
  const { movedCount, sourceDays, extraDaysAdded, bufferUsed } = params;
  const from =
    sourceDays.length === 1
      ? `Day ${sourceDays[0]}`
      : `Days ${sourceDays.slice(0, -1).join(', ')} and ${sourceDays[sourceDays.length - 1]}`;
  const noun = movedCount === 1 ? 'unfinished topic' : 'unfinished topics';
  const verb = movedCount === 1 ? 'was' : 'were';
  let tail: string;
  if (extraDaysAdded > 0 && bufferUsed) {
    tail = `The buffer day was used for catch-up and ${extraDaysAdded} extra ${
      extraDaysAdded === 1 ? 'day was' : 'days were'
    } added.`;
  } else if (extraDaysAdded > 0) {
    tail = `${extraDaysAdded} extra ${extraDaysAdded === 1 ? 'day was' : 'days were'} added.`;
  } else if (bufferUsed) {
    tail = 'The buffer day was used for catch-up — no extra day needed.';
  } else {
    tail = 'No extra days were needed.';
  }
  return `${movedCount} ${noun} from ${from} ${verb} moved to the next available study day. ${tail}`;
}

export interface TimetableAdjustment {
  timetableId: string;
  timetableTitle: string;
  movedCount: number;
  sourceDays: number[];
  extraDaysAdded: number;
  bufferUsed: boolean;
  message: string;
}

export interface ReconcileResult {
  timetable: Timetable;
  adjustment: TimetableAdjustment | null;
}

/**
 * Moves unfinished topics from study days that have already passed into the
 * next available study days. Carried topics take priority, existing topics
 * cascade forward, a remaining buffer day is used first, and extra days are
 * appended only when the buffer cannot absorb the overflow.
 */
export function reconcileTimetable(timetable: Timetable, now: number): ReconcileResult {
  const todayStr = toDateInputValue(now);
  const hasPastPending = timetable.days.some(
    (day) =>
      day.kind === 'study' &&
      day.date < todayStr &&
      day.items.some((item) => item.status === 'pending'),
  );
  if (!hasPastPending) return { timetable, adjustment: null };

  const capacity = getDailyCapacity(timetable.difficulty);
  const days: StudyDay[] = [...timetable.days]
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .map((day) => ({
      ...day,
      items: day.items.map((item) => ({ ...item })),
      movedOut: day.movedOut.map((record) => ({ ...record })),
    }));

  let queue: StudyItem[] = [];
  let movedCount = 0;
  const sourceDays = new Set<number>();
  let bufferUsed = false;

  for (const day of days) {
    if (day.kind !== 'study' || day.date >= todayStr) continue;
    const pending = day.items.filter((item) => item.status === 'pending');
    if (pending.length === 0) continue;
    day.items = day.items.filter((item) => item.status !== 'pending');
    for (const item of pending) {
      if (item.carriedFromDay === null) item.carriedFromDay = day.dayNumber;
      item.timesMoved += 1;
      queue.push(item);
      day.movedOut.push({ itemId: item.id, title: item.title, toDayNumber: 0 });
      movedCount += 1;
      sourceDays.add(day.dayNumber);
    }
  }

  for (const day of days) {
    if (day.date < todayStr) continue;
    if (day.kind === 'buffer') {
      if (queue.length === 0) continue;
      day.kind = 'study';
      day.wasBuffer = true;
      day.note = 'Buffer day used for catch-up';
      bufferUsed = true;
    }
    if (queue.length === 0) continue;

    const fixed = day.items.filter((item) => item.status === 'completed');
    const ownPending = day.items.filter((item) => item.status === 'pending');
    const available = Math.max(0, capacity - fixed.length);
    const carriedNow = queue;
    const carriedIds = new Set(carriedNow.map((item) => item.id));
    const combined = [...carriedNow, ...ownPending];
    const keepCount = Math.min(available, combined.length);
    const kept = combined.slice(0, keepCount);
    const overflow = combined.slice(keepCount);

    for (const item of overflow) {
      if (!carriedIds.has(item.id)) {
        if (item.carriedFromDay === null) item.carriedFromDay = day.dayNumber;
        item.timesMoved += 1;
      }
    }
    day.items = [...fixed, ...kept];
    queue = overflow;
  }

  let extraDaysAdded = 0;
  if (queue.length > 0) {
    const maxDayNumber = days.reduce((max, day) => Math.max(max, day.dayNumber), 0);
    let nextDayNumber = maxDayNumber + 1;
    let cursorDate: string;
    if (days.length > 0) {
      const maxDate = days.reduce((max, day) => (day.date > max ? day.date : max), days[0].date);
      cursorDate = maxDate < todayStr ? todayStr : addDaysToDateInput(maxDate, 1);
    } else {
      cursorDate = todayStr;
    }
    while (queue.length > 0) {
      const take = queue.splice(0, capacity);
      days.push({
        id: makeId('day'),
        dayNumber: nextDayNumber,
        date: cursorDate,
        kind: 'study',
        wasBuffer: false,
        items: take,
        movedOut: [],
        note: 'Added after missed days',
        beforeNotifiedAt: null,
        afterNotifiedAt: null,
      });
      extraDaysAdded += 1;
      nextDayNumber += 1;
      cursorDate = addDaysToDateInput(cursorDate, 1);
    }
  }

  const dayByItem = new Map<string, number>();
  for (const day of days) {
    for (const item of day.items) dayByItem.set(item.id, day.dayNumber);
  }
  for (const day of days) {
    for (const record of day.movedOut) {
      const target = dayByItem.get(record.itemId);
      if (target !== undefined) record.toDayNumber = target;
    }
  }

  const sortedSourceDays = [...sourceDays].sort((a, b) => a - b);
  const partial = {
    movedCount,
    sourceDays: sortedSourceDays,
    extraDaysAdded,
    bufferUsed,
  };
  return {
    timetable: { ...timetable, days, updatedAt: now },
    adjustment: {
      timetableId: timetable.id,
      timetableTitle: timetable.title,
      ...partial,
      message: buildAdjustmentMessage(partial),
    },
  };
}

export function reconcileTimetables(
  timetables: Timetable[],
  now: number,
): { timetables: Timetable[]; adjustments: TimetableAdjustment[] } {
  const adjustments: TimetableAdjustment[] = [];
  let anyChanged = false;
  const next = timetables.map((timetable) => {
    const result = reconcileTimetable(timetable, now);
    if (!result.adjustment) return timetable;
    anyChanged = true;
    adjustments.push(result.adjustment);
    return result.timetable;
  });
  return { timetables: anyChanged ? next : timetables, adjustments };
}

export function describeMovedOut(day: StudyDay): string {
  const count = day.movedOut.length;
  if (count === 0) return '';
  const targets = [...new Set(day.movedOut.map((record) => record.toDayNumber))].sort(
    (a, b) => a - b,
  );
  if (count === 1) {
    const record = day.movedOut[0];
    return `"${record.title}" moved to Day ${record.toDayNumber}`;
  }
  if (targets.length === 1) {
    return `${count} unfinished topics moved to Day ${targets[0]}`;
  }
  return `${count} unfinished topics moved forward to Days ${targets[0]}–${targets[targets.length - 1]}`;
}

/* --------------------------------------------------------------------------
   Study session reminders (before and after the scheduled study time)
   -------------------------------------------------------------------------- */

export interface StudyReminderAlert {
  type: 'before' | 'after';
  timetableId: string;
  timetableTitle: string;
  dayId: string;
  dayNumber: number;
  date: string;
  startAt: number;
  pendingTitles: string[];
}

export interface StudyReminderPatch {
  timetableId: string;
  dayId: string;
  patch: Partial<StudyDay>;
}

export interface StudyReminderEvaluation {
  updates: StudyReminderPatch[];
  alerts: StudyReminderAlert[];
}

export function getDayStartAt(timetable: Timetable, day: StudyDay): number | null {
  return fromDateTimeInputs(day.date, timetable.studyTime);
}

export function evaluateStudyReminders(
  timetables: Timetable[],
  now: number,
  leadMinutes: number,
  followUpMinutes: number,
): StudyReminderEvaluation {
  const leadMs = leadMinutes * 60_000;
  const followUpMs = followUpMinutes * 60_000;
  const updates: StudyReminderPatch[] = [];
  const alerts: StudyReminderAlert[] = [];

  for (const timetable of timetables) {
    for (const day of timetable.days) {
      if (day.kind !== 'study') continue;
      const pending = day.items.filter((item) => item.status === 'pending');
      if (pending.length === 0) continue;
      const startAt = getDayStartAt(timetable, day);
      if (startAt === null) continue;

      if (now >= startAt - leadMs && now < startAt) {
        if (day.beforeNotifiedAt !== startAt) {
          updates.push({ timetableId: timetable.id, dayId: day.id, patch: { beforeNotifiedAt: startAt } });
          alerts.push({
            type: 'before',
            timetableId: timetable.id,
            timetableTitle: timetable.title,
            dayId: day.id,
            dayNumber: day.dayNumber,
            date: day.date,
            startAt,
            pendingTitles: pending.map((item) => item.title),
          });
        }
      } else if (now >= startAt + followUpMs) {
        if (day.afterNotifiedAt !== startAt) {
          updates.push({ timetableId: timetable.id, dayId: day.id, patch: { afterNotifiedAt: startAt } });
          alerts.push({
            type: 'after',
            timetableId: timetable.id,
            timetableTitle: timetable.title,
            dayId: day.id,
            dayNumber: day.dayNumber,
            date: day.date,
            startAt,
            pendingTitles: pending.map((item) => item.title),
          });
        }
      }
    }
  }

  alerts.sort((a, b) => a.startAt - b.startAt || (a.type === b.type ? 0 : a.type === 'before' ? -1 : 1));
  return { updates, alerts };
}

export function applyStudyReminderUpdates(
  timetables: Timetable[],
  updates: StudyReminderPatch[],
): Timetable[] {
  if (updates.length === 0) return timetables;
  const patchMap = new Map<string, Partial<StudyDay>>();
  for (const update of updates) {
    patchMap.set(`${update.timetableId}::${update.dayId}`, update.patch);
  }
  return timetables.map((timetable) => {
    let changed = false;
    const days = timetable.days.map((day) => {
      const patch = patchMap.get(`${timetable.id}::${day.id}`);
      if (!patch) return day;
      changed = true;
      return { ...day, ...patch };
    });
    return changed ? { ...timetable, days } : timetable;
  });
}

/** Local start timestamp for a date string, or null when the date is malformed. */
export function dateInputToTimestamp(dateStr: string): number | null {
  return parseDateInput(dateStr);
}

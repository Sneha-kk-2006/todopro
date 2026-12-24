import { describe, expect, it } from 'vitest';
import type { StudyItem, Timetable } from '../types';
import {
  applyStudyReminderUpdates,
  describeMovedOut,
  evaluateStudyReminders,
  generateTimetable,
  getDailyCapacity,
  getExtraDaysRequired,
  getStudyDayStatus,
  getTimetableStats,
  parseTopics,
  predictTimetable,
  reconcileTimetable,
  reconcileTimetables,
} from './study';

const NOW = new Date(2026, 11, 23, 9, 0, 0, 0).getTime();

function at(y: number, m: number, d: number, h = 9, min = 0): number {
  return new Date(y, m - 1, d, h, min, 0, 0).getTime();
}

const EIGHT_TOPICS = [
  'React Basics',
  'Components',
  'Hooks',
  'State Management',
  'Routing',
  'API Integration',
  'Performance',
  'System Design',
];

function itemTitles(timetable: Timetable, dayNumber: number): string[] {
  const day = timetable.days.find((entry) => entry.dayNumber === dayNumber);
  return day ? day.items.map((item) => item.title) : [];
}

function completeDay(timetable: Timetable, dayNumber: number, completedAt: number): Timetable {
  return {
    ...timetable,
    days: timetable.days.map((day) =>
      day.dayNumber === dayNumber
        ? {
            ...day,
            items: day.items.map((item) =>
              item.status === 'completed' ? item : { ...item, status: 'completed', completedAt },
            ),
          }
        : day,
    ),
  };
}

describe('parseTopics', () => {
  it('splits one topic per line, strips bullets and numbering, and removes duplicates', () => {
    const topics = parseTopics(
      '  React Basics \r\n- Components\n2. Hooks\n\n  react basics \n• State Management\n3)   API   Integration ',
    );
    expect(topics).toEqual(['React Basics', 'Components', 'Hooks', 'State Management', 'API Integration']);
  });

  it('returns an empty list for blank input', () => {
    expect(parseTopics('  \n \n')).toEqual([]);
  });
});

describe('predictTimetable', () => {
  it('reports a comfortable plan when requested days exceed what is needed', () => {
    const prediction = predictTimetable({
      topics: EIGHT_TOPICS,
      days: 5,
      difficulty: 'simple',
      revisionMode: false,
    });
    expect(prediction.verdict).toBe('comfortable');
    expect(prediction.neededStudyDays).toBe(2);
    expect(prediction.plannedStudyDays).toBe(5);
    expect(prediction.extraDays).toBe(0);
    expect(prediction.maxPerDay).toBe(2);
    expect(prediction.capacityPerDay).toBe(4);
  });

  it('reports a tight fit when requested days are exactly enough', () => {
    const prediction = predictTimetable({
      topics: EIGHT_TOPICS,
      days: 2,
      difficulty: 'simple',
      revisionMode: false,
    });
    expect(prediction.verdict).toBe('tight');
    expect(prediction.neededStudyDays).toBe(2);
    expect(prediction.maxPerDay).toBe(4);
  });

  it('reports extra days required and plans them automatically', () => {
    const prediction = predictTimetable({
      topics: EIGHT_TOPICS,
      days: 2,
      difficulty: 'interview',
      revisionMode: false,
    });
    expect(prediction.verdict).toBe('extra');
    expect(prediction.neededStudyDays).toBe(4);
    expect(prediction.plannedStudyDays).toBe(4);
    expect(prediction.extraDays).toBe(2);
    expect(prediction.maxPerDay).toBe(2);
    expect(prediction.headline).toContain('needs 4 study days');
  });

  it('counts revision as an extra unit when revision mode is on', () => {
    const withoutRevision = predictTimetable({
      topics: EIGHT_TOPICS,
      days: 5,
      difficulty: 'advanced',
      revisionMode: false,
    });
    expect(withoutRevision.neededStudyDays).toBe(3);
    const withRevision = predictTimetable({
      topics: EIGHT_TOPICS,
      days: 2,
      difficulty: 'advanced',
      revisionMode: true,
    });
    expect(withRevision.units).toBe(9);
    expect(withRevision.revisionUnits).toBe(1);
    expect(withRevision.neededStudyDays).toBe(3);
    expect(withRevision.extraDays).toBe(1);
  });

  it('handles empty topic lists', () => {
    const prediction = predictTimetable({
      topics: [],
      days: 5,
      difficulty: 'simple',
      revisionMode: true,
    });
    expect(prediction.verdict).toBe('empty');
    expect(prediction.plannedStudyDays).toBe(0);
  });
});

describe('generateTimetable', () => {
  it('distributes 8 topics over 5 simple days without overloading any day', () => {
    const plan = generateTimetable(
      {
        topics: EIGHT_TOPICS,
        days: 5,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
      { id: 'plan-1', createdAt: NOW },
    );
    expect(plan.id).toBe('plan-1');
    expect(plan.days).toHaveLength(5);
    expect(plan.days.map((day) => day.items.length)).toEqual([2, 2, 2, 1, 1]);
    expect(plan.days.map((day) => day.date)).toEqual([
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
    expect(plan.days.every((day) => day.kind === 'study')).toBe(true);
    expect(plan.days.every((day) => day.items.every((item) => item.status === 'pending'))).toBe(true);
    expect(plan.days[0].items[0].title).toBe('React Basics');
    expect(plan.days[4].items[0].title).toBe('System Design');
    expect(plan.days.map((day) => day.dayNumber)).toEqual([1, 2, 3, 4, 5]);
    expect(getExtraDaysRequired(plan)).toBe(0);
  });

  it('builds the classic 8-topic style plan with revision and a trailing buffer day', () => {
    const plan = generateTimetable(
      {
        title: 'Interview Prep',
        topics: [...EIGHT_TOPICS, 'DSA'],
        days: 5,
        difficulty: 'interview',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: true,
        revisionMode: true,
      },
      NOW,
    );
    expect(plan.title).toBe('Interview Prep');
    expect(itemTitles(plan, 1)).toEqual(['React Basics', 'Components']);
    expect(itemTitles(plan, 2)).toEqual(['Hooks', 'State Management']);
    expect(itemTitles(plan, 3)).toEqual(['Routing', 'API Integration']);
    expect(itemTitles(plan, 4)).toEqual(['Performance', 'System Design']);
    expect(itemTitles(plan, 5)).toEqual(['DSA', 'Revision']);
    expect(plan.days[4].items[1].kind).toBe('revision');
    expect(plan.days[5].kind).toBe('buffer');
    expect(plan.days[5].note).toBe('Extra buffer day');
    expect(plan.days[5].date).toBe('2026-12-28');
    expect(plan.days[5].items).toEqual([]);
    expect(getExtraDaysRequired(plan)).toBe(0);
  });

  it('never places more items than the difficulty capacity on a day', () => {
    for (const difficulty of ['simple', 'advanced', 'interview'] as const) {
      const plan = generateTimetable(
        {
          topics: EIGHT_TOPICS,
          days: 1,
          difficulty,
          startDate: '2026-12-23',
          studyTime: '19:00',
          bufferDay: true,
          revisionMode: true,
        },
        NOW,
      );
      const cap = getDailyCapacity(difficulty);
      expect(plan.days.every((day) => day.items.length <= cap)).toBe(true);
      expect(plan.days.filter((day) => day.kind === 'study').at(-1)?.items.some((item) => item.kind === 'revision')).toBe(true);
    }
  });

  it('adds extra study days automatically when the requested days are too few', () => {
    const plan = generateTimetable(
      {
        topics: EIGHT_TOPICS,
        days: 2,
        difficulty: 'interview',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
    );
    expect(plan.requestedDays).toBe(2);
    expect(plan.days).toHaveLength(4);
    expect(plan.days.map((day) => day.items.length)).toEqual([2, 2, 2, 2]);
    expect(getExtraDaysRequired(plan)).toBe(2);
  });

  it('deduplicates topics and falls back to today for a missing start date', () => {
    const plan = generateTimetable(
      {
        topics: ['Hooks', ' hooks ', 'Routing'],
        days: 2,
        difficulty: 'advanced',
        startDate: 'not-a-date',
        studyTime: 'bad',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
    );
    expect(plan.topics).toEqual(['Hooks', 'Routing']);
    expect(plan.startDate).toBe('2026-12-23');
    expect(plan.studyTime).toBe('19:00');
    expect(plan.title).toBe('Hooks + 1 more');
  });

  it('marks leftover days as flex days in non-revision mode and adds revision otherwise', () => {
    const plain = generateTimetable(
      {
        topics: ['Hooks'],
        days: 3,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
    );
    expect(plain.days[1].items).toHaveLength(0);
    expect(plain.days[1].note).toContain('Flex day');
    expect(getStudyDayStatus(plain.days[1], '2026-12-23')).toBe('flex');

    const revision = generateTimetable(
      {
        topics: ['Hooks'],
        days: 3,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: true,
      },
      NOW,
    );
    expect(revision.days[1].items.map((item) => item.kind)).toEqual(['revision']);
    expect(revision.days[2].items.map((item) => item.title)).toEqual(['Revision']);
  });

  it('throws for empty topics', () => {
    expect(() =>
      generateTimetable(
        {
          topics: ['  '],
          days: 5,
          difficulty: 'simple',
          startDate: '2026-12-23',
          studyTime: '19:00',
          bufferDay: false,
          revisionMode: false,
        },
        NOW,
      ),
    ).toThrow();
  });
});

describe('reconcileTimetable', () => {
  function basePlan(): Timetable {
    return generateTimetable(
      {
        topics: EIGHT_TOPICS,
        days: 5,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
      { id: 'plan-1' },
    );
  }

  it('does nothing when no study day has passed with pending topics', () => {
    const plan = basePlan();
    const result = reconcileTimetable(plan, at(2026, 12, 23, 10));
    expect(result.adjustment).toBeNull();
    expect(result.timetable).toBe(plan);
  });

  it('moves unfinished topics from a missed day into the next available study day', () => {
    // Day 1 (Dec 23) was completed, Day 2 (Dec 24) was missed, now it is Day 3 (Dec 25).
    let plan = basePlan();
    plan = completeDay(plan, 1, at(2026, 12, 23, 18));
    plan = completeDay(plan, 2, at(2026, 12, 24, 18));
    plan = {
      ...plan,
      days: plan.days.map((day) =>
        day.dayNumber === 2
          ? {
              ...day,
              items: day.items.map((item) => ({
                ...item,
                status: 'pending',
                completedAt: null,
              })),
            }
          : day,
      ),
    };
    // Day 2 is missed; Day 3 is today and not completed yet.
    const result = reconcileTimetable(plan, at(2026, 12, 25, 9));
    expect(result.adjustment).not.toBeNull();
    const adjusted = result.timetable;

    expect(itemTitles(adjusted, 1)).toEqual(['React Basics', 'Components']);
    expect(adjusted.days[0].items.every((item) => item.status === 'completed')).toBe(true);
    expect(adjusted.days[1].items).toHaveLength(0);
    expect(adjusted.days[1].movedOut.map((record) => record.title)).toEqual([
      'Hooks',
      'State Management',
    ]);
    expect(adjusted.days[1].movedOut.map((record) => record.toDayNumber)).toEqual([3, 3]);
    // Day 3 now holds the carried topics followed by its own topics, up to capacity 4.
    expect(itemTitles(adjusted, 3)).toEqual([
      'Hooks',
      'State Management',
      'Routing',
      'API Integration',
    ]);
    const carried = adjusted.days[2].items.slice(0, 2);
    expect(carried.every((item) => item.carriedFromDay === 2 && item.timesMoved === 1)).toBe(true);
    expect(adjusted.days[3].items.map((item) => item.title)).toEqual(['Performance']);
    expect(adjusted.days).toHaveLength(5);
    expect(getExtraDaysRequired(adjusted)).toBe(0);

    const adjustment = result.adjustment!;
    expect(adjustment.movedCount).toBe(2);
    expect(adjustment.sourceDays).toEqual([2]);
    expect(adjustment.extraDaysAdded).toBe(0);
    expect(adjustment.bufferUsed).toBe(false);
    expect(adjustment.message).toBe(
      '2 unfinished topics from Day 2 were moved to the next available study day. No extra days were needed.',
    );

    const stats = getTimetableStats(adjusted, at(2026, 12, 25, 9));
    expect(stats.adjusted).toBe(true);
    expect(stats.movedItems).toBe(2);
    expect(stats.sourceDayNumbers).toEqual([2]);
    expect(stats.missedDays.map((day) => day.dayNumber)).toEqual([2]);
    expect(stats.extraDaysRequired).toBe(0);
    expect(getStudyDayStatus(adjusted.days[1], '2026-12-25')).toBe('missed');
    expect(describeMovedOut(adjusted.days[1])).toBe('2 unfinished topics moved to Day 3');

    // Reconciling again is a no-op.
    expect(reconcileTimetable(adjusted, at(2026, 12, 25, 12)).adjustment).toBeNull();
  });

  it('handles a partially completed missed day', () => {
    let plan = basePlan();
    plan = {
      ...plan,
      days: plan.days.map((day) =>
        day.dayNumber === 1
          ? {
              ...day,
              items: day.items.map((item, index) =>
                index === 0 ? { ...item, status: 'completed', completedAt: at(2026, 12, 23, 17) } : item,
              ),
            }
          : day,
      ),
    };
    const result = reconcileTimetable(plan, at(2026, 12, 24, 9));
    const adjusted = result.timetable;
    expect(adjusted.days[0].items.map((item) => item.title)).toEqual(['React Basics']);
    expect(adjusted.days[0].movedOut.map((record) => record.title)).toEqual(['Components']);
    expect(itemTitles(adjusted, 2)).toEqual(['Components', 'Hooks', 'State Management']);
    expect(getStudyDayStatus(adjusted.days[0], '2026-12-24')).toBe('partial');
    expect(result.adjustment?.movedCount).toBe(1);
    expect(result.adjustment?.message).toContain('1 unfinished topic from Day 1 was moved');
  });

  it('converts the buffer day into a catch-up day before adding extra days', () => {
    const plan = generateTimetable(
      {
        topics: [...EIGHT_TOPICS, 'DSA'],
        days: 5,
        difficulty: 'interview',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: true,
        revisionMode: true,
      },
      NOW,
      { id: 'plan-buffer' },
    );
    // Day 1 and Day 2 are both missed; today is Day 3.
    const result = reconcileTimetable(plan, at(2026, 12, 25, 9));
    expect(result.adjustment).not.toBeNull();
    const adjusted = result.timetable;

    expect(adjusted.days[0].items).toHaveLength(0);
    expect(adjusted.days[1].items).toHaveLength(0);
    expect(adjusted.days[0].movedOut).toHaveLength(2);
    expect(adjusted.days[1].movedOut).toHaveLength(2);
    expect(adjusted.days[5].kind).toBe('study');
    expect(adjusted.days[5].wasBuffer).toBe(true);
    expect(adjusted.days[5].note).toBe('Buffer day used for catch-up');
    expect(adjusted.days[5].items.map((item) => item.title)).toEqual([
      'Performance',
      'System Design',
    ]);
    expect(adjusted.days[6].date).toBe('2026-12-29');
    expect(adjusted.days[6].items.map((item) => item.title)).toEqual(['DSA', 'Revision']);
    expect(adjusted.days.every((day) => day.items.length <= 2)).toBe(true);
    expect(getExtraDaysRequired(adjusted)).toBe(1);

    const adjustment = result.adjustment!;
    expect(adjustment.movedCount).toBe(4);
    expect(adjustment.sourceDays).toEqual([1, 2]);
    expect(adjustment.extraDaysAdded).toBe(1);
    expect(adjustment.bufferUsed).toBe(true);
    expect(adjustment.message).toBe(
      '4 unfinished topics from Days 1 and 2 were moved to the next available study day. The buffer day was used for catch-up and 1 extra day was added.',
    );

    const stats = getTimetableStats(adjusted, at(2026, 12, 25, 9));
    expect(stats.bufferUsed).toBe(true);
    expect(stats.bufferDays).toBe(0);
    expect(stats.extraDaysRequired).toBe(1);
    expect(stats.sourceDayNumbers).toEqual([1, 2, 3, 4, 5]);
    expect(stats.movedItems).toBe(10);
  });

  it('uses only the buffer day when it can absorb every unfinished topic', () => {
    const plan = generateTimetable(
      {
        topics: ['A', 'B', 'C', 'D'],
        days: 4,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: true,
        revisionMode: false,
      },
      NOW,
    );
    // Each day has 1 topic. Day 1 is missed; today is Day 2, which has spare capacity.
    const result = reconcileTimetable(plan, at(2026, 12, 24, 9));
    expect(result.adjustment?.bufferUsed).toBe(false);
    expect(result.adjustment?.extraDaysAdded).toBe(0);
    expect(itemTitles(result.timetable, 2)).toEqual(['A', 'B']);
    expect(result.timetable.days[4].kind).toBe('buffer');
    expect(result.adjustment?.message).toBe(
      '1 unfinished topic from Day 1 was moved to the next available study day. No extra days were needed.',
    );
  });

  it('appends extra days from today when every scheduled day has already passed', () => {
    const plan = generateTimetable(
      {
        topics: ['A', 'B', 'C'],
        days: 3,
        difficulty: 'interview',
        startDate: '2026-12-20',
        studyTime: '19:00',
        bufferDay: true,
        revisionMode: false,
      },
      NOW,
    );
    // Days: Dec 20 (A,B), Dec 21 (C), Dec 22 (buffer). Now it is Dec 25.
    const result = reconcileTimetable(plan, at(2026, 12, 25, 9));
    const adjusted = result.timetable;
    expect(result.adjustment?.movedCount).toBe(3);
    expect(result.adjustment?.extraDaysAdded).toBe(2);
    expect(result.adjustment?.bufferUsed).toBe(false);
    expect(adjusted.days[3].kind).toBe('buffer');
    // Extra days are scheduled on the next available study day (today) and after.
    expect(adjusted.days[4].date).toBe('2026-12-25');
    expect(adjusted.days[4].items.map((item) => item.title)).toEqual(['A', 'B']);
    expect(adjusted.days[5].date).toBe('2026-12-26');
    expect(adjusted.days[5].items.map((item) => item.title)).toEqual(['C']);
    expect(getExtraDaysRequired(adjusted)).toBe(2);
  });

  it('cascades overflow through full days and adds extra days when the buffer is absent', () => {
    const plan = generateTimetable(
      {
        topics: EIGHT_TOPICS,
        days: 2,
        difficulty: 'interview',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
    );
    // Generated 4 full days (2 per day). Day 1 (Dec 23) missed; today is Day 2.
    const result = reconcileTimetable(plan, at(2026, 12, 24, 9));
    const adjusted = result.timetable;
    expect(result.adjustment?.extraDaysAdded).toBe(1);
    expect(adjusted.days).toHaveLength(5);
    expect(adjusted.days[0].items).toHaveLength(0);
    expect(itemTitles(adjusted, 2)).toEqual(['React Basics', 'Components']);
    expect(itemTitles(adjusted, 3)).toEqual(['Hooks', 'State Management']);
    expect(itemTitles(adjusted, 4)).toEqual(['Routing', 'API Integration']);
    expect(itemTitles(adjusted, 5)).toEqual(['Performance', 'System Design']);
    expect(adjusted.days[4].date).toBe('2026-12-27');
    expect(adjusted.days.every((day) => day.items.length <= 2)).toBe(true);
    expect(adjusted.days[0].movedOut.map((record) => record.toDayNumber)).toEqual([2, 2]);
  });

  it('reconciles multiple timetables and reports only changed ones', () => {
    const changedPlan = basePlan();
    const futurePlan = generateTimetable(
      {
        topics: ['A', 'B'],
        days: 2,
        difficulty: 'simple',
        startDate: '2026-12-27',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
      { id: 'plan-future' },
    );
    const result = reconcileTimetables([changedPlan, futurePlan], at(2026, 12, 25, 9));
    expect(result.adjustments).toHaveLength(1);
    expect(result.adjustments[0].timetableId).toBe('plan-1');
    expect(result.timetables[0]).not.toBe(changedPlan);
    expect(result.timetables[1]).toBe(futurePlan);
  });
});

describe('getTimetableStats', () => {
  it('summarises completion, today, and the next pending day', () => {
    let plan = generateTimetable(
      {
        topics: ['A', 'B', 'C'],
        days: 3,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
      { id: 'plan-stats' },
    );
    plan = completeDay(plan, 1, at(2026, 12, 23, 10));
    const stats = getTimetableStats(plan, at(2026, 12, 24, 9));
    expect(stats.totalItems).toBe(3);
    expect(stats.completedItems).toBe(1);
    expect(stats.pendingItems).toBe(2);
    expect(stats.percent).toBe(33);
    expect(stats.completed).toBe(false);
    expect(stats.todayDay?.dayNumber).toBe(2);
    expect(stats.nextPendingDay?.dayNumber).toBe(2);
    expect(stats.firstDate).toBe('2026-12-23');
    expect(stats.lastDate).toBe('2026-12-25');
    expect(getStudyDayStatus(plan.days[0], '2026-12-24')).toBe('done');
    expect(getStudyDayStatus(plan.days[1], '2026-12-24')).toBe('today');
    expect(getStudyDayStatus(plan.days[2], '2026-12-24')).toBe('upcoming');
  });

  it('marks a plan completed once every item is done', () => {
    let plan = generateTimetable(
      {
        topics: ['A'],
        days: 1,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: true,
        revisionMode: false,
      },
      NOW,
    );
    plan = completeDay(plan, 1, at(2026, 12, 23, 10));
    const stats = getTimetableStats(plan, at(2026, 12, 23, 12));
    expect(stats.completed).toBe(true);
    expect(stats.percent).toBe(100);
    expect(stats.nextPendingDay).toBeNull();
    expect(stats.bufferDays).toBe(1);
    expect(getStudyDayStatus(plan.days[1], '2026-12-23')).toBe('buffer');
  });
});

describe('evaluateStudyReminders', () => {
  function reminderPlan(): Timetable {
    return generateTimetable(
      {
        topics: ['A', 'B'],
        days: 1,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: true,
        revisionMode: false,
      },
      NOW,
      { id: 'plan-remind' },
    );
  }

  it('fires a before reminder inside the lead window and records it once', () => {
    const plan = reminderPlan();
    const startAt = at(2026, 12, 23, 19, 0);
    const early = evaluateStudyReminders([plan], at(2026, 12, 23, 18, 49), 10, 30);
    expect(early.alerts).toHaveLength(0);

    const onTime = evaluateStudyReminders([plan], at(2026, 12, 23, 18, 50), 10, 30);
    expect(onTime.alerts).toHaveLength(1);
    expect(onTime.alerts[0]).toMatchObject({
      type: 'before',
      timetableId: 'plan-remind',
      dayNumber: 1,
      date: '2026-12-23',
      startAt,
      pendingTitles: ['A', 'B'],
    });
    expect(onTime.updates).toEqual([
      { timetableId: 'plan-remind', dayId: plan.days[0].id, patch: { beforeNotifiedAt: startAt } },
    ]);

    const updated = applyStudyReminderUpdates([plan], onTime.updates);
    expect(updated[0].days[0].beforeNotifiedAt).toBe(startAt);
    const repeat = evaluateStudyReminders(updated, at(2026, 12, 23, 18, 55), 10, 30);
    expect(repeat.alerts).toHaveLength(0);
    // Buffer day has no topics, so it never triggers a reminder.
    expect(repeat.updates).toHaveLength(0);
  });

  it('fires an after reminder once the follow-up window has passed', () => {
    const plan = reminderPlan();
    const startAt = at(2026, 12, 23, 19, 0);
    const justAfter = evaluateStudyReminders([plan], at(2026, 12, 23, 19, 20), 10, 30);
    expect(justAfter.alerts).toHaveLength(0);

    const after = evaluateStudyReminders([plan], at(2026, 12, 23, 19, 30), 10, 30);
    expect(after.alerts).toHaveLength(1);
    expect(after.alerts[0]).toMatchObject({ type: 'after', startAt, pendingTitles: ['A', 'B'] });
    expect(after.updates[0].patch).toEqual({ afterNotifiedAt: startAt });

    const updated = applyStudyReminderUpdates([plan], after.updates);
    expect(updated[0].days[0].afterNotifiedAt).toBe(startAt);
    const repeat = evaluateStudyReminders(updated, at(2026, 12, 23, 20, 0), 10, 30);
    expect(repeat.alerts).toHaveLength(0);
  });

  it('skips days that are fully completed or have no pending topics', () => {
    const plan = completeDay(reminderPlan(), 1, at(2026, 12, 23, 18, 40));
    const before = evaluateStudyReminders([plan], at(2026, 12, 23, 18, 55), 10, 30);
    expect(before.alerts).toHaveLength(0);
    const after = evaluateStudyReminders([plan], at(2026, 12, 23, 20, 0), 10, 30);
    expect(after.alerts).toHaveLength(0);
  });

  it('can fire before and after reminders for different pending items across days', () => {
    const plan = generateTimetable(
      {
        topics: ['A', 'B', 'C', 'D'],
        days: 2,
        difficulty: 'simple',
        startDate: '2026-12-23',
        studyTime: '19:00',
        bufferDay: false,
        revisionMode: false,
      },
      NOW,
      { id: 'plan-multi' },
    );
    // Both days have pending topics. On day 1 at 19:00 exactly, day 1 is neither in the
    // before window nor past its follow-up, while day 2 is still in the future.
    const atStart = evaluateStudyReminders([plan], at(2026, 12, 23, 19, 0), 10, 30);
    expect(atStart.alerts).toHaveLength(0);
    // At day 1 follow-up, only day 1 fires.
    const followUp = evaluateStudyReminders([plan], at(2026, 12, 23, 19, 30), 10, 30);
    expect(followUp.alerts.map((alert) => alert.type)).toEqual(['after']);
    expect(followUp.alerts[0].dayNumber).toBe(1);
  });
});

describe('study item helper typing', () => {
  it('treats carried items as regular study items', () => {
    const sample: StudyItem = {
      id: 'item-1',
      title: 'Hooks',
      kind: 'topic',
      status: 'pending',
      completedAt: null,
      carriedFromDay: 1,
      timesMoved: 2,
    };
    expect(sample.carriedFromDay).toBe(1);
  });
});

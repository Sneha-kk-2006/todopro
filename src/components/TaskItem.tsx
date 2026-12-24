import { useEffect, useRef, useState } from 'react';
import type { MissedGraceMinutes, Task } from '../types';
import { formatDateLabel, formatDueLabel, formatTime } from '../lib/date';
import { isTaskDueNow, isTaskMissed } from '../lib/reminders';
import {
  BellIcon,
  BellOffIcon,
  CalendarCheckIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  MoreVerticalIcon,
  PencilIcon,
  RotateCcwIcon,
  TrashIcon,
} from './Icons';

interface TaskItemProps {
  task: Task;
  now: number;
  graceMinutes: MissedGraceMinutes;
  index: number;
  onToggleComplete: (id: string) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onToggleReminder: (id: string) => void;
}

export function TaskItem({
  task,
  now,
  graceMinutes,
  index,
  onToggleComplete,
  onEdit,
  onDelete,
  onToggleReminder,
}: TaskItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const kebabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setMenuOpen(false);
        kebabRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const graceMs = graceMinutes * 60_000;
  const missed = isTaskMissed(task, now, graceMs);
  const dueNow = isTaskDueNow(task, now, graceMs);
  const hasReminder = task.reminderEnabled && task.dueAt !== null;
  const hasDate = task.dueAt !== null;

  let dueIcon = <CalendarIcon size={16} />;
  let dueText = 'No due date';
  let metaTone = 'muted';

  if (hasDate && task.dueAt !== null) {
    if (task.completed) {
      dueIcon = <CalendarCheckIcon size={16} />;
      dueText = formatDueLabel(task.dueAt, now);
      metaTone = 'muted';
    } else if (missed) {
      dueIcon = <ClockIcon size={16} />;
      dueText = `Missed • ${formatDueLabel(task.dueAt, now)}`;
      metaTone = 'missed';
    } else if (dueNow) {
      dueIcon = <ClockIcon size={16} />;
      dueText = `Due now • ${formatDueLabel(task.dueAt, now)}`;
      metaTone = 'due';
    } else {
      dueIcon = hasReminder ? <ClockIcon size={16} /> : <CalendarIcon size={16} />;
      dueText = formatDueLabel(task.dueAt, now);
      metaTone = hasReminder ? 'reminder' : 'muted';
    }
  }

  const itemClasses = [
    'task-item',
    task.completed ? 'completed' : '',
    missed ? 'missed' : '',
    dueNow ? 'due-now' : '',
    menuOpen ? 'menu-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const bellTitle = missed
    ? `Reminder on — missed (was due ${formatDateLabel(task.dueAt ?? now, now)} at ${formatTime(task.dueAt ?? now)})`
    : dueNow
      ? 'Reminder on — due now'
      : 'Reminder on';

  return (
    <article className={itemClasses} style={{ animationDelay: `${Math.min(index, 7) * 35}ms` }}>
      <button
        type="button"
        className={`task-check${task.completed ? ' checked' : ''}`}
        aria-pressed={task.completed}
        aria-label={
          task.completed
            ? `Mark "${task.title}" as not completed`
            : `Mark "${task.title}" as completed`
        }
        onClick={() => onToggleComplete(task.id)}
      >
        <CheckIcon size={18} strokeWidth={3.3} />
      </button>

      <div className="task-content">
        <h3 className="task-title" title={task.title}>
          {task.title}
        </h3>
        {(hasDate || (!task.completed && !hasDate)) && (
          <div className={`task-meta ${metaTone}`}>
            {dueIcon}
            <span>{dueText}</span>
          </div>
        )}
      </div>

      {task.completed ? (
        <span className="task-bell placeholder" aria-hidden="true" />
      ) : hasReminder ? (
        <span
          className={`task-bell on${missed || dueNow ? ' ringing' : ''}`}
          role="img"
          aria-label={bellTitle}
          title={bellTitle}
        >
          <BellIcon size={23} strokeWidth={2.1} />
          {missed && <span className="bell-dot" aria-hidden="true" />}
        </span>
      ) : (
        <span
          className="task-bell muted"
          role="img"
          aria-label="Reminder off"
          title="Reminder off"
        >
          <BellOffIcon size={23} strokeWidth={1.9} />
        </span>
      )}

      <span className="task-spacer" aria-hidden="true" />

      <div className="task-menu-wrap" ref={menuRef}>
        <button
          ref={kebabRef}
          type="button"
          className={`kebab-button${menuOpen ? ' open' : ''}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Actions for ${task.title}`}
          onClick={() => setMenuOpen((value) => !value)}
        >
          <MoreVerticalIcon size={22} />
        </button>

        {menuOpen && (
          <div className="task-menu" role="menu" aria-label={`Actions for ${task.title}`}>
            <button
              type="button"
              role="menuitem"
              className="task-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onEdit(task);
              }}
            >
              <PencilIcon size={17} />
              Edit task
            </button>

            {hasDate && (
              <button
                type="button"
                role="menuitem"
                className="task-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleReminder(task.id);
                }}
              >
                {task.reminderEnabled ? (
                  <BellOffIcon size={17} />
                ) : (
                  <BellIcon size={17} />
                )}
                {task.reminderEnabled ? 'Turn reminder off' : 'Turn reminder on'}
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              className="task-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onToggleComplete(task.id);
              }}
            >
              {task.completed ? (
                <RotateCcwIcon size={17} />
              ) : (
                <CheckCircleIcon size={17} />
              )}
              {task.completed ? 'Reopen task' : 'Mark as complete'}
            </button>

            <div className="task-menu-divider" role="separator" />

            <button
              type="button"
              role="menuitem"
              className="task-menu-item danger"
              onClick={() => {
                setMenuOpen(false);
                onDelete(task);
              }}
            >
              <TrashIcon size={17} />
              Delete task
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

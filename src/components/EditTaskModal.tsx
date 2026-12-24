import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Task } from '../types';
import {
  formatDueInSentence,
  fromDateTimeInputs,
  toDateInputValue,
  toTimeInputValue,
} from '../lib/date';
import { useOverlay } from '../lib/useOverlay';
import { InfoIcon, PencilIcon, TrashIcon, XIcon } from './Icons';

interface EditTaskModalProps {
  task: Task;
  now: number;
  onClose: () => void;
  onSave: (
    taskId: string,
    updates: { title: string; dueAt: number | null; reminderEnabled: boolean },
  ) => void;
  onDelete: (task: Task) => void;
}

export function EditTaskModal({ task, now, onClose, onSave, onDelete }: EditTaskModalProps) {
  const dialogRef = useRef<HTMLFormElement>(null);
  useOverlay(true, onClose, dialogRef);

  const [title, setTitle] = useState(task.title);
  const [date, setDate] = useState(task.dueAt !== null ? toDateInputValue(task.dueAt) : '');
  const [time, setTime] = useState(
    task.dueAt !== null ? toTimeInputValue(task.dueAt) : '09:00',
  );
  const [remind, setRemind] = useState(task.dueAt !== null && task.reminderEnabled);
  const [errors, setErrors] = useState<{ title?: string; due?: string }>({});

  const dueTimestamp = date ? fromDateTimeInputs(date, time) : null;
  const dueInPast = dueTimestamp !== null && dueTimestamp <= now;
  const hasDate = date.trim() !== '';

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) {
      setDate('');
      setRemind(false);
    } else {
      if (!date) setRemind(true);
      setDate(nextDate);
    }
    setErrors((prev) => ({ ...prev, due: undefined }));
  };

  const clearDate = () => {
    setDate('');
    setRemind(false);
    setErrors((prev) => ({ ...prev, due: undefined }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim().replace(/\s+/g, ' ');
    const nextErrors: { title?: string; due?: string } = {};

    if (!trimmed) nextErrors.title = 'Give this task a name.';

    let dueAt: number | null = null;
    if (hasDate) {
      if (dueTimestamp === null) {
        nextErrors.due = 'Choose a valid date and time, or clear the due date.';
      } else {
        dueAt = dueTimestamp;
      }
    }

    if (nextErrors.title || nextErrors.due) {
      setErrors(nextErrors);
      return;
    }

    onSave(task.id, {
      title: trimmed,
      dueAt,
      reminderEnabled: dueAt !== null && remind,
    });
    onClose();
  };

  return (
    <div
      className="overlay modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        className="modal edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-title"
        onSubmit={handleSubmit}
        noValidate
      >
        <header className="modal-header">
          <div className="modal-title-row">
            <span className="modal-icon" aria-hidden="true">
              <PencilIcon size={20} />
            </span>
            <div>
              <h2 id="edit-title">Edit task</h2>
              <p>Update the details or pick a new time.</p>
            </div>
          </div>
          <button type="button" className="icon-close" aria-label="Close edit task" onClick={onClose}>
            <XIcon size={20} />
          </button>
        </header>

        <div className="modal-body edit-body">
          <div className="form-field">
            <label className="field-label" htmlFor="edit-task-title">
              Task name
            </label>
            <input
              id="edit-task-title"
              className={`text-field${errors.title ? ' invalid' : ''}`}
              type="text"
              value={title}
              maxLength={140}
              autoComplete="off"
              autoFocus
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? 'edit-title-error' : undefined}
              onChange={(event) => {
                setTitle(event.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
            />
            {errors.title && (
              <p className="field-error" id="edit-title-error" role="alert">
                {errors.title}
              </p>
            )}
          </div>

          <div className="form-field">
            <div className="field-label-row">
              <span className="field-label">Due date &amp; time</span>
              {hasDate && (
                <button type="button" className="link-btn" onClick={clearDate}>
                  Clear date
                </button>
              )}
            </div>
            <div className="due-grid">
              <input
                className={`text-field${errors.due ? ' invalid' : ''}`}
                type="date"
                aria-label="Due date"
                value={date}
                onChange={(event) => handleDateChange(event.target.value)}
              />
              <input
                className="text-field"
                type="time"
                aria-label="Due time"
                value={time}
                disabled={!hasDate}
                onChange={(event) => {
                  setTime(event.target.value);
                  if (errors.due) setErrors((prev) => ({ ...prev, due: undefined }));
                }}
              />
            </div>
            {errors.due && (
              <p className="field-error" role="alert">
                {errors.due}
              </p>
            )}
            {dueInPast && !errors.due && (
              <p className="form-hint warn">
                <InfoIcon size={15} />
                {remind
                  ? `This time has already passed (${formatDueInSentence(
                      dueTimestamp,
                      now,
                    )}). Saving will mark it as missed and send a missed reminder — pick a future time to schedule a new one.`
                  : `This time has already passed (${formatDueInSentence(
                      dueTimestamp,
                      now,
                    )}). Saving keeps it marked as missed.`}
              </p>
            )}
          </div>

          <div className={`reminder-setting${!hasDate ? ' disabled' : ''}`}>
            <button
              type="button"
              role="switch"
              aria-checked={hasDate && remind}
              aria-label="Remind me when this task is due"
              disabled={!hasDate}
              className={`switch${hasDate && remind ? ' on' : ''}`}
              onClick={() => setRemind((value) => !value)}
            >
              <span className="switch-thumb" />
            </button>
            <div className="notify-setting-copy">
              <div className="notify-setting-title">Remind me when it&apos;s due</div>
              <p>
                {hasDate
                  ? "We'll nudge you at the due time and send a missed reminder if it's still open after the grace period."
                  : 'Add a due date to turn on reminders for this task.'}
              </p>
            </div>
          </div>

          {task.completed && (
            <p className="form-hint neutral">
              <InfoIcon size={15} />
              This task is already completed. Reopen it from the task menu to get reminders
              again.
            </p>
          )}
        </div>

        <footer className="modal-footer edit-footer">
          <button
            type="button"
            className="btn-text-danger"
            onClick={() => {
              onDelete(task);
            }}
          >
            <TrashIcon size={16} />
            Delete task
          </button>
          <div className="footer-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save changes
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}

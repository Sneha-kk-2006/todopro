import type { TaskFilter } from '../types';
import { CalendarCheckIcon, CheckCircleIcon, ClockIcon, PlusIcon, SparklesIcon } from './Icons';

interface EmptyStateProps {
  filter: TaskFilter;
  onAdd: () => void;
}

const COPY: Record<
  TaskFilter,
  { title: string; message: string; Icon: typeof SparklesIcon }
> = {
  all: {
    title: 'Your list is clear',
    message: 'Add your first task and start building a little momentum.',
    Icon: SparklesIcon,
  },
  today: {
    title: 'Nothing due today',
    message: 'Enjoy the breathing room — or plan something for today.',
    Icon: CalendarCheckIcon,
  },
  upcoming: {
    title: 'No upcoming tasks',
    message: 'Plan ahead by adding a task with a future date and reminder.',
    Icon: ClockIcon,
  },
  completed: {
    title: 'No completed tasks yet',
    message: 'Tick off a task and it will land here so you can see your progress.',
    Icon: CheckCircleIcon,
  },
};

export function EmptyState({ filter, onAdd }: EmptyStateProps) {
  const { title, message, Icon } = COPY[filter];
  return (
    <div className="empty-state">
      <div className="empty-art" aria-hidden="true">
        <span className="empty-art-blob" />
        <span className="empty-art-icon">
          <Icon size={34} />
        </span>
      </div>
      <h3>{title}</h3>
      <p>{message}</p>
      <button type="button" className="btn-soft empty-add-btn" onClick={onAdd}>
        <PlusIcon size={17} strokeWidth={2.6} />
        Add a task
      </button>
    </div>
  );
}

import type { PageId } from '../types';
import {
  BarChartIcon,
  BellIcon,
  BookOpenIcon,
  CalendarPlusIcon,
  DashboardIcon,
  HeartIcon,
  LayersIcon,
  ListTodoIcon,
  SettingsIcon,
} from './Icons';
import { LogoMark, MotivationIllustration } from './Illustrations';

export interface SidebarBadges {
  tasks?: number;
  timetables?: number;
  reminders?: number;
}

interface SidebarProps {
  activePage: PageId;
  badges: SidebarBadges;
  onNavigate: (page: PageId) => void;
}

const NAV_ITEMS: Array<{
  page: PageId;
  label: string;
  fullLabel: string;
  icon: typeof DashboardIcon;
  badgeKey?: keyof SidebarBadges;
}> = [
  { page: 'dashboard', label: 'Dashboard', fullLabel: 'Dashboard', icon: DashboardIcon },
  { page: 'tasks', label: 'My Tasks', fullLabel: 'My Tasks', icon: ListTodoIcon, badgeKey: 'tasks' },
  {
    page: 'create',
    label: 'Create Timetable',
    fullLabel: 'Create Timetable',
    icon: CalendarPlusIcon,
  },
  {
    page: 'timetables',
    label: 'My Timetables',
    fullLabel: 'My Timetables',
    icon: LayersIcon,
    badgeKey: 'timetables',
  },
  {
    page: 'reminders',
    label: 'Reminders',
    fullLabel: 'Reminders & Notifications',
    icon: BellIcon,
    badgeKey: 'reminders',
  },
  { page: 'progress', label: 'Progress', fullLabel: 'Progress Tracker', icon: BarChartIcon },
  { page: 'settings', label: 'Settings', fullLabel: 'Settings', icon: SettingsIcon },
];

export function Sidebar({ activePage, badges, onNavigate }: SidebarProps) {
  const mainItems = NAV_ITEMS.slice(0, -1);
  const settingsItem = NAV_ITEMS[NAV_ITEMS.length - 1];

  const renderItem = (item: (typeof NAV_ITEMS)[number], isFooter = false) => {
    const active = activePage === item.page;
    const Icon = item.icon;
    const badge = item.badgeKey ? badges[item.badgeKey] : undefined;
    const badgeText = badge !== undefined && badge > 0 ? String(badge) : null;
    const ariaLabel = badgeText
      ? `${item.fullLabel}, ${badgeText} ${badgeText === '1' ? 'item' : 'items'}`
      : item.fullLabel;

    return (
      <button
        key={item.page}
        type="button"
        className={`${isFooter ? 'settings-link' : 'nav-item'}${active ? ' active' : ''}`}
        aria-label={ariaLabel}
        title={item.fullLabel}
        aria-current={active ? 'page' : undefined}
        onClick={() => onNavigate(item.page)}
      >
        <span className={isFooter ? 'settings-link-icon' : 'nav-icon'} aria-hidden="true">
          <Icon size={isFooter ? 20 : 19} />
        </span>
        <span className="nav-label">{item.label}</span>
        {badgeText && (
          <span className="nav-count" aria-hidden="true">
            {badgeText}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="sidebar" aria-label="TodoPro navigation">
      <div className="brand">
        <LogoMark size={40} />
        <div className="brand-text">
          <span className="brand-name">TodoPro</span>
          <span className="brand-tagline">Plan • Study • Stay On Track</span>
        </div>
      </div>

      <div className="sidebar-scroll">
        <nav className="sidebar-nav" aria-label="Pages">
          {mainItems.map((item) => renderItem(item))}
        </nav>

        <div className="motivation">
          <MotivationIllustration />
          <p className="motivation-text">
            You&apos;ve got this! <HeartIcon size={16} strokeWidth={2.2} />
          </p>
          <p className="motivation-sub">
            <BookOpenIcon size={13} /> Small daily steps beat cramming.
          </p>
        </div>
      </div>

      <div className="sidebar-footer">{renderItem(settingsItem, true)}</div>
    </aside>
  );
}

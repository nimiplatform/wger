import {
  Activity,
  BarChart3,
  BookOpen,
  Dumbbell,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { WeightUnit } from '../wger/types';

export type WgerTab = 'workouts' | 'exercises' | 'progress' | 'session';

export interface TopNavProps {
  readonly activeTab: WgerTab;
  readonly onSelectTab: (tab: WgerTab) => void;
  readonly hasActiveSession: boolean;
  readonly activeSessionLabel?: string;
  readonly unit: WeightUnit;
  readonly onChangeUnit: (unit: WeightUnit) => void;
  readonly isDark: boolean;
  readonly onToggleTheme: () => void;
  readonly onOpenAiCoach: () => void;
}

export function TopNav({
  activeTab,
  onSelectTab,
  hasActiveSession,
  activeSessionLabel,
  unit,
  onChangeUnit,
  isDark,
  onToggleTheme,
  onOpenAiCoach,
}: TopNavProps) {
  const navItems: Array<{
    id: Exclude<WgerTab, 'session'>;
    label: string;
    icon: typeof Dumbbell;
  }> = [
    { id: 'workouts', label: 'Workouts', icon: Dumbbell },
    { id: 'exercises', label: 'Exercises', icon: BookOpen },
    { id: 'progress', label: 'Progress & Body', icon: BarChart3 },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--wger-border)] bg-[var(--wger-surface)]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelectTab('workouts')}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--wger-primary)] text-[var(--wger-on-primary)] shadow-xs">
            <img
              src="./logo.svg"
              alt="wger"
              className="h-7 w-7 object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </span>
          <div className="leading-tight">
            <div className="text-base font-bold tracking-tight text-[var(--wger-text)]">
              wger
            </div>
            <div className="text-[11px] font-medium text-[var(--wger-muted)]">
              Strength &amp; Fitness
            </div>
          </div>
        </button>

        {/* Primary Tabs */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1 rounded-xl bg-[var(--wger-surface-muted)] p-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-tab-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--wger-surface)] text-[var(--wger-primary)] shadow-xs'
                    : 'text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}

          {hasActiveSession && (
            <button
              type="button"
              data-testid="active-session-pill"
              onClick={() => onSelectTab('session')}
              title={activeSessionLabel || 'Resume live workout session'}
              className={`ml-1 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                activeTab === 'session'
                  ? 'bg-[var(--wger-success)] text-white shadow-xs'
                  : 'bg-[var(--wger-success-soft)] text-[var(--wger-success)] hover:opacity-90'
              }`}
            >
              <Activity className="h-4 w-4 animate-pulse" aria-hidden="true" />
              <span>Live Session</span>
            </button>
          )}
        </nav>

        {/* Global Utilities: Unit toggle, Theme toggle, On-demand AI Coach */}
        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Weight unit"
            className="flex items-center rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface-muted)] p-0.5 text-xs font-bold"
          >
            <button
              type="button"
              data-testid="unit-toggle-kg"
              aria-pressed={unit === 'kg'}
              onClick={() => onChangeUnit('kg')}
              className={`rounded-md px-2 py-1 transition-colors ${
                unit === 'kg'
                  ? 'bg-[var(--wger-primary)] text-[var(--wger-on-primary)]'
                  : 'text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
              }`}
            >
              kg
            </button>
            <button
              type="button"
              data-testid="unit-toggle-lb"
              aria-pressed={unit === 'lb'}
              onClick={() => onChangeUnit('lb')}
              className={`rounded-md px-2 py-1 transition-colors ${
                unit === 'lb'
                  ? 'bg-[var(--wger-primary)] text-[var(--wger-on-primary)]'
                  : 'text-[var(--wger-muted)] hover:text-[var(--wger-text)]'
              }`}
            >
              lb
            </button>
          </div>

          <button
            type="button"
            data-testid="theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--wger-border)] bg-[var(--wger-surface)] text-[var(--wger-muted)] transition-colors hover:text-[var(--wger-text)]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            data-testid="open-ai-coach-btn"
            onClick={onOpenAiCoach}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--wger-primary)] px-3 py-1.5 text-sm font-semibold text-[var(--wger-on-primary)] shadow-xs transition-colors hover:bg-[var(--wger-primary-hover)]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>AI Coach</span>
          </button>
        </div>
      </div>
    </header>
  );
}

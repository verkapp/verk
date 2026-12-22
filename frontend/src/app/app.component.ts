import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, OnInit, signal, viewChild } from '@angular/core';

import { endOfToday } from './dates';
import { CalendarComponent } from './calendar/calendar.component';
import { CoachComponent } from './coach/coach.component';
import { OverlayComponent } from './overlay/overlay.component';
import { SearchComponent } from './search/search.component';
import { TimelineComponent } from './timeline/timeline.component';
import { HistoryComponent } from './history/history.component';
import { SettingsComponent } from './settings/settings.component';
import { SidebarComponent } from './sidebar/sidebar.component';
import { TaskDrawerComponent } from './tasks/task-drawer.component';
import { TaskListComponent } from './tasks/task-list.component';
import { Task, ViewName } from './models';
import { Store } from './store';
import { isMacDesktop, onRuntimeEvent } from './api';
import { ContextMenu, SEPARATOR } from './ui/context-menu';
import { ContextMenuComponent } from './ui/context-menu.component';
import { IconComponent, IconName } from './ui/icon.component';
import { ToastComponent } from './ui/toast.component';

interface DrawerState {
  task: Task | null;
  presetDue: number | null;
  presetPlan: { at: number; duration: number } | null;
  key: number;
}

const VIEWS: ViewName[] = ['today', 'all', 'calendar', 'timeline', 'coach', 'history', 'settings'];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    SidebarComponent,
    TaskListComponent,
    CalendarComponent,
    TimelineComponent,
    SearchComponent,
    HistoryComponent,
    CoachComponent,
    SettingsComponent,
    TaskDrawerComponent,
    ToastComponent,
    IconComponent,
    ContextMenuComponent,
    OverlayComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  readonly store = inject(Store);
  readonly contextMenu = inject(ContextMenu);
  readonly contextMenus = computed(() => {
    const state = this.contextMenu.state();
    return state ? [state] : [];
  });
  readonly view = signal<ViewName>('today');
  readonly searchOpen = signal(false);
  readonly drawer = signal<DrawerState | null>(null);
  readonly main = viewChild<ElementRef<HTMLElement>>('main');
  readonly drawerOpen = computed(() => this.drawer() !== null);
  /** Floating « Nouvelle tâche » button, on the views that list tasks. */
  readonly showFab = computed(
    () =>
      !this.store.loading() &&
      !this.store.fatalError() &&
      ['today', 'all', 'calendar', 'timeline', 'history'].includes(this.view()),
  );
  readonly isWideView = computed(() => this.view() === 'calendar' || this.view() === 'timeline');
  readonly showDayPanel = computed(
    () => this.view() === 'today' && this.store.dayPanel() && !this.store.loading() && !this.store.fatalError(),
  );

  /** This webview is the always-on-top « tâche en cours » window. */
  readonly overlayMode = new URLSearchParams(window.location.search).get('overlay') === '1';

  ngOnInit(): void {
    if (this.overlayMode) {
      document.documentElement.classList.add('overlay-window');
      void this.store.initOverlay();
      return;
    }
    // ?view=calendar opens a view directly (handy for the browser preview).
    const requested = new URLSearchParams(window.location.search).get('view') as ViewName | null;
    if (requested && VIEWS.includes(requested)) {
      this.view.set(requested);
    }
    if (isMacDesktop()) {
      document.documentElement.classList.add('mac-titlebar');
    }
    void this.store.init();
    onRuntimeEvent<string>('menu:action', (action) => this.onMenuAction(action));
  }

  /** Actions sent by the native menu bar and the tray icon. */
  private onMenuAction(action: string): void {
    if (action === 'new-task') {
      if (!this.drawer()) {
        this.newTask();
      }
      return;
    }
    if (action.startsWith('open-task:')) {
      this.drawer.set(null);
      // The task may come from another profile: show it where it lives.
      const id = action.slice('open-task:'.length);
      const task = this.store.tasks().find((candidate) => candidate.id === id);
      if (task && task.profileId !== this.store.activeProfileId()) {
        this.store.selectProfile(task.profileId);
      }
      this.openTask(id);
      return;
    }
    if (action === 'refresh') {
      void this.store.refreshNow();
      return;
    }
    const views: Record<string, ViewName> = {
      'view:today': 'today',
      'view:all': 'all',
      'view:calendar': 'calendar',
      'view:timeline': 'timeline',
      'view:coach': 'coach',
      'view:history': 'history',
      'view:settings': 'settings',
    };
    const view = views[action];
    if (view) {
      this.drawer.set(null);
      this.navigate(view);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if (this.overlayMode) {
      return;
    }
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'n' && !this.drawer()) {
      event.preventDefault();
      this.newTask();
    }
    if (mod && event.key.toLowerCase() === 'k' && !this.drawer()) {
      event.preventDefault();
      this.searchOpen.set(true);
    }
  }

  /**
   * Replaces the webview's own menu (Reload, Inspect…). Text fields keep the
   * native one for cut, copy and paste; components with their own menu stop
   * the event before it gets here.
   */
  @HostListener('document:contextmenu', ['$event'])
  onContextMenu(event: MouseEvent): void {
    if (this.overlayMode) {
      event.preventDefault();
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable="true"]')) {
      return;
    }
    const views: { view: ViewName; label: string; icon: IconName; hint: string }[] = [
      { view: 'today', label: 'Aujourd’hui', icon: 'today', hint: '⌘1' },
      { view: 'all', label: 'Toutes les tâches', icon: 'list', hint: '⌘2' },
      { view: 'calendar', label: 'Calendrier', icon: 'calendar', hint: '⌘4' },
      { view: 'timeline', label: 'Chronologie', icon: 'timeline', hint: '⌘5' },
    ];
    this.contextMenu.open(event, [
      { label: 'Nouvelle tâche', icon: 'plus', hint: '⌘N', action: () => this.newTask() },
      { label: 'Rechercher', icon: 'search', hint: '⌘K', action: () => this.searchOpen.set(true) },
      { label: 'Actualiser', icon: 'refresh', hint: '⌘R', action: () => void this.store.refreshNow() },
      SEPARATOR,
      ...views
        .filter((item) => item.view !== this.view())
        .map((item) => ({ label: item.label, icon: item.icon, hint: item.hint, action: () => this.navigate(item.view) })),
      SEPARATOR,
      ...(this.view() === 'today'
        ? [{ label: this.store.dayPanel() ? 'Masquer l’agenda' : 'Afficher l’agenda', icon: 'columns' as IconName, action: () => this.store.toggleDayPanel() }]
        : []),
      { label: 'Réglages', icon: 'settings', hint: '⌘,', action: () => this.navigate('settings') },
    ]);
  }

  navigate(view: ViewName): void {
    if (view === 'coach' && !this.store.coachActive()) {
      return;
    }
    this.view.set(view);
    const element = this.main()?.nativeElement;
    if (element) {
      element.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  openTask(id: string): void {
    const task = this.store.tasks().find((candidate) => candidate.id === id);
    if (!task) {
      return;
    }
    this.searchOpen.set(false);
    this.drawer.set({ task, presetDue: null, presetPlan: null, key: Date.now() });
  }

  /** Opens the drawer for a new task, with a booked slot when it comes from the calendar. */
  newTask(plan: { at: number; duration: number } | null = null): void {
    const presetDue = plan ? null : this.view() === 'today' ? endOfToday() : null;
    this.drawer.set({ task: null, presetDue, presetPlan: plan, key: Date.now() });
  }

  closeDrawer(): void {
    this.drawer.set(null);
  }

  openCoach(): void {
    this.navigate('coach');
  }

  openSettings(): void {
    this.navigate('settings');
  }

  retry(): void {
    window.location.reload();
  }
}

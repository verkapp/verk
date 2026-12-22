import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { CollapsedSections } from '../collapse';
import { addDays, dueOnDay, formatLongDate, formatMinutes, isDueToday, isOverdue, isToday, plannedMinutesOn, sortOpen, startOfDay } from '../dates';
import { Task, TaskFilter } from '../models';
import { Store } from '../store';
import { IconComponent } from '../ui/icon.component';
import { TaskCardComponent } from './task-card.component';
import { TASK_DRAG_TYPE } from '../calendar/calendar-layout';
import { TagFilterComponent } from '../ui/tag-filter.component';

interface TaskGroup {
  key: string;
  label: string;
  tasks: Task[];
}

@Component({
  selector: 'app-task-list',
  standalone: true,
  imports: [IconComponent, TaskCardComponent, NgTemplateOutlet, TagFilterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-list.component.html',
  styleUrl: './task-list.component.css',
})
export class TaskListComponent {
  readonly store = inject(Store);
  readonly sections = new CollapsedSections('verk.sections.tasks');
  readonly mode = input<'today' | 'all'>('today');
  readonly openTask = output<string>();
  readonly newTask = output<void>();
  readonly openCoach = output<void>();
  /** Open tasks booked in today's calendar belong to today, whatever their deadline. */
  private readonly plannedToday = (task: Task) => task.plannedAt !== null && isToday(task.plannedAt);

  readonly quickTitle = signal('');
  readonly filter = signal<TaskFilter>('all');
  readonly bannerDismissed = signal(false);
  readonly draggedId = signal<string | null>(null);
  readonly dragList = signal<string>('');
  readonly dropTarget = signal<{ id: string; after: boolean } | null>(null);

  readonly filters: { id: TaskFilter; label: string }[] = [
    { id: 'all', label: 'Toutes' },
    { id: 'overdue', label: 'En retard' },
    { id: 'today', label: "Aujourd'hui" },
    { id: 'undated', label: 'Sans date' },
  ];

  readonly title = computed(() => (this.mode() === 'today' ? "Aujourd'hui" : 'Toutes les tâches'));
  readonly isTodayMode = computed(() => this.mode() === 'today');

  readonly counts = computed<Record<TaskFilter, number>>(() => {
    const open = this.store.openTasks();
    return {
      all: open.length,
      overdue: open.filter((task) => isOverdue(task)).length,
      today: open.filter((task) => isDueToday(task) && !isOverdue(task)).length,
      undated: open.filter((task) => task.dueAt === null).length,
    };
  });

  readonly todayGroups = computed<TaskGroup[]>(() => {
    const now = Date.now();
    const open = this.store.openTasks().filter((task) => task.startedAt === null);
    const overdue = open.filter((task) => isOverdue(task, now));
    const dueToday = open.filter((task) => !isOverdue(task, now) && (isDueToday(task) || this.plannedToday(task)));
    const upcoming = open.filter(
      (task) =>
        task.dueAt !== null && !isOverdue(task, now) && !isDueToday(task) && !this.plannedToday(task) && task.dueAt > now,
    );
    const undated = open.filter((task) => task.dueAt === null && !this.plannedToday(task));

    return [
      { key: 'overdue', label: 'En retard', tasks: sortOpen(overdue) },
      { key: 'today', label: "Aujourd'hui", tasks: sortOpen(dueToday) },
      { key: 'upcoming', label: 'À venir', tasks: sortOpen(upcoming) },
      { key: 'undated', label: 'Sans date', tasks: sortOpen(undated) },
    ].filter((group) => group.tasks.length > 0);
  });

  /**
   * Today's sections in display order, from « En cours » to « Terminées
   * aujourd’hui ». While a task is dragged, empty sections show up too so it
   * can be dropped into them.
   */
  readonly visibleGroups = computed<TaskGroup[]>(() => {
    const dragging = this.dragUi();
    const groups = this.todayGroups();
    const byKey = new Map(groups.map((group) => [group.key, group]));
    const order: TaskGroup[] = [
      { key: 'in-progress', label: 'En cours', tasks: this.store.startedTasks() },
      byKey.get('overdue') ?? { key: 'overdue', label: 'En retard', tasks: [] },
      byKey.get('today') ?? { key: 'today', label: "Aujourd'hui", tasks: [] },
      byKey.get('upcoming') ?? { key: 'upcoming', label: 'À venir', tasks: [] },
      byKey.get('undated') ?? { key: 'undated', label: 'Sans date', tasks: [] },
      { key: 'done-today', label: 'Terminées aujourd’hui', tasks: this.store.doneTodayTasks() },
    ];
    // An empty « Aujourd’hui » stays hidden: the zone at the top takes those drops.
    return order.filter(
      (group) =>
        group.tasks.length > 0 ||
        (dragging && group.key !== 'overdue' && group.key !== 'today' && this.canDrop(this.dragList(), group.key)),
    );
  });

  dropHint(key: string): string {
    switch (key) {
      case 'in-progress':
        return 'Déposer pour commencer';
      case 'today':
        return 'Déposer pour aujourd’hui';
      case 'upcoming':
        return 'Déposer pour demain';
      case 'undated':
        return 'Déposer pour retirer la date';
      case 'done-today':
        return 'Déposer pour terminer';
      default:
        return 'Déposer ici';
    }
  }

  readonly filteredTasks = computed(() => {
    const open = this.store.openTasks().filter((task) => task.startedAt === null);
    switch (this.filter()) {
      case 'overdue':
        return open.filter((task) => isOverdue(task));
      case 'today':
        return open.filter((task) => isDueToday(task) && !isOverdue(task));
      case 'undated':
        return open.filter((task) => task.dueAt === null);
      default:
        return open;
    }
  });

  readonly showBanner = computed(
    () =>
      this.mode() === 'today' &&
      this.store.coachActive() &&
      !this.bannerDismissed() &&
      this.store.attentionTasks().length > 0,
  );

  readonly bannerTitle = computed(() => {
    const overdue = this.store.stats().overdue;
    return overdue > 0 ? 'Un petit coup de pouce ?' : 'On garde le cap ?';
  });

  readonly bannerText = computed(() => {
    const overdue = this.store.stats().overdue;
    if (overdue > 0) {
      return `${overdue} tâche${overdue > 1 ? 's ont' : ' a'} dépassé l’échéance. Claude peut t’aider à t’y remettre.`;
    }
    return 'Quelques tâches attendent depuis un moment. Un mot du coach peut aider à choisir la prochaine.';
  });

  readonly subtitle = computed(() => {
    const open = this.store.stats().open;
    const done = this.store.doneTasks().length;
    if (this.mode() === 'today') {
      const planned = plannedMinutesOn(this.store.openTasks(), this.store.now());
      const parts = [formatLongDate(this.store.now())];
      parts.push(open === 0 ? 'rien d’ouvert' : `${open} ouverte${open > 1 ? 's' : ''}`);
      if (planned > 0) {
        parts.push(`${formatMinutes(planned)} planifiée${planned >= 120 ? 's' : ''}`);
      }
      return parts.join(' · ');
    }
    return `${open} ouverte${open > 1 ? 's' : ''} · ${done} terminée${done > 1 ? 's' : ''}`;
  });

  readonly emptyTitle = computed(() => {
    if (this.mode() === 'today') {
      return this.store.openTasks().length === 0 ? 'Tout est calme' : 'Rien ici';
    }
    switch (this.filter()) {
      case 'overdue':
        return 'Rien en retard';
      case 'today':
        return 'Rien pour aujourd’hui';
      case 'undated':
        return 'Aucune tâche sans date';
      default:
        return 'Ta liste est vide';
    }
  });

  readonly emptyText = computed(() => {
    if (this.mode() === 'today') {
      return this.store.openTasks().length === 0
        ? 'Rien d’ouvert pour l’instant. Ajoute une tâche, ou savoure le silence.'
        : 'Cette vue est vide, mais ta liste contient encore des choses.';
    }
    switch (this.filter()) {
      case 'overdue':
        return 'Tu es pile à jour. Profite de cet élan.';
      case 'today':
        return 'Aucune échéance aujourd’hui. Tu peux respirer.';
      case 'undated':
        return 'Toutes tes tâches ont une date. C’est très cadré.';
      default:
        return 'Ajoute une première tâche, même toute petite.';
    }
  });

  add(event: Event): void {
    event.preventDefault();
    const title = this.quickTitle().trim();
    if (!title) {
      return;
    }
    this.quickTitle.set('');
    const promise =
      this.mode() === 'today'
        ? this.store.quickAdd(title)
        : this.store.createTask({
            title,
            description: '',
            dueAt: null,
            plannedAt: null,
            duration: 0,
            profileId: this.store.activeProfile()?.id ?? '',
          });
    void promise
      .then((task) => {
        if (task) {
          this.store.notify('Tâche ajoutée.', 'accent');
        }
      })
      .catch(() => undefined);
  }

  toggle(task: Task): void {
    void this.store.setTaskDone(task.id, !task.done).catch(() => undefined);
  }

  toggleStarted(task: Task): void {
    void this.store.setTaskStarted(task.id, task.startedAt === null).catch(() => undefined);
  }

  defer(task: Task): void {
    void this.store.deferTask(task).catch(() => undefined);
  }

  drop(task: Task): void {
    void this.store.setTaskWontDo(task.id).catch(() => undefined);
  }

  setFilter(filter: TaskFilter): void {
    this.filter.set(filter);
  }

  /* --------------------- réordonnancement et sections --------------------- */

  /** Section under the pointer while a task is dragged over another one. */
  readonly dropGroup = signal<string | null>(null);
  /**
   * Shows the drop zones (top zone, empty sections). Turned on a moment after
   * dragstart: WebKit cancels a drag whose page changes layout during
   * dragstart itself.
   */
  readonly dragUi = signal(false);
  private dragUiTimer: ReturnType<typeof setTimeout> | null = null;

  private cardFrom(event: Event): HTMLElement | null {
    const target = event.target as HTMLElement | null;
    return (target?.closest?.('.task-card[data-task-id]') as HTMLElement | null) ?? null;
  }

  /** Whether the dragged task (from `from`) may land in section `to`. */
  canDrop(from: string, to: string): boolean {
    if (from === to) {
      // Finished tasks keep their completion order.
      return to !== 'done-today' && to !== 'in-progress';
    }
    // Lateness is a state, not a place a task can be put in.
    return to !== 'overdue' && to !== 'filtered' && from !== 'filtered';
  }

  /** Shows the « drop here for today » zone at the top while a task from another section is dragged. */
  readonly showTopZone = computed(() => {
    const from = this.dragList();
    return this.isTodayMode() && this.dragUi() && from !== 'today';
  });

  onDragStart(event: DragEvent, listKey: string): void {
    const id = this.cardFrom(event)?.dataset['taskId'];
    if (!id) {
      event.preventDefault();
      return;
    }
    this.draggedId.set(id);
    this.dragList.set(listKey);
    this.dropTarget.set(null);
    this.dropGroup.set(null);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
      // Lets the day calendar next to the list book a slot for the task.
      event.dataTransfer.setData(TASK_DRAG_TYPE, id);
    }
    this.store.draggedTaskId.set(id);
    this.dragUiTimer = setTimeout(() => this.dragUi.set(true), 60);
  }

  onDragOver(event: DragEvent, listKey: string): void {
    const from = this.dragList();
    if (!this.draggedId() || !this.canDrop(from, listKey)) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    this.dropGroup.set(from === listKey ? null : listKey);
    const card = this.cardFrom(event);
    const id = card?.dataset['taskId'];
    if (!card || !id || id === this.draggedId() || listKey === 'done-today' || listKey === 'in-progress') {
      this.dropTarget.set(null);
      return;
    }
    const rect = card.getBoundingClientRect();
    this.dropTarget.set({ id, after: event.clientY > rect.top + rect.height / 2 });
  }

  onDrop(event: DragEvent, listKey: string): void {
    const from = this.dragList();
    const dragged = this.draggedId();
    if (!dragged || !this.canDrop(from, listKey)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const target = this.dropTarget();
    this.resetDrag();
    const task = this.store.tasks().find((candidate) => candidate.id === dragged);
    if (!task) {
      return;
    }
    if (from === listKey) {
      this.place(dragged, target);
      return;
    }
    void this.moveTo(task, listKey).then((moved) => {
      if (moved) {
        this.place(dragged, target);
      }
    });
  }

  onDragEnd(): void {
    this.resetDrag();
  }

  /** Puts a task before or after another one in the manual order. */
  private place(id: string, target: { id: string; after: boolean } | null): void {
    if (!target || target.id === id) {
      return;
    }
    const ids = this.store
      .openTasks()
      .map((task) => task.id)
      .filter((candidate) => candidate !== id);
    const index = ids.indexOf(target.id);
    if (index < 0 || !this.store.openTasks().some((task) => task.id === id)) {
      return;
    }
    ids.splice(index + (target.after ? 1 : 0), 0, id);
    void this.store.reorderTasks(ids).catch(() => undefined);
  }

  /** Gives a task what it needs to belong to a section of the Today view. */
  private async moveTo(task: Task, section: string): Promise<boolean> {
    const store = this.store;
    const today = startOfDay(Date.now());
    const plannedToday = this.plannedToday(task);
    try {
      if (section === 'done-today') {
        await store.setTaskDone(task.id, true);
        return true;
      }
      if (task.done) {
        await store.setTaskDone(task.id, false);
      }
      if (section === 'in-progress') {
        await store.setTaskStarted(task.id, true);
        return true;
      }
      if (task.startedAt !== null) {
        await store.setTaskStarted(task.id, false);
      }
      const label: Record<string, string> = {
        today: 'aujourd’hui',
        upcoming: 'demain',
        undated: 'sans date',
      };
      if (section === 'today') {
        if (!isDueToday(task) && !plannedToday) {
          await store.patchTask(task, { dueAt: dueOnDay(task, today) });
        }
      } else if (section === 'upcoming') {
        // A slot booked today would keep the task in today's list.
        await store.patchTask(task, {
          dueAt: dueOnDay(task, addDays(today, 1)),
          plannedAt: plannedToday ? null : task.plannedAt,
        });
      } else if (section === 'undated') {
        await store.patchTask(task, { dueAt: null, plannedAt: plannedToday ? null : task.plannedAt });
      } else {
        return false;
      }
      if (label[section]) {
        store.notify(`Tâche déplacée : ${label[section]}.`, 'default');
      }
      return true;
    } catch {
      return false;
    }
  }

  dropPositionFor(id: string): 'before' | 'after' | null {
    const target = this.dropTarget();
    if (!target || target.id !== id) {
      return null;
    }
    return target.after ? 'after' : 'before';
  }

  private resetDrag(): void {
    if (this.dragUiTimer) {
      clearTimeout(this.dragUiTimer);
      this.dragUiTimer = null;
    }
    this.dragUi.set(false);
    this.store.draggedTaskId.set(null);
    this.draggedId.set(null);
    this.dragList.set('');
    this.dropTarget.set(null);
    this.dropGroup.set(null);
  }
}

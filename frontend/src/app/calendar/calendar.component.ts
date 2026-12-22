import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  addDays,
  capitalize,
  dueMeta,
  formatMinutes,
  formatTime,
  hasSpecificTime,
  isOverdue,
  isSameDay,
  minutesOfDay,
  plannedMinutesOn,
  slotMinutes,
  startOfDay,
  startOfWeek,
} from '../dates';
import { Task } from '../models';
import { Store } from '../store';
import { TaskMenu } from '../tasks/task-menu';
import { ContextMenu, SEPARATOR } from '../ui/context-menu';
import { IconComponent } from '../ui/icon.component';
import { SNAP, TASK_DRAG_TYPE, clamp, layoutDay, snap } from './calendar-layout';
import { TagFilterComponent } from '../ui/tag-filter.component';
import { TaskTagsComponent } from '../ui/task-tags.component';

type CalendarMode = 'day' | 'week';

interface DayColumn {
  date: Date;
  key: string;
  isToday: boolean;
  isWeekend: boolean;
  weekday: string;
  dayNumber: number;
  planned: number;
  load: string;
}

interface PlacedEvent {
  task: Task;
  start: number;
  end: number;
  col: number;
  cols: number;
  tone: 'default' | 'overdue' | 'done' | 'running';
  timeLabel: string;
}

interface AllDayItem {
  task: Task;
  label: string;
  tone: 'default' | 'overdue' | 'today';
}

/** A pointer gesture on the grid: moving or resizing an event, or drawing a new one. */
interface Gesture {
  kind: 'move' | 'resize' | 'create';
  task: Task | null;
  pointerId: number;
  startX: number;
  startY: number;
  /** Minute under the pointer when the gesture began (create) or the event's start (move). */
  originStart: number;
  originDuration: number;
  originDay: number;
  grabOffset: number;
  moved: boolean;
}

/** What the grid shows while a gesture or a list drag is in progress. */
interface Ghost {
  taskId: string | null;
  day: number;
  start: number;
  duration: number;
  title: string;
}

const weekdayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
const dayTitleFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [IconComponent, TagFilterComponent, TaskTagsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendar.component.html',
  styleUrl: './calendar.component.css',
})
export class CalendarComponent implements AfterViewInit, OnDestroy {
  readonly store = inject(Store);
  private readonly taskMenu = inject(TaskMenu);
  private readonly menu = inject(ContextMenu);

  /** Narrow day agenda shown next to the Today list. */
  readonly compact = input(false);
  readonly openTask = output<string>();
  readonly createAt = output<{ at: number; duration: number }>();
  readonly newTask = output<void>();
  readonly closePanel = output<void>();

  readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  readonly storedMode = signal<CalendarMode>(readMode());
  readonly mode = computed<CalendarMode>(() => (this.compact() ? 'day' : this.storedMode()));
  readonly anchor = signal(startOfDay(Date.now()));
  readonly hourHeight = computed(() => (this.compact() ? 44 : 48));
  readonly hours = Array.from({ length: 24 }, (_, hour) => hour);

  readonly gesture = signal<Gesture | null>(null);
  readonly ghost = signal<Ghost | null>(null);
  readonly dropDay = signal<number | null>(null);

  readonly days = computed<DayColumn[]>(() => {
    const now = this.store.now();
    const first = this.mode() === 'week' ? startOfWeek(this.anchor()) : this.anchor();
    const count = this.mode() === 'week' ? 7 : 1;
    const open = this.store.openTasks();
    return Array.from({ length: count }, (_, index) => {
      const date = addDays(first, index);
      return {
        date,
        key: date.toDateString(),
        isToday: isSameDay(date, now),
        isWeekend: date.getDay() === 0 || date.getDay() === 6,
        weekday: capitalize(weekdayFmt.format(date).replace('.', '')),
        dayNumber: date.getDate(),
        planned: plannedMinutesOn(open, date),
        load: formatMinutes(plannedMinutesOn(open, date)),
      };
    });
  });

  readonly title = computed(() => {
    const days = this.days();
    if (this.mode() === 'day') {
      const date = days[0].date;
      if (days[0].isToday) {
        return 'Aujourd’hui';
      }
      return capitalize(dayTitleFmt.format(date));
    }
    return capitalize(monthFmt.format(days[3].date));
  });

  readonly subtitle = computed(() => {
    const days = this.days();
    if (this.mode() === 'day') {
      const planned = days[0].planned;
      const date = days[0].isToday ? capitalize(dayTitleFmt.format(days[0].date)) : '';
      const parts = [date, planned > 0 ? `${formatMinutes(planned)} planifiée${planned >= 120 ? 's' : ''}` : 'rien de planifié'];
      return parts.filter(Boolean).join(' · ');
    }
    const first = days[0].date;
    const last = days[days.length - 1].date;
    const total = days.reduce((sum, day) => sum + day.planned, 0);
    const range = `${shortFmt.format(first)} – ${shortFmt.format(last)}`;
    return total > 0 ? `${range} · ${formatMinutes(total)} planifiées` : range;
  });

  /** Timed events per day, laid out side by side when they overlap. */
  readonly events = computed<PlacedEvent[][]>(() => {
    const now = this.store.now();
    const gesture = this.gesture();
    const movingId = gesture?.moved ? gesture.task?.id : null;
    const tasks = this.store.scopedTasks().filter((task) => task.plannedAt !== null && !(task.done && task.wontDo));
    return this.days().map((day) => {
      const own = tasks.filter((task) => isSameDay(task.plannedAt as number, day.date) && task.id !== movingId);
      const placed = layoutDay(
        own.map((task) => {
          const start = minutesOfDay(task.plannedAt as number);
          return { id: task.id, start, end: Math.min(24 * 60, start + slotMinutes(task)) };
        }),
      );
      return placed.map((slot) => {
        const task = own.find((candidate) => candidate.id === slot.id) as Task;
        return {
          task,
          start: slot.start,
          end: Math.max(slot.end, slot.start + SNAP),
          col: slot.col,
          cols: slot.cols,
          tone: task.done
            ? 'done'
            : task.startedAt !== null
              ? 'running'
              : isOverdue(task, now)
                ? 'overdue'
                : 'default',
          timeLabel: `${formatTime(task.plannedAt as number)} – ${formatTime((task.plannedAt as number) + slotMinutes(task) * 60_000)}`,
        } satisfies PlacedEvent;
      });
    });
  });

  /** Open tasks with a deadline on the day but no slot yet (overdue ones show on today). */
  readonly allDay = computed<AllDayItem[][]>(() => {
    const now = this.store.now();
    const open = this.store.openTasks().filter((task) => task.plannedAt === null);
    return this.days().map((day) =>
      open
        .filter((task) => {
          if (task.dueAt === null) {
            return false;
          }
          if (day.isToday && isOverdue(task, now)) {
            return true;
          }
          return isSameDay(task.dueAt, day.date) && !isOverdue(task, now);
        })
        .map((task) => {
          const meta = dueMeta(task, now);
          const overdue = isOverdue(task, now);
          return {
            task,
            label: overdue ? (meta?.label ?? 'En retard') : hasSpecificTime(task.dueAt as number) ? formatTime(task.dueAt as number) : '',
            tone: overdue ? 'overdue' : day.isToday ? 'today' : 'default',
          } satisfies AllDayItem;
        }),
    );
  });

  readonly hasAllDay = computed(() => this.allDay().some((items) => items.length > 0));

  readonly nowTop = computed(() => minutesOfDay(this.store.now()));
  readonly todayIndex = computed(() => this.days().findIndex((day) => day.isToday));

  private readonly onMove = (event: PointerEvent) => this.pointerMove(event);
  private readonly onUp = (event: PointerEvent) => this.pointerUp(event);

  ngAfterViewInit(): void {
    this.scrollToMorning();
  }

  ngOnDestroy(): void {
    this.detach();
  }

  /* ------------------------------- navigation ------------------------------ */

  setMode(mode: CalendarMode): void {
    this.storedMode.set(mode);
    try {
      localStorage.setItem('verk.calendar.mode', mode);
    } catch {
      // ignore storage restrictions
    }
  }

  step(direction: -1 | 1): void {
    this.anchor.update((date) => addDays(date, direction * (this.mode() === 'week' ? 7 : 1)));
  }

  goToday(): void {
    this.anchor.set(startOfDay(Date.now()));
    this.scrollToMorning();
  }

  openDay(day: DayColumn): void {
    if (this.compact()) {
      return;
    }
    this.anchor.set(startOfDay(day.date));
    this.setMode('day');
  }

  private scrollToMorning(): void {
    setTimeout(() => {
      const element = this.scroller()?.nativeElement;
      if (!element) {
        return;
      }
      const hasToday = this.todayIndex() >= 0;
      const minutes = hasToday ? Math.max(7 * 60, this.nowTop() - 90) : 8 * 60;
      element.scrollTop = Math.max(0, (Math.min(minutes, 17 * 60) / 60) * this.hourHeight() - 8);
    });
  }

  /* ------------------------------- geometry -------------------------------- */

  top(minutes: number): number {
    return (minutes / 60) * this.hourHeight();
  }

  height(start: number, end: number): number {
    return Math.max(((end - start) / 60) * this.hourHeight() - 2, 14);
  }

  hourLabel(hour: number): string {
    return `${String(hour).padStart(2, '0')}:00`;
  }

  minuteLabel(minutes: number): string {
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }

  private columns(): HTMLElement[] {
    const root = this.scroller()?.nativeElement;
    return root ? Array.from(root.querySelectorAll<HTMLElement>('.day-col')) : [];
  }

  /** Day index and minute (unsnapped) under a viewport point. */
  private pointAt(clientX: number, clientY: number): { day: number; minutes: number } | null {
    const columns = this.columns();
    if (columns.length === 0) {
      return null;
    }
    let day = columns.findIndex((column) => {
      const rect = column.getBoundingClientRect();
      return clientX >= rect.left && clientX < rect.right;
    });
    if (day < 0) {
      day = clientX < columns[0].getBoundingClientRect().left ? 0 : columns.length - 1;
    }
    const rect = columns[day].getBoundingClientRect();
    return { day, minutes: ((clientY - rect.top) / this.hourHeight()) * 60 };
  }

  private timestamp(day: number, minutes: number): number {
    const date = this.days()[day].date;
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, minutes, 0, 0).getTime();
  }

  /* -------------------------------- gestures ------------------------------- */

  onEventPointerDown(event: PointerEvent, placed: PlacedEvent, dayIndex: number, kind: 'move' | 'resize'): void {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const point = this.pointAt(event.clientX, event.clientY);
    this.begin({
      kind,
      task: placed.task,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originStart: placed.start,
      originDuration: slotMinutes(placed.task),
      originDay: dayIndex,
      grabOffset: point ? point.minutes - placed.start : 0,
      moved: false,
    });
  }

  onColumnPointerDown(event: PointerEvent, dayIndex: number): void {
    if (event.button !== 0) {
      return;
    }
    const point = this.pointAt(event.clientX, event.clientY);
    if (!point) {
      return;
    }
    event.preventDefault();
    const start = clamp(Math.floor(point.minutes / SNAP) * SNAP, 0, 24 * 60 - SNAP);
    this.begin({
      kind: 'create',
      task: null,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originStart: start,
      originDuration: 60,
      originDay: dayIndex,
      grabOffset: 0,
      moved: false,
    });
  }

  private begin(gesture: Gesture): void {
    this.gesture.set(gesture);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  private detach(): void {
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
  }

  private pointerMove(event: PointerEvent): void {
    const gesture = this.gesture();
    if (!gesture || event.pointerId !== gesture.pointerId) {
      return;
    }
    if (!gesture.moved && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < 4) {
      return;
    }
    if (!gesture.moved) {
      this.gesture.set({ ...gesture, moved: true });
    }
    const point = this.pointAt(event.clientX, event.clientY);
    if (!point) {
      return;
    }
    const title = gesture.task?.title ?? 'Nouvelle tâche';
    const taskId = gesture.task?.id ?? null;
    const scroller = this.scroller()?.nativeElement;
    if (gesture.kind === 'move' && scroller && event.clientY < scroller.getBoundingClientRect().top) {
      // Above the grid: dropping here takes the task out of the calendar.
      this.ghost.set(null);
      this.dropDay.set(point.day);
      return;
    }
    this.dropDay.set(null);
    if (gesture.kind === 'move') {
      const duration = gesture.originDuration;
      const start = clamp(snap(point.minutes - gesture.grabOffset), 0, 24 * 60 - Math.min(duration, 24 * 60 - SNAP));
      this.ghost.set({ taskId, day: point.day, start, duration, title });
    } else if (gesture.kind === 'resize') {
      const end = clamp(snap(point.minutes), gesture.originStart + SNAP, 24 * 60);
      this.ghost.set({ taskId, day: gesture.originDay, start: gesture.originStart, duration: end - gesture.originStart, title });
    } else {
      const here = clamp(snap(point.minutes), 0, 24 * 60);
      const start = Math.min(gesture.originStart, here);
      const end = Math.max(gesture.originStart + SNAP, here);
      this.ghost.set({ taskId: null, day: gesture.originDay, start, duration: end - start, title });
    }
  }

  private pointerUp(event: PointerEvent): void {
    const gesture = this.gesture();
    if (!gesture || event.pointerId !== gesture.pointerId) {
      return;
    }
    this.detach();
    const ghost = this.ghost();
    const unplan = this.dropDay() !== null;
    this.gesture.set(null);
    this.ghost.set(null);
    this.dropDay.set(null);

    if (event.type === 'pointercancel') {
      return;
    }
    if (unplan && gesture.kind === 'move' && gesture.task) {
      void this.store.planTask(gesture.task, null);
      return;
    }
    if (!gesture.moved) {
      if (gesture.task) {
        this.openTask.emit(gesture.task.id);
      } else {
        this.createAt.emit({ at: this.timestamp(gesture.originDay, gesture.originStart), duration: 60 });
      }
      return;
    }
    if (!ghost) {
      return;
    }
    const at = this.timestamp(ghost.day, ghost.start);
    if (gesture.task) {
      if (at !== gesture.task.plannedAt || ghost.duration !== slotMinutes(gesture.task)) {
        void this.store.planTask(gesture.task, at, ghost.duration);
      }
    } else {
      this.createAt.emit({ at, duration: Math.max(ghost.duration, SNAP) });
    }
  }

  /* ------------------------------ right click ------------------------------ */

  onTaskMenu(event: MouseEvent, task: Task): void {
    this.taskMenu.open(event, task, (id) => this.openTask.emit(id));
  }

  /** Right click on an empty slot: create a task there, or move around. */
  onColumnMenu(event: MouseEvent, dayIndex: number): void {
    const point = this.pointAt(event.clientX, event.clientY);
    if (!point) {
      return;
    }
    const start = clamp(Math.floor(point.minutes / SNAP) * SNAP, 0, 24 * 60 - SNAP);
    const at = this.timestamp(dayIndex, start);
    const day = this.days()[dayIndex];
    this.menu.open(event, [
      {
        label: 'Nouvelle tâche ici',
        icon: 'plus',
        hint: this.minuteLabel(start),
        action: () => this.createAt.emit({ at, duration: 60 }),
      },
      {
        label: 'Nouvelle tâche de 30 min',
        icon: 'plus',
        action: () => this.createAt.emit({ at, duration: 30 }),
      },
      SEPARATOR,
      { label: 'Aujourd’hui', icon: 'dot', disabled: this.todayIndex() >= 0 && this.mode() === 'day', action: () => this.goToday() },
      ...(this.compact()
        ? []
        : [
            this.mode() === 'week'
              ? { label: `Voir le ${day.weekday.toLowerCase()} ${day.dayNumber}`, icon: 'today' as const, action: () => this.openDay(day) }
              : { label: 'Voir la semaine', icon: 'calendar' as const, action: () => this.setMode('week') },
          ]),
    ]);
  }

  /* ------------------------- drag from a task list ------------------------- */

  private draggedTask(event: DragEvent): Task | null {
    const id =
      this.store.draggedTaskId() || event.dataTransfer?.getData(TASK_DRAG_TYPE) || event.dataTransfer?.getData('text/plain');
    return id ? (this.store.tasks().find((task) => task.id === id) ?? null) : null;
  }

  private carriesTask(event: DragEvent): boolean {
    return this.store.draggedTaskId() !== null || Array.from(event.dataTransfer?.types ?? []).includes(TASK_DRAG_TYPE);
  }

  onGridDragOver(event: DragEvent, dayIndex: number): void {
    if (!this.carriesTask(event)) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    const point = this.pointAt(event.clientX, event.clientY);
    if (!point) {
      return;
    }
    const start = clamp(snap(point.minutes - 15), 0, 23 * 60);
    this.ghost.set({ taskId: null, day: dayIndex, start, duration: 60, title: 'Planifier ici' });
  }

  onGridDragLeave(event: DragEvent): void {
    const related = event.relatedTarget as Node | null;
    const root = this.scroller()?.nativeElement;
    if (!related || !root?.contains(related)) {
      this.ghost.set(null);
    }
  }

  onGridDrop(event: DragEvent): void {
    if (!this.carriesTask(event)) {
      return;
    }
    event.preventDefault();
    const ghost = this.ghost();
    this.ghost.set(null);
    const task = this.draggedTask(event);
    this.store.draggedTaskId.set(null);
    if (!task || !ghost) {
      return;
    }
    void this.store.planTask(task, this.timestamp(ghost.day, ghost.start), task.duration);
  }

  onChipDragStart(event: DragEvent, task: Task): void {
    this.store.draggedTaskId.set(task.id);
    event.dataTransfer?.setData(TASK_DRAG_TYPE, task.id);
    event.dataTransfer?.setData('text/plain', task.id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  /** Dropping a timed event (or a list task) on the all-day row removes its slot. */
  onAllDayDragOver(event: DragEvent, dayIndex: number): void {
    if (!this.carriesTask(event)) {
      return;
    }
    event.preventDefault();
    this.dropDay.set(dayIndex);
  }

  onAllDayDrop(event: DragEvent): void {
    this.dropDay.set(null);
    if (!this.carriesTask(event)) {
      return;
    }
    event.preventDefault();
    const task = this.draggedTask(event);
    if (task && task.plannedAt !== null) {
      void this.store.planTask(task, null);
    }
  }
}

function readMode(): CalendarMode {
  try {
    return localStorage.getItem('verk.calendar.mode') === 'day' ? 'day' : 'week';
  } catch {
    return 'week';
  }
}

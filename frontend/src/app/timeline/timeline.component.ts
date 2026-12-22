import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { CollapsedSections } from '../collapse';
import {
  addDays,
  capitalize,
  daysBetween,
  endOfDay,
  formatShortDate,
  formatTime,
  hasSpecificTime,
  isOverdue,
  relativeDue,
  startOfDay,
  startOfWeek,
  subtaskProgress,
} from '../dates';
import { Profile, Task } from '../models';
import { Store } from '../store';
import { TaskMenu } from '../tasks/task-menu';
import { IconComponent } from '../ui/icon.component';
import { TagFilterComponent } from '../ui/tag-filter.component';

type Scale = 'week' | 'month' | 'quarter' | 'year';

interface ScaleSpec {
  id: Scale;
  short: string;
  label: string;
  /** Width of one day, in px. */
  day: number;
}

const SCALES: ScaleSpec[] = [
  { id: 'week', short: 'S', label: 'Semaine', day: 112 },
  { id: 'month', short: 'M', label: 'Mois', day: 34 },
  { id: 'quarter', short: 'T', label: 'Trimestre', day: 11 },
  { id: 'year', short: 'A', label: 'Année', day: 3.4 },
];

/** Width of the sticky list on the left, in px. */
const LEFT = 300;

interface Tick {
  x: number;
  label: string;
  strong: boolean;
}

interface Band {
  x: number;
  width: number;
  label: string;
}

interface Bar {
  task: Task;
  x: number;
  width: number;
  /** Dashed tail from the missed deadline to today. */
  lateX: number | null;
  lateWidth: number;
  planX: number | null;
  progress: number;
  tone: 'default' | 'overdue' | 'soon' | 'done' | 'running';
  due: string | null;
  dueTone: 'danger' | 'warn' | 'muted';
  tooltip: string;
}

interface Group {
  profile: Profile;
  bars: Bar[];
  undated: number;
}

interface Resize {
  task: Task;
  pointerId: number;
  startX: number;
  originDue: number;
  moved: boolean;
}

const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const monthLongFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const weekdayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' });

@Component({
  selector: 'app-timeline',
  standalone: true,
  imports: [IconComponent, TagFilterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './timeline.component.html',
  styleUrl: './timeline.component.css',
})
export class TimelineComponent implements AfterViewInit, OnDestroy {
  readonly store = inject(Store);
  private readonly taskMenu = inject(TaskMenu);
  readonly openTask = output<string>();
  readonly newTask = output<void>();

  readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  readonly sections = new CollapsedSections('verk.sections.timeline');
  readonly scales = SCALES;
  readonly left = LEFT;

  readonly scale = signal<Scale>(readScale());
  readonly anchor = signal(startOfDay(Date.now()));
  readonly showDone = signal(readShowDone());
  readonly resize = signal<Resize | null>(null);
  /** Deadline shown while its bar end is being dragged. */
  readonly previewDue = signal<number | null>(null);

  readonly spec = computed(() => SCALES.find((item) => item.id === this.scale()) as ScaleSpec);

  /** First and last day drawn, around the anchor. */
  readonly range = computed(() => {
    const anchor = this.anchor();
    const year = anchor.getFullYear();
    const month = anchor.getMonth();
    switch (this.scale()) {
      case 'week': {
        const start = addDays(startOfWeek(anchor), -7);
        return { start, end: addDays(start, 35) };
      }
      case 'month':
        return { start: new Date(year, month - 1, 1), end: new Date(year, month + 3, 1) };
      case 'quarter': {
        const quarter = Math.floor(month / 3) * 3;
        return { start: new Date(year, quarter - 3, 1), end: new Date(year, quarter + 9, 1) };
      }
      default:
        return { start: new Date(year, month - 4, 1), end: new Date(year, month + 14, 1) };
    }
  });

  readonly totalDays = computed(() => daysBetween(this.range().start, this.range().end));
  readonly trackWidth = computed(() => Math.round(this.totalDays() * this.spec().day));

  readonly bands = computed<Band[]>(() => {
    const { start, end } = this.range();
    const out: Band[] = [];
    let cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor < end) {
      const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      const from = cursor < start ? start : cursor;
      const to = next > end ? end : next;
      const x = this.x(from);
      const label =
        this.scale() === 'year'
          ? cursor.getMonth() === 0
            ? String(cursor.getFullYear())
            : capitalize(monthFmt.format(cursor).replace('.', ''))
          : capitalize(monthLongFmt.format(cursor));
      out.push({ x, width: this.x(to) - x, label });
      cursor = next;
    }
    return out;
  });

  readonly ticks = computed<Tick[]>(() => {
    const { start } = this.range();
    const days = this.totalDays();
    const out: Tick[] = [];
    for (let index = 0; index < days; index++) {
      const date = addDays(start, index);
      const monday = date.getDay() === 1;
      switch (this.scale()) {
        case 'week':
          out.push({ x: this.x(date), label: weekdayFmt.format(date).replace('.', ''), strong: monday });
          break;
        case 'month':
          out.push({ x: this.x(date), label: String(date.getDate()), strong: monday });
          break;
        case 'quarter':
          if (monday) {
            out.push({ x: this.x(date), label: String(date.getDate()), strong: date.getDate() <= 7 });
          }
          break;
        default:
          if (date.getDate() === 1) {
            out.push({ x: this.x(date), label: '', strong: date.getMonth() === 0 });
          }
      }
    }
    return out;
  });

  readonly weekendShades = computed(() => {
    if (this.scale() !== 'week' && this.scale() !== 'month') {
      return [];
    }
    const { start } = this.range();
    const out: number[] = [];
    for (let index = 0; index < this.totalDays(); index++) {
      const date = addDays(start, index);
      if (date.getDay() === 6) {
        out.push(this.x(date));
      }
    }
    return out;
  });

  readonly todayX = computed(() => this.x(this.store.now()));

  readonly groups = computed<Group[]>(() => {
    const now = this.store.now();
    const { end } = this.range();
    const showDone = this.showDone();
    const resize = this.resize();
    const preview = this.previewDue();
    const tag = this.store.tagFilter();
    const tasks = tag ? this.store.tasks().filter((task) => task.tags.includes(tag)) : this.store.tasks();
    const active = this.store.activeProfile()?.id;
    const profiles = [...this.store.profiles()].sort((a, b) => (a.id === active ? -1 : b.id === active ? 1 : 0));

    return profiles
      .map((profile) => {
        const own = tasks.filter((task) => task.profileId === profile.id);
        const bars: Bar[] = [];
        let undated = 0;
        for (const original of own) {
          if (original.done && (!showDone || original.wontDo)) {
            continue;
          }
          const task =
            resize?.task.id === original.id && preview !== null ? { ...original, dueAt: preview } : original;
          if (!task.done && task.dueAt === null && task.plannedAt === null) {
            undated++;
            continue;
          }
          const bar = this.bar(task, now);
          if (!bar) {
            continue;
          }
          const barEnd = bar.x + bar.width + (bar.lateWidth ?? 0);
          if (barEnd < 0 || bar.x > this.x(end)) {
            continue;
          }
          bars.push(bar);
        }
        bars.sort((a, b) => a.x - b.x || a.width - b.width);
        return { profile, bars, undated };
      })
      .filter((group) => group.bars.length > 0 || group.undated > 0);
  });

  readonly dated = computed(() => this.groups().reduce((sum, group) => sum + group.bars.length, 0));

  readonly subtitle = computed(() => {
    const count = this.dated();
    const range = this.range();
    const label = `${formatShortDate(range.start.getTime())} – ${formatShortDate(addDays(range.end, -1).getTime())}`;
    return `${count} tâche${count > 1 ? 's' : ''} datée${count > 1 ? 's' : ''} · ${label}`;
  });

  private readonly onMove = (event: PointerEvent) => this.pointerMove(event);
  private readonly onUp = (event: PointerEvent) => this.pointerUp(event);

  ngAfterViewInit(): void {
    this.scrollToToday(false);
  }

  ngOnDestroy(): void {
    this.detach();
  }

  /** Horizontal position of a date in the track, in px (DST-safe). */
  x(value: number | Date): number {
    const date = new Date(value);
    const day = daysBetween(this.range().start, date);
    const fraction = (date.getHours() * 60 + date.getMinutes()) / (24 * 60);
    return (day + fraction) * this.spec().day;
  }

  private bar(task: Task, now: number): Bar | null {
    const startMs = Math.min(task.createdAt, task.plannedAt ?? Infinity);
    let endMs: number;
    if (task.done) {
      endMs = task.completedAt ?? task.dueAt ?? task.createdAt;
    } else {
      endMs = task.dueAt ?? task.plannedAt ?? now;
    }
    const from = startOfDay(Math.min(startMs, endMs));
    const to = endOfDay(endMs);
    const x = this.x(from);
    const width = Math.max(this.x(to) - x, this.spec().day * 0.9, 26);

    const overdue = isOverdue(task, now);
    let lateX: number | null = null;
    let lateWidth = 0;
    if (overdue) {
      lateX = x + width;
      lateWidth = Math.max(0, this.x(now) - lateX);
    }
    const daysLeft = task.dueAt !== null ? daysBetween(now, task.dueAt) : null;
    const tone: Bar['tone'] = task.done
      ? 'done'
      : task.startedAt !== null
        ? 'running'
        : overdue
          ? 'overdue'
          : daysLeft !== null && daysLeft <= 2
            ? 'soon'
            : 'default';
    const dueTone: Bar['dueTone'] = overdue ? 'danger' : daysLeft !== null && daysLeft <= 7 ? 'warn' : 'muted';
    const parts = [task.title];
    if (task.dueAt !== null) {
      parts.push(`Échéance : ${formatShortDate(task.dueAt)}${hasSpecificTime(task.dueAt) ? ` à ${formatTime(task.dueAt)}` : ''}`);
    }
    if (task.plannedAt !== null) {
      parts.push(`Créneau : ${formatShortDate(task.plannedAt)} à ${formatTime(task.plannedAt)}`);
    }
    parts.push(`Créée le ${formatShortDate(task.createdAt)}`);

    return {
      task,
      x,
      width,
      lateX,
      lateWidth,
      planX: task.plannedAt !== null ? this.x(task.plannedAt) - x : null,
      progress: subtaskProgress(task),
      tone,
      due: task.done ? null : task.dueAt !== null ? relativeDue(task.dueAt, now) : null,
      dueTone,
      tooltip: parts.join('\n'),
    };
  }

  /** SVG arc for the subtask progress ring (radius 5.5). */
  ring(progress: number): string {
    const circumference = 2 * Math.PI * 5.5;
    return `${(progress / 100) * circumference} ${circumference}`;
  }

  /* ------------------------------- navigation ------------------------------ */

  setScale(scale: Scale): void {
    this.scale.set(scale);
    try {
      localStorage.setItem('verk.timeline.scale', scale);
    } catch {
      // ignore storage restrictions
    }
    this.scrollToToday(false);
  }

  step(direction: -1 | 1): void {
    const anchor = this.anchor();
    const months = { week: 0, month: 1, quarter: 3, year: 12 }[this.scale()];
    const next =
      months === 0
        ? addDays(anchor, direction * 7)
        : new Date(anchor.getFullYear(), anchor.getMonth() + direction * months, Math.min(anchor.getDate(), 28));
    this.anchor.set(next);
    this.scrollTo(next, true);
  }

  goToday(): void {
    this.anchor.set(startOfDay(Date.now()));
    this.scrollToToday(true);
  }

  toggleDone(): void {
    const next = !this.showDone();
    this.showDone.set(next);
    try {
      localStorage.setItem('verk.timeline.done', next ? '1' : '0');
    } catch {
      // ignore storage restrictions
    }
  }

  private scrollToToday(smooth: boolean): void {
    this.scrollTo(new Date(), smooth);
  }

  private scrollTo(date: Date, smooth: boolean): void {
    setTimeout(() => {
      const element = this.scroller()?.nativeElement;
      if (!element) {
        return;
      }
      const visible = element.clientWidth - LEFT;
      const left = Math.max(0, this.x(date) - visible * 0.3);
      element.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  /* --------------------------- deadline dragging --------------------------- */

  onBarPointerDown(event: PointerEvent, bar: Bar): void {
    if (event.button !== 0 || bar.task.done) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const originDue = bar.task.dueAt ?? endOfDay(bar.task.plannedAt ?? Date.now()).getTime();
    this.resize.set({ task: bar.task, pointerId: event.pointerId, startX: event.clientX, originDue, moved: false });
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
    const resize = this.resize();
    if (!resize || event.pointerId !== resize.pointerId) {
      return;
    }
    // The deadline cannot move before the day the task was created.
    const earliest = daysBetween(resize.originDue, resize.task.createdAt);
    const days = Math.max(earliest, Math.round((event.clientX - resize.startX) / this.spec().day));
    if (!resize.moved && Math.abs(event.clientX - resize.startX) < 3) {
      return;
    }
    if (!resize.moved) {
      this.resize.set({ ...resize, moved: true });
    }
    this.previewDue.set(addDays(resize.originDue, days).getTime());
  }

  private pointerUp(event: PointerEvent): void {
    const resize = this.resize();
    if (!resize || event.pointerId !== resize.pointerId) {
      return;
    }
    this.detach();
    const preview = this.previewDue();
    this.resize.set(null);
    this.previewDue.set(null);
    if (resize.moved) {
      // The click that ends the drag must not open the task.
      this.suppressClick = true;
      setTimeout(() => (this.suppressClick = false));
    }
    if (event.type === 'pointercancel' || !resize.moved || preview === null) {
      return;
    }
    if (preview !== resize.task.dueAt) {
      void this.store.patchTask(resize.task, { dueAt: preview }).then((task) => {
        if (task?.dueAt != null) {
          this.store.notify(`Échéance déplacée au ${formatShortDate(task.dueAt)}.`, 'default');
        }
      });
    }
  }

  private suppressClick = false;

  onTaskMenu(event: MouseEvent, task: Task): void {
    this.taskMenu.open(event, task, (id) => this.openTask.emit(id));
  }

  open(task: Task): void {
    if (this.resize() || this.suppressClick) {
      return;
    }
    this.openTask.emit(task.id);
  }
}

function readScale(): Scale {
  try {
    const value = localStorage.getItem('verk.timeline.scale') as Scale | null;
    return value && SCALES.some((scale) => scale.id === value) ? value : 'month';
  } catch {
    return 'month';
  }
}

function readShowDone(): boolean {
  try {
    return localStorage.getItem('verk.timeline.done') === '1';
  } catch {
    return false;
  }
}

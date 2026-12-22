import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { createdAgo, dueMeta, elapsedMs, formatDuration, formatSlot, isToday, resumeDay, subtaskProgress } from '../dates';
import { Task } from '../models';
import { Store } from '../store';
import { TaskMenu } from './task-menu';
import { IconComponent } from '../ui/icon.component';
import { TaskTagsComponent } from '../ui/task-tags.component';

@Component({
  selector: 'app-task-card',
  standalone: true,
  imports: [IconComponent, TaskTagsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-card.component.html',
  styleUrl: './task-card.component.css',
})
export class TaskCardComponent {
  readonly store = inject(Store);
  private readonly taskMenu = inject(TaskMenu);
  readonly task = input.required<Task>();
  readonly reorderable = input(false);
  readonly dragging = input(false);
  readonly dropPosition = input<'before' | 'after' | null>(null);
  readonly opened = output<void>();
  readonly toggled = output<void>();
  readonly started = output<void>();
  readonly deferred = output<void>();
  readonly dropped = output<void>();

  private suppressClick = false;

  readonly due = computed(() => dueMeta(this.task()));
  readonly resumeLabel = computed(() => resumeDay(this.store.now()).label);
  readonly progress = computed(() => subtaskProgress(this.task()));
  readonly doneSubtasks = computed(() => this.task().subtasks.filter((subtask) => subtask.done).length);
  readonly age = computed(() => createdAgo(this.task().createdAt));
  /** « 09:00 – 10:30 », prefixed with the day when the slot is not today. */
  readonly slot = computed(() => {
    const task = this.task();
    const range = formatSlot(task);
    if (!range || task.plannedAt === null) {
      return null;
    }
    if (isToday(task.plannedAt)) {
      return range;
    }
    const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(task.plannedAt);
    return `${day} · ${range}`;
  });

  readonly tracked = computed(() => {
    if (!this.store.settings().timeTracking) {
      return null;
    }
    const task = this.task();
    const ms = elapsedMs(task, this.store.now());
    return ms > 0 || task.startedAt !== null ? formatDuration(ms) : null;
  });

  onToggle(event: Event): void {
    event.stopPropagation();
    this.toggled.emit();
  }

  onClick(): void {
    if (this.suppressClick) {
      return;
    }
    this.opened.emit();
  }

  onDragStart(): void {
    this.suppressClick = true;
  }

  onDragEnd(): void {
    // The click that follows a drag must not open the drawer.
    setTimeout(() => {
      this.suppressClick = false;
    });
  }

  onStart(event: Event): void {
    event.stopPropagation();
    this.started.emit();
  }

  onDefer(event: Event): void {
    event.stopPropagation();
    this.deferred.emit();
  }

  onDrop(event: Event): void {
    event.stopPropagation();
    this.dropped.emit();
  }

  onContextMenu(event: MouseEvent): void {
    this.taskMenu.open(event, this.task(), () => this.opened.emit());
  }

  onKeydown(event: Event): void {
    if (event.target !== event.currentTarget) {
      return;
    }
    event.preventDefault();
    this.opened.emit();
  }
}

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { dueMeta, formatShortDate } from '../dates';
import { Profile, Task } from '../models';
import { Store } from '../store';
import { TaskMenu } from '../tasks/task-menu';
import { IconComponent } from '../ui/icon.component';

interface Result {
  task: Task;
  profile: Profile | undefined;
  detail: string;
}

/** Lowercase without accents, so « ecrire » finds « Écrire ». */
function fold(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search.component.html',
  styleUrl: './search.component.css',
})
export class SearchComponent implements AfterViewInit {
  readonly store = inject(Store);
  private readonly taskMenu = inject(TaskMenu);
  readonly openTask = output<string>();
  readonly closed = output<void>();

  readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  readonly query = signal('');
  readonly cursor = signal(0);

  readonly results = computed<Result[]>(() => {
    const terms = fold(this.query().trim()).split(/\s+/).filter(Boolean);
    const profiles = this.store.profiles();
    const tasks = this.store.tasks();
    const matches = terms.length === 0
      ? tasks.filter((task) => !task.done && task.profileId === this.store.activeProfile()?.id)
      : tasks.filter((task) => {
          const haystack = fold(`${task.title} ${task.description} ${task.subtasks.map((sub) => sub.title).join(' ')}`);
          return terms.every((term) => haystack.includes(term));
        });
    return matches
      .sort((a, b) => Number(a.done) - Number(b.done) || (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt))
      .slice(0, 40)
      .map((task) => ({
        task,
        profile: profiles.find((profile) => profile.id === task.profileId),
        detail: task.done
          ? task.wontDo
            ? 'Pas à faire'
            : `Terminée le ${formatShortDate(task.completedAt ?? task.createdAt)}`
          : (dueMeta(task)?.label ?? 'Sans échéance'),
      }));
  });

  ngAfterViewInit(): void {
    setTimeout(() => this.field()?.nativeElement.focus());
  }

  onInput(value: string): void {
    this.query.set(value);
    this.cursor.set(0);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
    } else if (event.key === 'ArrowDown' && count > 0) {
      event.preventDefault();
      this.cursor.update((index) => (index + 1) % count);
      this.reveal();
    } else if (event.key === 'ArrowUp' && count > 0) {
      event.preventDefault();
      this.cursor.update((index) => (index - 1 + count) % count);
      this.reveal();
    } else if (event.key === 'Enter') {
      const result = this.results()[this.cursor()];
      if (result) {
        event.preventDefault();
        this.pick(result.task);
      }
    }
  }

  private reveal(): void {
    setTimeout(() => document.querySelector('.search-result.active')?.scrollIntoView({ block: 'nearest' }));
  }

  onTaskMenu(event: MouseEvent, task: Task): void {
    this.taskMenu.open(event, task, () => this.pick(task));
  }

  pick(task: Task): void {
    this.openTask.emit(task.id);
    this.closed.emit();
  }
}

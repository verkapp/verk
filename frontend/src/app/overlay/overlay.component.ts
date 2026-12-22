import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { api } from '../api';
import { elapsedMs } from '../dates';
import { Store } from '../store';
import { IconComponent } from '../ui/icon.component';

/** « 1:05:09 » / « 12:04 », like a stopwatch. */
function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Content of the small always-on-top window: the running task, its timer and
 * quick actions. Shown by the backend only while a task is running.
 */
@Component({
  selector: 'app-overlay',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (running(); as task) {
      <div class="pill">
        <span class="live" aria-hidden="true"></span>
        <button class="title" type="button" (click)="open(task.id)" [attr.title]="task.title + ' · ouvrir dans Verk'">
          {{ task.title }}
        </button>
        @if (others() > 0) {
          <span class="more" [title]="others() + ' autre(s) tâche(s) en cours'">+{{ others() }}</span>
        }
        @if (store.settings().timeTracking) {
          <span class="time">{{ time() }}</span>
        }
        <button class="act" type="button" (click)="pause(task.id)" title="Mettre en pause" aria-label="Mettre en pause">
          <app-icon name="pause" [size]="14" [strokeWidth]="2.4" />
        </button>
        <button class="act done" type="button" (click)="done(task.id)" title="Marquer faite" aria-label="Marquer faite">
          <app-icon name="check" [size]="15" [strokeWidth]="2.6" />
        </button>
        <button class="act" type="button" (click)="hide()" title="Masquer jusqu’à la prochaine tâche" aria-label="Masquer">
          <app-icon name="close" [size]="13" [strokeWidth]="2.2" />
        </button>
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        height: 100vh;
        padding: 6px;
        background: transparent;
      }

      .pill {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 100%;
        padding: 0 8px 0 16px;
        border-radius: 14px;
        background: color-mix(in srgb, var(--surface) 94%, transparent);
        border: 1px solid var(--line-strong);
        color: var(--text);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        /* The whole pill moves the window; buttons stay clickable. */
        --wails-draggable: drag;
        cursor: default;
      }

      .pill button {
        --wails-draggable: no-drag;
      }

      .live {
        flex: none;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--accent);
        box-shadow: 0 0 0 3px var(--accent-ring);
        animation: pulse 1.8s ease-in-out infinite;
      }

      @keyframes pulse {
        50% {
          box-shadow: 0 0 0 6px transparent;
        }
      }

      .title {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        font-size: 13.5px;
        font-weight: 600;
        text-align: left;
        color: var(--text);
      }

      .title:hover {
        color: var(--accent-strong);
      }

      .more {
        flex: none;
        padding: 1px 6px;
        border-radius: 999px;
        background: var(--surface-muted);
        font-size: 11px;
        font-weight: 600;
        color: var(--muted);
      }

      .time {
        flex: none;
        font-size: 13px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--accent-strong);
      }

      .act {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 30px;
        height: 30px;
        border-radius: 8px;
        color: var(--muted);
      }

      .act:hover {
        background: var(--surface-muted);
        color: var(--text);
      }

      .act.done {
        background: var(--accent-fill);
        color: var(--on-accent);
      }

      .act.done:hover {
        background: var(--accent-fill-hover);
        color: var(--on-accent);
      }
    `,
  ],
})
export class OverlayComponent {
  readonly store = inject(Store);

  private readonly started = computed(() =>
    this.store
      .tasks()
      .filter((task) => !task.done && task.startedAt !== null)
      .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0)),
  );
  /** The task started last. */
  readonly running = computed(() => this.started()[0] ?? null);
  readonly others = computed(() => Math.max(0, this.started().length - 1));
  readonly time = computed(() => {
    const task = this.running();
    return task ? clock(elapsedMs(task, this.store.now())) : '';
  });

  open(id: string): void {
    void api.openTaskInMain(id);
  }

  pause(id: string): void {
    void api.setTaskStarted(id, false).catch(() => undefined);
  }

  done(id: string): void {
    void api.setTaskDone(id, true).catch(() => undefined);
  }

  hide(): void {
    void api.hideOverlay();
  }
}

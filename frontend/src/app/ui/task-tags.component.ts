import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { Store } from '../store';

/** The tags of a task as small coloured pills (or dots when compact). */
@Component({
  selector: 'app-task-tags',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (tag of tags(); track tag.id) {
      @if (compact()) {
        <span class="dot" [style.background]="tag.color" [title]="tag.name"></span>
      } @else {
        <span class="pill" [style.--tag]="tag.color">{{ tag.name }}</span>
      }
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        min-width: 0;
      }

      :host(:empty) {
        display: none;
      }

      .pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 17px;
        padding: 0 6px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--tag) 15%, transparent);
        color: color-mix(in srgb, var(--tag) 72%, var(--text));
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
      }

      .pill::before {
        content: '';
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--tag);
      }

      .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
      }
    `,
  ],
})
export class TaskTagsComponent {
  private readonly store = inject(Store);
  readonly ids = input.required<string[]>();
  readonly compact = input(false);

  readonly tags = computed(() => {
    const byId = this.store.tagById();
    return this.ids()
      .map((id) => byId.get(id))
      .filter((tag) => tag !== undefined);
  });
}

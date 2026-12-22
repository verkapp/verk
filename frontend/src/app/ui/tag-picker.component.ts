import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, output, signal, viewChild } from '@angular/core';

import { Store } from '../store';
import { IconComponent } from './icon.component';

/** « verk » matches « Verk » and « vérk ». */
function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * The tags of a task as coloured chips, with a « + » that opens a small
 * picker: search, tick or untick, or create a tag by typing its name.
 */
@Component({
  selector: 'app-tag-picker',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chips">
      @for (tag of chosen(); track tag.id) {
        <span class="chip" [style.--tag]="tag.color">
          <span class="chip-dot"></span>
          {{ tag.name }}
          <button type="button" class="chip-x" (click)="toggle(tag.id)" [attr.aria-label]="'Retirer ' + tag.name">
            <app-icon name="close" [size]="10" [strokeWidth]="2.4" />
          </button>
        </span>
      }
      <button #trigger class="add" type="button" (click)="toggleOpen()" [class.open]="open()">
        <app-icon name="plus" [size]="12" [strokeWidth]="2.2" />
        @if (chosen().length === 0) {
          Ajouter une étiquette
        }
      </button>
    </div>

    @if (open()) {
      <div class="pop" role="dialog" aria-label="Étiquettes">
        <input
          #search
          class="pop-search"
          type="text"
          placeholder="Chercher ou créer…"
          [value]="query()"
          (input)="query.set($any($event.target).value); cursor.set(0)"
          (keydown)="onKey($event)"
        />
        <div class="pop-list">
          @for (tag of matches(); track tag.id; let index = $index) {
            <button
              type="button"
              class="pop-item"
              [class.cursor]="cursor() === index"
              (mouseenter)="cursor.set(index)"
              (click)="toggle(tag.id)"
            >
              <span class="pop-dot" [style.background]="tag.color"></span>
              <span class="pop-name">{{ tag.name }}</span>
              @if (value().includes(tag.id)) {
                <app-icon class="pop-check" name="check" [size]="13" [strokeWidth]="2.4" />
              }
            </button>
          }
          @if (canCreate()) {
            <button
              type="button"
              class="pop-item create"
              [class.cursor]="cursor() === matches().length"
              (mouseenter)="cursor.set(matches().length)"
              (click)="create()"
            >
              <app-icon name="plus" [size]="13" />
              <span class="pop-name">Créer « {{ query().trim() }} »</span>
            </button>
          }
          @if (matches().length === 0 && !canCreate()) {
            <p class="pop-empty">Tape un nom pour créer une étiquette.</p>
          }
        </div>
      </div>
    }
  `,
  styles: [
    `
      :host {
        position: relative;
        display: block;
      }

      .chips {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }

      .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 26px;
        padding: 0 4px 0 9px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--tag) 14%, transparent);
        color: color-mix(in srgb, var(--tag) 70%, var(--text));
        font-size: 12.5px;
        font-weight: 600;
      }

      .chip-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--tag);
      }

      .chip-x {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        color: inherit;
        opacity: 0.6;
      }

      .chip-x:hover {
        opacity: 1;
        background: color-mix(in srgb, var(--tag) 22%, transparent);
      }

      .add {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 26px;
        padding: 0 9px;
        border-radius: 999px;
        border: 1px dashed var(--line-strong);
        color: var(--muted);
        font-size: 12.5px;
      }

      .add:hover,
      .add.open {
        color: var(--text);
        border-color: var(--muted);
      }

      .pop {
        position: absolute;
        z-index: 30;
        top: calc(100% + 6px);
        left: 0;
        width: 250px;
        padding: 6px;
        border-radius: 12px;
        background: var(--surface);
        border: 1px solid var(--line-strong);
        box-shadow: var(--shadow-lg, 0 12px 32px rgba(0, 0, 0, 0.18));
        animation: fade-up 0.14s ease both;
      }

      .pop-search {
        width: 100%;
        height: 32px;
        padding: 0 10px;
        margin-bottom: 4px;
        border-radius: 8px;
        border: 1px solid var(--line);
        background: var(--bg);
        color: var(--text);
        font-size: 13px;
      }

      .pop-search:focus {
        outline: none;
        border-color: var(--accent);
      }

      .pop-list {
        max-height: 220px;
        overflow-y: auto;
      }

      .pop-item {
        display: flex;
        align-items: center;
        gap: 9px;
        width: 100%;
        height: 32px;
        padding: 0 8px;
        border-radius: 7px;
        font-size: 13px;
        color: var(--text);
        text-align: left;
      }

      .pop-item.cursor {
        background: var(--surface-muted);
      }

      .pop-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        flex: none;
      }

      .pop-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .pop-check {
        color: var(--accent);
      }

      .create {
        color: var(--accent-strong);
      }

      .pop-empty {
        margin: 0;
        padding: 8px;
        font-size: 12.5px;
        color: var(--muted);
      }
    `,
  ],
})
export class TagPickerComponent {
  readonly store = inject(Store);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** IDs of the tags on the task. */
  readonly value = input.required<string[]>();
  readonly changed = output<string[]>();

  readonly open = signal(false);
  readonly query = signal('');
  readonly cursor = signal(0);
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');

  readonly chosen = computed(() => {
    const byId = this.store.tagById();
    return this.value()
      .map((id) => byId.get(id))
      .filter((tag) => tag !== undefined);
  });

  readonly matches = computed(() => {
    const query = fold(this.query());
    return this.store.tags().filter((tag) => !query || fold(tag.name).includes(query));
  });

  readonly canCreate = computed(() => {
    const query = fold(this.query());
    return query.length > 0 && !this.store.tags().some((tag) => fold(tag.name) === query);
  });

  toggleOpen(): void {
    this.open.update((open) => !open);
    this.query.set('');
    this.cursor.set(0);
    if (this.open()) {
      setTimeout(() => this.search()?.nativeElement.focus());
    }
  }

  toggle(id: string): void {
    const value = this.value();
    this.changed.emit(value.includes(id) ? value.filter((tagId) => tagId !== id) : [...value, id]);
  }

  async create(): Promise<void> {
    const tag = await this.store.createTag(this.query());
    if (tag) {
      this.query.set('');
      if (!this.value().includes(tag.id)) {
        this.changed.emit([...this.value(), tag.id]);
      }
    }
  }

  onKey(event: KeyboardEvent): void {
    const count = this.matches().length + (this.canCreate() ? 1 : 0);
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.open.set(false);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.cursor.set(Math.min(count - 1, this.cursor() + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.cursor.set(Math.max(0, this.cursor() - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const tag = this.matches()[this.cursor()];
      if (tag) {
        this.toggle(tag.id);
      } else if (this.canCreate()) {
        void this.create();
      }
    }
  }

  @HostListener('document:mousedown', ['$event'])
  onOutside(event: MouseEvent): void {
    if (this.open() && !(this.host.nativeElement as HTMLElement).contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}

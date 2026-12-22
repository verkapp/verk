import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { IconComponent } from './icon.component';

export interface DropdownOption {
  value: string;
  label: string;
  /** Muted text on the right of the option. */
  hint?: string;
  /** Colour dot before the label (profiles). */
  color?: string;
}

let nextId = 0;

/**
 * Drop-in replacement for a native <select>: an HTML list that follows the
 * app's design in both themes. The list is positioned in fixed coordinates so
 * scrolling panels and drawers never clip it.
 */
@Component({
  selector: 'app-dropdown',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      #trigger
      class="dd-trigger"
      type="button"
      [class.open]="open()"
      [class.placeholder]="!current()"
      [disabled]="disabled()"
      [attr.aria-label]="ariaLabel()"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="listId"
      (click)="toggle()"
      (keydown)="onTriggerKey($event)"
    >
      @if (current()?.color; as color) {
        <span class="dd-dot" [style.background]="color"></span>
      }
      <span class="dd-label">{{ current()?.label ?? placeholder() }}</span>
      <app-icon class="dd-chevron" name="chevron-down" [size]="12" [strokeWidth]="2" />
    </button>

    @if (open()) {
      <div
        #list
        class="dd-list"
        role="listbox"
        [id]="listId"
        [attr.aria-label]="ariaLabel()"
        [style.top.px]="position().top"
        [style.bottom.px]="position().bottom"
        [style.left.px]="position().left"
        [style.min-width.px]="position().width"
        [style.max-height.px]="position().maxHeight"
      >
        @for (option of options(); track option.value; let index = $index) {
          <button
            class="dd-option"
            type="button"
            role="option"
            [class.active]="cursor() === index"
            [class.selected]="option.value === value()"
            [attr.aria-selected]="option.value === value()"
            (mouseenter)="cursor.set(index)"
            (mousedown)="$event.preventDefault()"
            (click)="pick(option)"
          >
            @if (option.color) {
              <span class="dd-dot" [style.background]="option.color"></span>
            }
            <span class="dd-option-label">{{ option.label }}</span>
            @if (option.hint) {
              <span class="dd-hint">{{ option.hint }}</span>
            }
            <app-icon class="dd-check" name="check" [size]="13" [strokeWidth]="2.4" />
          </button>
        } @empty {
          <p class="dd-empty">Rien à choisir</p>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        min-width: 0;
        position: relative;
      }

      .dd-trigger {
        display: flex;
        align-items: center;
        gap: 7px;
        width: 100%;
        min-width: 0;
        height: 100%;
        min-height: 26px;
        padding: 0 6px;
        border-radius: 6px;
        font-size: 12.2px;
        color: var(--text-soft);
        text-align: left;
        transition:
          background 0.14s ease,
          color 0.14s ease;
      }

      .dd-trigger:hover:not(:disabled),
      .dd-trigger.open {
        background: var(--surface-muted);
        color: var(--text);
      }

      .dd-trigger:disabled {
        color: var(--muted-2);
        cursor: default;
      }

      .dd-trigger.placeholder .dd-label {
        color: var(--muted-2);
      }

      .dd-label {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .dd-chevron {
        color: var(--muted);
        transition: transform 0.15s ease;
      }

      .open .dd-chevron {
        transform: rotate(180deg);
      }

      /* Field look: a bordered box, like the text inputs. */
      :host(.field) .dd-trigger {
        height: 40px;
        padding: 0 12px;
        border: 1px solid var(--line-strong);
        border-radius: 10px;
        background: var(--surface);
        font-size: 13.5px;
        color: var(--text);
      }

      :host(.field) .dd-trigger:hover:not(:disabled) {
        background: var(--surface);
        border-color: var(--ghost-hover-border);
      }

      :host(.field) .dd-trigger.open {
        background: var(--surface);
        border-color: var(--accent);
        box-shadow: 0 0 0 3px var(--accent-ring);
      }

      .dd-dot {
        flex: none;
        width: 8px;
        height: 8px;
        border-radius: 50%;
      }

      .dd-list {
        position: fixed;
        z-index: 200;
        max-width: min(420px, calc(100vw - 24px));
        overflow-y: auto;
        padding: 5px;
        border-radius: 10px;
        background: var(--surface);
        border: 1px solid var(--line);
        box-shadow:
          var(--shadow-lg),
          0 4px 14px rgba(20, 18, 24, 0.08);
        animation: dd-in 0.12s ease both;
      }

      @keyframes dd-in {
        from {
          opacity: 0;
          transform: translateY(-3px);
        }
      }

      .dd-option {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        min-height: 30px;
        padding: 0 8px;
        border-radius: 6px;
        font-size: 13px;
        color: var(--text);
        text-align: left;
      }

      .dd-option.active {
        background: var(--surface-muted);
      }

      .dd-option-label {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .dd-hint {
        flex: none;
        font-size: 11.5px;
        color: var(--muted);
      }

      .dd-check {
        color: var(--accent);
        visibility: hidden;
      }

      .dd-option.selected .dd-check {
        visibility: visible;
      }

      .dd-option.selected .dd-option-label {
        font-weight: 600;
      }

      .dd-empty {
        padding: 8px;
        font-size: 12.5px;
        color: var(--muted);
      }
    `,
  ],
})
export class DropdownComponent implements OnDestroy {
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly options = input.required<DropdownOption[]>();
  readonly value = input<string>('');
  readonly placeholder = input('Choisir…');
  readonly ariaLabel = input<string | null>(null);
  readonly disabled = input(false);
  readonly changed = output<string>();

  readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  constructor() {
    // The open list lives under <body>: inside a panel with a transform,
    // a backdrop-filter or overflow: hidden (the task drawer), a fixed
    // element is positioned and clipped by that panel instead of the window.
    effect(() => {
      const list = this.list()?.nativeElement;
      if (list && list.parentElement !== document.body) {
        document.body.appendChild(list);
      }
    });
  }

  private contains(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) {
      return false;
    }
    return (this.host.nativeElement as HTMLElement).contains(target) || !!this.list()?.nativeElement.contains(target);
  }
  readonly listId = `dd-${nextId++}`;
  readonly open = signal(false);
  readonly cursor = signal(0);
  readonly position = signal<{ top: number | null; bottom: number | null; left: number; width: number; maxHeight: number }>({
    top: 0,
    bottom: null,
    left: 0,
    width: 0,
    maxHeight: 300,
  });

  readonly current = computed(() => this.options().find((option) => option.value === this.value()) ?? null);

  private typed = '';
  private typedTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly onViewportChange = (event: Event) => {
    // Scrolling the list itself must not close it.
    const list = this.list()?.nativeElement;
    if (event.type === 'scroll' && list && event.target instanceof Node && list.contains(event.target)) {
      return;
    }
    this.close(false);
  };

  ngOnDestroy(): void {
    this.unlisten();
  }

  toggle(): void {
    if (this.open()) {
      this.close(false);
    } else {
      this.show();
    }
  }

  private show(): void {
    if (this.disabled()) {
      return;
    }
    const rect = this.trigger()?.nativeElement.getBoundingClientRect();
    if (!rect) {
      return;
    }
    const margin = 8;
    const below = window.innerHeight - rect.bottom - margin;
    const above = rect.top - margin;
    const wanted = Math.min(320, this.options().length * 31 + 12);
    const openUp = below < Math.min(wanted, 180) && above > below;
    this.position.set({
      top: openUp ? null : rect.bottom + 4,
      bottom: openUp ? window.innerHeight - rect.top + 4 : null,
      left: Math.max(margin, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 180) - margin)),
      width: rect.width,
      maxHeight: Math.max(120, Math.min(320, openUp ? above : below)),
    });
    const selected = this.options().findIndex((option) => option.value === this.value());
    this.cursor.set(Math.max(0, selected));
    this.open.set(true);
    window.addEventListener('scroll', this.onViewportChange, true);
    window.addEventListener('resize', this.onViewportChange);
    setTimeout(() => this.reveal());
  }

  close(focusTrigger: boolean): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    this.unlisten();
    if (focusTrigger) {
      this.trigger()?.nativeElement.focus();
    }
  }

  private unlisten(): void {
    window.removeEventListener('scroll', this.onViewportChange, true);
    window.removeEventListener('resize', this.onViewportChange);
  }

  pick(option: DropdownOption): void {
    this.close(true);
    if (option.value !== this.value()) {
      this.changed.emit(option.value);
    }
  }

  @HostListener('document:mousedown', ['$event'])
  onOutside(event: MouseEvent): void {
    if (this.open() && !this.contains(event.target)) {
      this.close(false);
    }
  }

  onTriggerKey(event: KeyboardEvent): void {
    const count = this.options().length;
    if (!this.open()) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        this.show();
      }
      return;
    }
    switch (event.key) {
      case 'Escape':
        // Closes the list only, not the drawer around it.
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        return;
      case 'Tab':
        this.close(false);
        return;
      case 'ArrowDown':
        event.preventDefault();
        this.cursor.update((index) => Math.min(count - 1, index + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.cursor.update((index) => Math.max(0, index - 1));
        break;
      case 'Home':
        event.preventDefault();
        this.cursor.set(0);
        break;
      case 'End':
        event.preventDefault();
        this.cursor.set(count - 1);
        break;
      case 'Enter':
      case ' ': {
        event.preventDefault();
        const option = this.options()[this.cursor()];
        if (option) {
          this.pick(option);
        }
        return;
      }
      default:
        if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
          this.typeahead(event.key);
        }
        return;
    }
    this.reveal();
  }

  /** Jumps to the first option that starts with what was just typed. */
  private typeahead(key: string): void {
    this.typed += key.toLowerCase();
    if (this.typedTimer) {
      clearTimeout(this.typedTimer);
    }
    this.typedTimer = setTimeout(() => (this.typed = ''), 600);
    const index = this.options().findIndex((option) => option.label.toLowerCase().startsWith(this.typed));
    if (index >= 0) {
      this.cursor.set(index);
      this.reveal();
    }
  }

  private reveal(): void {
    const list = this.list()?.nativeElement;
    list?.querySelectorAll('.dd-option')[this.cursor()]?.scrollIntoView({ block: 'nearest' });
  }
}

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  inject,
  input,
  signal,
} from '@angular/core';

import { ContextMenu, MenuItem, MenuState, isSeparator } from './context-menu';
import { IconComponent } from './icon.component';

/** Width of the menu, used to keep it (and its submenus) inside the window. */
const WIDTH = 236;

@Component({
  selector: 'app-context-menu',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="cm"
      role="menu"
      [style.left.px]="left()"
      [style.top.px]="top()"
      (contextmenu)="$event.preventDefault()"
    >
      @for (item of state().items; track $index; let index = $index) {
        @if (separator(item)) {
          <span class="cm-sep" role="separator"></span>
        } @else {
          <div class="cm-entry" (mouseenter)="hover(index, $event)">
            <button
              class="cm-item"
              type="button"
              role="menuitem"
              [class.active]="cursor() === index"
              [class.danger]="item.danger"
              [class.armed]="armed() === index"
              [disabled]="item.disabled"
              [attr.aria-haspopup]="item.children ? 'menu' : null"
              (click)="run(item, index, $event)"
            >
              <span class="cm-icon">
                @if (item.color) {
                  <span class="cm-dot" [style.background]="item.color"></span>
                } @else if (item.icon) {
                  <app-icon [name]="item.icon" [size]="14" />
                }
              </span>
              <span class="cm-label">{{ armed() === index ? item.confirm : item.label }}</span>
              @if (item.checked) {
                <app-icon class="cm-check" name="check" [size]="13" [strokeWidth]="2.4" />
              } @else if (item.hint) {
                <span class="cm-hint">{{ item.hint }}</span>
              }
              @if (item.children) {
                <app-icon class="cm-more" name="chevron-right" [size]="12" [strokeWidth]="2" />
              }
            </button>

            @if (item.children && submenu() === index) {
              <div
                class="cm cm-sub"
                role="menu"
                [class.flip]="flipSub()"
                [style.top.px]="subTop()"
              >
                @for (child of item.children; track $index) {
                  @if (separator(child)) {
                    <span class="cm-sep" role="separator"></span>
                  } @else {
                    <button
                      class="cm-item"
                      type="button"
                      role="menuitem"
                      [class.danger]="child.danger"
                      [disabled]="child.disabled"
                      (click)="run(child, -1, $event)"
                    >
                      <span class="cm-icon">
                        @if (child.color) {
                          <span class="cm-dot" [style.background]="child.color"></span>
                        } @else if (child.icon) {
                          <app-icon [name]="child.icon" [size]="14" />
                        }
                      </span>
                      <span class="cm-label">{{ child.label }}</span>
                      @if (child.checked) {
                        <app-icon class="cm-check" name="check" [size]="13" [strokeWidth]="2.4" />
                      } @else if (child.hint) {
                        <span class="cm-hint">{{ child.hint }}</span>
                      }
                    </button>
                  }
                }
              </div>
            }
          </div>
        }
      }
    </div>
  `,
  styles: [
    `
      :host {
        position: fixed;
        inset: 0;
        z-index: 300;
        pointer-events: none;
      }

      .cm {
        position: fixed;
        width: ${WIDTH}px;
        padding: 5px;
        border-radius: 10px;
        background: var(--surface);
        border: 1px solid var(--line);
        box-shadow:
          var(--shadow-lg),
          0 6px 20px rgba(20, 18, 24, 0.12);
        pointer-events: auto;
        animation: cm-in 0.1s ease both;
      }

      @keyframes cm-in {
        from {
          opacity: 0;
          transform: scale(0.98);
        }
      }

      .cm-entry {
        position: relative;
      }

      .cm-sub {
        position: absolute;
        left: calc(100% + 2px);
        max-height: 60vh;
        overflow-y: auto;
      }

      .cm-sub.flip {
        left: auto;
        right: calc(100% + 2px);
      }

      .cm-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        height: 29px;
        padding: 0 8px;
        border-radius: 6px;
        font-size: 13px;
        color: var(--text);
        text-align: left;
      }

      .cm-item.active:not(:disabled),
      .cm-sub .cm-item:hover:not(:disabled) {
        background: var(--surface-muted);
      }

      .cm-item:disabled {
        color: var(--muted-2);
        cursor: default;
      }

      .cm-item.danger {
        color: var(--danger);
      }

      .cm-item.armed {
        background: var(--danger-soft);
        font-weight: 600;
      }

      .cm-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 16px;
        color: var(--muted);
      }

      .danger .cm-icon {
        color: inherit;
      }

      .cm-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
      }

      .cm-label {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .cm-hint {
        flex: none;
        font-size: 11.5px;
        color: var(--muted);
      }

      .cm-check {
        color: var(--accent);
      }

      .cm-more {
        color: var(--muted);
      }

      .cm-sep {
        display: block;
        height: 1px;
        margin: 4px 6px;
        background: var(--line);
      }
    `,
  ],
})
export class ContextMenuComponent implements AfterViewInit, OnDestroy {
  private readonly menu = inject(ContextMenu);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly state = input.required<MenuState>();

  readonly left = signal(0);
  readonly top = signal(0);
  readonly cursor = signal(-1);
  readonly submenu = signal(-1);
  readonly subTop = signal(-6);
  readonly flipSub = signal(false);
  readonly armed = signal(-1);

  private readonly onScroll = () => this.menu.close();

  ngAfterViewInit(): void {
    const { x, y } = this.state();
    const element = (this.host.nativeElement as HTMLElement).querySelector<HTMLElement>('.cm');
    const height = element?.offsetHeight ?? 0;
    const left = Math.min(x, window.innerWidth - WIDTH - 8);
    this.left.set(Math.max(8, left));
    this.top.set(Math.max(8, y + height > window.innerHeight - 8 ? y - height : y));
    this.flipSub.set(left + WIDTH * 2 + 8 > window.innerWidth);
    window.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.onScroll);
    window.addEventListener('blur', this.onScroll);
  }

  ngOnDestroy(): void {
    window.removeEventListener('scroll', this.onScroll, true);
    window.removeEventListener('resize', this.onScroll);
    window.removeEventListener('blur', this.onScroll);
  }

  separator(item: MenuItem): boolean {
    return isSeparator(item);
  }

  hover(index: number, event: MouseEvent): void {
    this.cursor.set(index);
    if (this.armed() !== index) {
      this.armed.set(-1);
    }
    const item = this.state().items[index];
    if (item.children && !item.disabled) {
      this.submenu.set(index);
      // Keeps a long submenu inside the window.
      const row = (event.currentTarget as HTMLElement).getBoundingClientRect();
      const height = Math.min(item.children.length * 29 + 12, window.innerHeight * 0.6);
      const overflow = row.top - 6 + height - (window.innerHeight - 8);
      this.subTop.set(overflow > 0 ? -6 - overflow : -6);
    } else {
      this.submenu.set(-1);
    }
  }

  run(item: MenuItem, index: number, event: Event): void {
    event.stopPropagation();
    if (item.disabled) {
      return;
    }
    if (item.children) {
      this.submenu.set(index);
      return;
    }
    if (item.confirm && this.armed() !== index) {
      this.armed.set(index);
      return;
    }
    this.menu.close();
    item.action?.();
  }

  @HostListener('document:mousedown', ['$event'])
  onOutside(event: MouseEvent): void {
    if (!(this.host.nativeElement as HTMLElement).contains(event.target as Node)) {
      this.menu.close();
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    const items = this.state().items;
    const selectable = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !isSeparator(item) && !item.disabled)
      .map(({ index }) => index);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.menu.close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const position = selectable.indexOf(this.cursor());
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = selectable[(position + step + selectable.length) % selectable.length];
      this.cursor.set(next ?? -1);
      this.submenu.set(-1);
    } else if (event.key === 'Enter' && this.cursor() >= 0) {
      event.preventDefault();
      this.run(items[this.cursor()], this.cursor(), event);
    }
  }
}

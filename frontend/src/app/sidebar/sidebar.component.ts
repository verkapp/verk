import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, output, signal } from '@angular/core';

import { Store } from '../store';
import { Tag, TAG_COLORS, ViewName } from '../models';
import { ContextMenu, SEPARATOR } from '../ui/context-menu';
import { IconComponent, IconName } from '../ui/icon.component';

interface NavItem {
  view: ViewName;
  label: string;
  icon: IconName;
}

const TAG_COLOR_NAMES = ['Lavande', 'Menthe', 'Ciel', 'Abricot', 'Rose', 'Miel', 'Ardoise', 'Corail'];

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  readonly store = inject(Store);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly view = input.required<ViewName>();
  readonly navigate = output<ViewName>();
  readonly openSearch = output<void>();

  private readonly contextMenu = inject(ContextMenu);
  readonly creatingTag = signal(false);
  readonly renamingTag = signal<string | null>(null);
  readonly menuOpen = signal(false);
  readonly creatingProfile = signal(false);
  readonly profileDraft = signal('');

  readonly todo: NavItem[] = [
    { view: 'today', label: 'Aujourd’hui', icon: 'today' },
    { view: 'all', label: 'Toutes les tâches', icon: 'list' },
    { view: 'history', label: 'Terminées', icon: 'check' },
  ];

  readonly plan: NavItem[] = [
    { view: 'calendar', label: 'Calendrier', icon: 'calendar' },
    { view: 'timeline', label: 'Chronologie', icon: 'timeline' },
  ];

  readonly initial = computed(() => (this.store.activeProfile()?.name ?? 'V').trim().charAt(0).toUpperCase());

  count(view: ViewName): number {
    const stats = this.store.stats();
    if (view === 'today') {
      return stats.overdue + stats.dueToday;
    }
    if (view === 'all') {
      return stats.open;
    }
    return 0;
  }

  startTag(): void {
    this.creatingTag.set(true);
    this.focusTagInput();
  }

  async createTag(name: string): Promise<void> {
    if (!this.creatingTag()) {
      return;
    }
    this.creatingTag.set(false);
    if (name.trim()) {
      await this.store.createTag(name);
    }
  }

  renameTag(id: string, name: string): void {
    if (this.renamingTag() !== id) {
      return;
    }
    this.renamingTag.set(null);
    const tag = this.store.tagById().get(id);
    if (tag && name.trim() && name.trim() !== tag.name) {
      void this.store.updateTag(id, name, tag.color);
    }
  }

  toggleTagFilter(id: string): void {
    this.store.tagFilter.set(this.store.tagFilter() === id ? null : id);
  }

  tagMenu(event: MouseEvent, tag: Tag): void {
    this.contextMenu.open(event, [
      {
        label: this.store.tagFilter() === tag.id ? 'Voir toutes les tâches' : 'Ne voir que cette étiquette',
        icon: 'eye',
        action: () => this.toggleTagFilter(tag.id),
      },
      SEPARATOR,
      {
        label: 'Renommer',
        icon: 'list',
        action: () => {
          this.renamingTag.set(tag.id);
          this.focusTagInput();
        },
      },
      {
        label: 'Couleur',
        icon: 'palette',
        children: TAG_COLORS.map((color, index) => ({
          label: TAG_COLOR_NAMES[index],
          color,
          checked: tag.color === color,
          action: () => void this.store.updateTag(tag.id, tag.name, color),
        })),
      },
      SEPARATOR,
      {
        label: 'Supprimer l’étiquette',
        icon: 'trash',
        danger: true,
        confirm: 'Confirmer : la retirer de toutes les tâches',
        action: () => void this.store.deleteTag(tag.id),
      },
    ]);
  }

  private focusTagInput(): void {
    setTimeout(() => {
      const input = (this.host.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.tag-input');
      input?.focus();
      input?.select();
    });
  }

  go(view: ViewName): void {
    this.navigate.emit(view);
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
    if (!this.menuOpen()) {
      this.cancelCreateProfile();
    }
  }

  @HostListener('document:mousedown', ['$event'])
  onOutside(event: MouseEvent): void {
    if (!this.menuOpen()) {
      return;
    }
    const menu = (this.host.nativeElement as HTMLElement).querySelector('.profile-switch');
    if (menu && !menu.contains(event.target as Node)) {
      this.menuOpen.set(false);
      this.cancelCreateProfile();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.menuOpen()) {
      this.menuOpen.set(false);
      this.cancelCreateProfile();
    }
  }

  selectProfile(id: string): void {
    this.store.selectProfile(id);
    this.menuOpen.set(false);
  }

  startCreateProfile(): void {
    this.profileDraft.set('');
    this.creatingProfile.set(true);
    setTimeout(() => {
      const field = (this.host.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.profile-form input');
      field?.focus();
    });
  }

  cancelCreateProfile(): void {
    this.creatingProfile.set(false);
    this.profileDraft.set('');
  }

  async createProfile(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.profileDraft().trim();
    if (!name) {
      return;
    }
    const profile = await this.store.createProfile(name);
    if (profile) {
      this.cancelCreateProfile();
      this.menuOpen.set(false);
    }
  }
}

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { Store } from '../store';
import { IconComponent } from './icon.component';

/** The tag picked in the sidebar, next to a page title; a click clears it. */
@Component({
  selector: 'app-tag-filter',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.activeTag(); as tag) {
      <button class="tag-filter" type="button" [style.--tag]="tag.color" (click)="store.tagFilter.set(null)" title="Voir toutes les étiquettes">
        <span class="tag-filter-dot"></span>
        {{ tag.name }}
        <app-icon name="close" [size]="11" [strokeWidth]="2.4" />
      </button>
    }
  `,
  styles: [':host { display: contents; }'],
})
export class TagFilterComponent {
  readonly store = inject(Store);
}

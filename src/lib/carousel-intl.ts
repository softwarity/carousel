import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

/**
 * Texts read by screen readers. Provide a subclass to translate them, and call `changes.next()`
 * after changing them at runtime.
 */
@Injectable({ providedIn: 'root' })
export class CarouselIntl {
  /** Emits when the texts change, so the carousels update. */
  readonly changes = new Subject<void>();

  /** Announced for the carousel container. */
  roleDescription = 'carousel';
  /** Announced for each item. */
  itemRoleDescription = 'item';
  /** Name of an item: its position and the item count, after its own label when it has one. */
  itemLabel = (index: number, count: number, label: string | null): string =>
    `${label ? label + ', ' : ''}${index + 1} of ${count}`;
}

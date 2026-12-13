import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  InjectionToken,
  Signal,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { MatRipple } from '@angular/material/core';

/** How the carousel draws an item. */
export interface CarouselItemLayout {
  /** Position of the item in the list. */
  index: number;
  count: number;
  /** Start of the item's slot in the track, in pixels; null when the browser lays it out. */
  start: number | null;
  /** Full size of the item along the scrolling axis, in pixels. */
  size: number | null;
  /** Shift of the item from its slot, in pixels (physical, already mirrored in RTL). */
  translation: number;
  /** Visible (masked) size, in pixels. */
  maskSize: number | null;
  /** 0 for the smallest size, 1 for the large size. */
  progress: number;
  sizeClass: 'large' | 'medium' | 'small';
  zIndex: number;
}

/** What an item needs from its carousel. */
export interface CarouselParent {
  layoutOf(item: CarouselItem): Signal<CarouselItemLayout | null>;
  readonly vertical: Signal<boolean>;
  readonly itemRoleDescription: Signal<string>;
  /** Items take their width from their aspect ratio. */
  readonly multiAspect: Signal<boolean>;
  labelOf(item: CarouselItem): Signal<string>;
}

export const CAROUSEL = new InjectionToken<CarouselParent>('CAROUSEL');

/**
 * An item of a `carousel`: an image, a video, a card, with optional brief text. Its content is laid
 * out at the item's full size and masked as the item shrinks, which gives the parallax effect.
 *
 * The host carries `data-size="large|medium|small"` and `--carousel-item-progress` (0 to 1), to
 * adapt the text to the item's size.
 */
@Component({
  selector: 'carousel-item',
  exportAs: 'carouselItem',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [MatRipple],
  host: {
    'class': 'carousel-item',
    'role': 'group',
    '[attr.aria-roledescription]': 'roleDescription()',
    '[attr.aria-label]': 'accessibleLabel()',
    '[attr.aria-disabled]': 'disabled() || null',
    '[attr.tabindex]': 'disabled() ? -1 : 0',
    '[attr.data-size]': 'layout()?.sizeClass ?? "large"',
    '[class.carousel-item-disabled]': 'disabled()',
    '[class.carousel-item-outlined]': 'outlined()',
    '[class.carousel-item-placed]': 'layout()?.start !== null && layout()?.start !== undefined',
    '[style.inset-inline-start.px]': 'layout()?.start ?? null',
    '[style.inline-size.px]': 'vertical() ? null : (layout()?.size ?? null)',
    '[style.transform]': 'transform()',
    '[style.z-index]': 'layout()?.zIndex ?? null',
    '[style.aspect-ratio]': 'ratio()',
    '[style.--carousel-item-mask.px]': 'mask()',
    '[style.--carousel-item-progress]': 'layout()?.progress ?? 1',
  },
  template: `
    <div class="carousel-item-mask" matRipple [matRippleDisabled]="disabled()">
      <ng-content />
      <span class="carousel-item-state-layer"></span>
    </div>
    <span class="carousel-item-frame" aria-hidden="true"></span>
  `,
  styleUrl: './carousel-item.scss',
})
export class CarouselItem {
  private readonly carousel = inject(CAROUSEL);
  readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Name of the item, read before its position ("Beach, 2 of 10"). */
  readonly label = input<string | null>(null, { alias: 'aria-label' });
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Outlined item, for content on a background close to the surface. */
  readonly outlined = input(false, { transform: booleanAttribute });
  /**
   * Width / height of the item, for the `multi-aspect` layout: `16/9`, `'9:16'`, `1`, `'3/4'`…
   * Between 9:16 and 16:9.
   */
  readonly aspectRatio = input<number | string | null>(null);

  readonly layout = computed(() => this.carousel.layoutOf(this)());
  protected readonly vertical = this.carousel.vertical;
  protected readonly roleDescription = this.carousel.itemRoleDescription;
  protected readonly accessibleLabel = computed(() => this.carousel.labelOf(this)());

  protected readonly mask = computed(() => {
    const layout = this.layout();
    return layout?.size != null && layout.maskSize != null ? Math.max(0, (layout.size - layout.maskSize) / 2) : 0;
  });

  protected readonly transform = computed(() => {
    const translation = this.layout()?.translation ?? 0;
    if (!translation) {
      return null;
    }
    return this.vertical() ? `translateY(${translation}px)` : `translateX(${translation}px)`;
  });

  protected readonly ratio = computed(() => {
    if (!this.carousel.multiAspect()) {
      return null;
    }
    const ratio = parseAspectRatio(this.aspectRatio());
    return ratio ? String(Math.min(16 / 9, Math.max(9 / 16, ratio))) : null;
  });

  focus(options?: FocusOptions): void {
    this.elementRef.nativeElement.focus(options);
  }
}

export function parseAspectRatio(value: number | string | null | undefined): number | null {
  if (value == null || value === '') {
    return null;
  }
  if (typeof value === 'number') {
    return value > 0 ? value : null;
  }
  const match = /^\s*([\d.]+)\s*[/:]\s*([\d.]+)\s*$/.exec(value);
  const ratio = match ? Number(match[1]) / Number(match[2]) : Number(value);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

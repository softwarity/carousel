import { Directionality } from '@angular/cdk/bidi';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Signal,
  ViewEncapsulation,
  afterNextRender,
  booleanAttribute,
  computed,
  contentChildren,
  effect,
  forwardRef,
  inject,
  input,
  numberAttribute,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, startWith } from 'rxjs';
import { CAROUSEL, CarouselItem } from './carousel-item';
import type { CarouselItemLayout, CarouselParent } from './carousel-item';
import { CarouselIntl } from './carousel-intl';
import { CAROUSEL_DEFAULT_OPTIONS } from './carousel-options';
import type { CarouselLayout } from './carousel-options';
import type { KeylineList } from './keylines';
import {
  MAX_SMALL_ITEM_SIZE,
  MIN_SMALL_ITEM_SIZE,
  Strategy,
  heroKeylineList,
  maxScrollOffset,
  multiBrowseKeylineList,
  placeItem,
  snapScrollOffset,
  uncontainedKeylineList,
} from './keylines';

/** Large item size used when none is set, per layout (hero: the whole width). */
const DEFAULT_ITEM_SIZE: Record<CarouselLayout, number | null> = {
  'multi-browse': 186,
  'hero': null,
  'uncontained': 240,
  'multi-aspect': null,
  'full-screen': null,
};

/** Movement (px) below which a mouse press is a click, not a drag. */
const DRAG_THRESHOLD = 4;

const TABBABLE = 'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/**
 * Material Design 3 carousel: a scrolling list of visual items that change size, mask and snap
 * as they move.
 *
 * ```html
 * <carousel layout="multi-browse" [itemSize]="186" aria-label="Photos">
 *   @for (photo of photos; track photo.id) {
 *     <carousel-item [aria-label]="photo.title"><img [src]="photo.url" alt=""></carousel-item>
 *   }
 * </carousel>
 * ```
 */
@Component({
  selector: 'carousel',
  exportAs: 'carousel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  providers: [{ provide: CAROUSEL, useExisting: forwardRef(() => Carousel) }],
  host: {
    'class': 'carousel',
    '[class.carousel-multi-browse]': 'layout() === "multi-browse"',
    '[class.carousel-hero]': 'layout() === "hero"',
    '[class.carousel-uncontained]': 'layout() === "uncontained"',
    '[class.carousel-multi-aspect]': 'layout() === "multi-aspect"',
    '[class.carousel-full-screen]': 'layout() === "full-screen"',
    '[class.carousel-centered]': 'alignment() === "center"',
    '[class.carousel-reduced-motion]': 'reducedMotion()',
    '[attr.role]': 'ariaLabel() || ariaLabelledby() ? "region" : "group"',
    '[attr.aria-roledescription]': 'texts().roleDescription',
    '[attr.aria-label]': 'ariaLabel()',
    '[attr.aria-labelledby]': 'ariaLabelledby()',
    '(keydown)': 'onKeydown($event)',
    '(focusin)': 'onFocusIn($event)',
  },
  template: `
    <div #viewport class="carousel-viewport"
      [class.carousel-snapping]="snap() && !dragging()"
      [class.carousel-dragging]="dragging()"
      (scroll)="onScroll()"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerUp($event)">
      <div class="carousel-track"
        [style.inline-size.px]="trackSize()"
        [style.padding-inline-start.px]="layout() === 'multi-aspect' ? contentPadding() : null"
        [style.gap.px]="keylineLayout() ? null : itemSpacing()">
        @for (point of snapPoints(); track $index) {
          <span class="carousel-snap-point" aria-hidden="true"
            [class.carousel-snap-stop]="singleAdvance()"
            [style.inset-inline-start.px]="point"></span>
        }
        <ng-content />
      </div>
    </div>
  `,
  styleUrl: './carousel.scss',
})
export class Carousel implements CarouselParent {
  private readonly defaults = inject(CAROUSEL_DEFAULT_OPTIONS, { optional: true }) ?? {};
  private readonly intl = inject(CarouselIntl);
  private readonly dir = inject(Directionality);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * - `multi-browse`: large, medium and small items, to browse many at once (photos).
   * - `hero`: one large item and a small one; with `alignment="center"`, a small one on each side.
   * - `uncontained`: items of one size flowing past the edge; room for text around them.
   * - `multi-aspect`: uncontained items of various widths (`aspectRatio` on each item).
   * - `full-screen`: one edge-to-edge item at a time, scrolling vertically.
   */
  readonly layout = input<CarouselLayout>(this.defaults.layout ?? 'multi-browse');
  /** Start-aligned, or centered (most common with `hero`). */
  readonly alignment = input<'start' | 'center'>(this.defaults.alignment ?? 'start');
  /**
   * Size of the large items in pixels: preferred size for `multi-browse` and `hero` (adjusted to
   * fit), exact size for `uncontained`. Hero items fill the carousel when it is not set.
   */
  readonly itemSize = input<number | null, unknown>(this.defaults.itemSize ?? null, {
    transform: (v: unknown) => (v === null || v === undefined || v === '' ? null : numberAttribute(v)),
  });
  /** Space between items, in pixels: 8, or 16 for `full-screen`. */
  readonly itemSpacingInput = input<number | null, unknown>(this.defaults.itemSpacing ?? null, {
    alias: 'itemSpacing',
    transform: (v: unknown) => (v === null || v === undefined || v === '' ? null : numberAttribute(v)),
  });
  /** Padding before the first item and after the last one, which items cross as they scroll: 16, or 0 for `full-screen`. */
  readonly contentPaddingInput = input<number | null, unknown>(this.defaults.contentPadding ?? null, {
    alias: 'contentPadding',
    transform: (v: unknown) => (v === null || v === undefined || v === '' ? null : numberAttribute(v)),
  });
  /**
   * Snap items into place when the scroll ends. On by default, except for `uncontained` and
   * `multi-aspect`; `full-screen` always snaps.
   */
  readonly snapInput = input<boolean | null, unknown>(null, {
    alias: 'snap',
    transform: (v: unknown) => (v === null || v === undefined ? null : booleanAttribute(v)),
  });
  readonly minSmallItemSize = input(MIN_SMALL_ITEM_SIZE, { transform: numberAttribute });
  readonly maxSmallItemSize = input(MAX_SMALL_ITEM_SIZE, { transform: numberAttribute });
  readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });
  readonly ariaLabelledby = input<string | null>(null, { alias: 'aria-labelledby' });

  /** Index of the item at the start of the focal range, as the carousel scrolls. */
  readonly activeIndexChange = output<number>();

  protected readonly items = contentChildren(CarouselItem);
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');

  protected readonly texts = toSignal(this.intl.changes.pipe(startWith(null), map(() => ({ ...this.intl }))), {
    requireSync: true,
  });
  private readonly rtl = computed(() => this.dir.valueSignal() === 'rtl');

  /** Size of the viewport along the scrolling axis. */
  private readonly viewportSize = signal(0);
  /** Scroll position from the start, positive in RTL too. */
  private readonly scrollOffset = signal(0);
  protected readonly dragging = signal(false);
  protected readonly reducedMotion = signal(false);

  readonly vertical = computed(() => this.layout() === 'full-screen');
  readonly multiAspect = computed(() => this.layout() === 'multi-aspect');
  readonly itemRoleDescription = computed(() => this.texts().itemRoleDescription);
  protected readonly keylineLayout = computed(() => ['multi-browse', 'hero', 'uncontained'].includes(this.layout()));
  protected readonly singleAdvance = computed(() => this.layout() === 'hero' || this.layout() === 'full-screen');

  readonly itemSpacing = computed(() => this.itemSpacingInput() ?? (this.layout() === 'full-screen' ? 16 : 8));
  readonly contentPadding = computed(() => this.contentPaddingInput() ?? (this.layout() === 'full-screen' ? 0 : 16));
  readonly snap = computed(() => {
    const layout = this.layout();
    if (layout === 'full-screen') {
      return true;
    }
    return this.snapInput() ?? !(layout === 'uncontained' || layout === 'multi-aspect');
  });

  /** Keylines and their shifts for the current size, or null outside the keyline layouts. */
  readonly strategy = computed<Strategy | null>(() => {
    if (!this.keylineLayout()) {
      return null;
    }
    const size = this.viewportSize();
    const spacing = this.itemSpacing();
    const count = this.items().length;
    const padding = this.contentPadding();
    const itemSize = this.itemSize() ?? DEFAULT_ITEM_SIZE[this.layout()];
    const alignment = this.alignment();
    let keylines: KeylineList;
    switch (this.layout()) {
      case 'hero':
        keylines = heroKeylineList({
          carouselMainAxisSize: size,
          preferredItemSize: itemSize,
          itemSpacing: spacing,
          itemCount: count,
          alignment,
          minSmallItemSize: this.minSmallItemSize(),
          maxSmallItemSize: this.maxSmallItemSize(),
        });
        break;
      case 'uncontained':
        keylines = uncontainedKeylineList({ carouselMainAxisSize: size, itemSize: itemSize ?? 240, itemSpacing: spacing, alignment });
        break;
      default:
        keylines = multiBrowseKeylineList({
          carouselMainAxisSize: size,
          preferredItemSize: itemSize ?? 186,
          itemSpacing: spacing,
          itemCount: count,
          alignment,
          minSmallItemSize: this.minSmallItemSize(),
          maxSmallItemSize: this.maxSmallItemSize(),
        });
    }
    const strategy = new Strategy(keylines, size, spacing, padding, padding);
    return strategy.isValid ? strategy : null;
  });

  protected readonly trackSize = computed(() => {
    const strategy = this.strategy();
    const count = this.items().length;
    return strategy ? strategy.itemMainAxisSize * count + strategy.itemSpacing * Math.max(0, count - 1) : null;
  });

  /** Scroll positions where items rest. */
  readonly snapPoints = computed(() => {
    const strategy = this.strategy();
    if (!strategy || !this.snap()) {
      return [];
    }
    const count = this.items().length;
    const points = new Set<number>();
    for (let i = 0; i < count; i++) {
      // Rounded: two items resting a fraction of a pixel apart share one point.
      points.add(Math.round(this.restingOffset(strategy, i, count)));
    }
    return [...points].sort((a, b) => a - b);
  });

  private readonly layouts = computed<(CarouselItemLayout | null)[]>(() => {
    const items = this.items();
    const count = items.length;
    const strategy = this.strategy();
    if (!strategy) {
      return items.map((_, index) => ({
        index,
        count,
        start: null,
        size: null,
        translation: 0,
        maskSize: null,
        progress: 1,
        sizeClass: 'large' as const,
        zIndex: 0,
      }));
    }
    const scroll = this.scrollOffset();
    const itemSize = strategy.itemMainAxisSize;
    const step = itemSize + strategy.itemSpacing;
    const rtl = this.rtl();
    const active = this.activeIndex();
    if (this.reducedMotion()) {
      // No resizing nor parallax: every item at the large size, in its slot.
      return items.map((_, index) => ({
        index, count, start: index * step, size: itemSize, translation: 0, maskSize: itemSize,
        progress: 1, sizeClass: 'large' as const, zIndex: count - Math.abs(index - active),
      }));
    }
    const keylines = strategy.getKeylineListForScrollOffset(scroll, maxScrollOffset(strategy, count));
    const range = strategy.maxItemSize - strategy.minItemSize;
    // Large: the largest size of the moment (smaller at both ends, by the content padding).
    const largeSize = keylines.maxSize;
    return items.map((_, index) => {
      const placement = placeItem(strategy, keylines, index, scroll);
      const progress = range > 0 ? Math.min(1, Math.max(0, (placement.size - strategy.minItemSize) / range)) : 1;
      const sizeClass = placement.size >= largeSize - 0.5 ? 'large' : placement.size <= this.maxSmallItemSize() + 0.5 ? 'small' : 'medium';
      return {
        index,
        count,
        start: index * step,
        size: itemSize,
        translation: rtl ? -placement.translation : placement.translation,
        maskSize: placement.size,
        progress,
        sizeClass,
        zIndex: count - Math.abs(index - active),
      };
    });
  });

  /** Item at the start of the focal range. */
  readonly activeIndex = computed(() => {
    const count = this.items().length;
    if (!count) {
      return 0;
    }
    const scroll = this.scrollOffset();
    const strategy = this.strategy();
    if (strategy) {
      let best = 0;
      let bestDistance = Infinity;
      for (let i = 0; i < count; i++) {
        const distance = Math.abs(this.restingOffset(strategy, i, count) - scroll);
        if (distance < bestDistance - 0.5) {
          best = i;
          bestDistance = distance;
        }
      }
      return best;
    }
    // Laid out by the browser: the first item whose middle is past the start.
    const items = this.items();
    for (let i = 0; i < count; i++) {
      const el = items[i].elementRef.nativeElement;
      const start = this.vertical() ? el.offsetTop : this.inlineStartOf(el);
      const size = this.vertical() ? el.offsetHeight : el.offsetWidth;
      if (start + size / 2 > scroll + (this.vertical() ? 0 : this.contentPadding())) {
        return i;
      }
    }
    return count - 1;
  });

  private readonly layoutSignals = new WeakMap<CarouselItem, Signal<CarouselItemLayout | null>>();
  private readonly labelSignals = new WeakMap<CarouselItem, Signal<string>>();
  private drag: {
    pointerId: number;
    start: number;
    startScroll: number;
    startIndex: number;
    moved: boolean;
    last: number;
    lastTime: number;
    velocity: number;
  } | null = null;
  private suppressClick = false;
  /** A press is under way: the focus it gives an item must not scroll the carousel. */
  private pressing = false;

  constructor() {
    afterNextRender(() => {
      const viewport = this.viewport().nativeElement;
      const measure = () => this.viewportSize.set(this.vertical() ? viewport.clientHeight : viewport.clientWidth);
      measure();
      this.onScroll();
      // Capture phase: decides before the item's own (click) whether that click happens.
      const onClick = (event: MouseEvent) => this.onClickCapture(event);
      viewport.addEventListener('click', onClick, true);
      this.destroyRef.onDestroy(() => viewport.removeEventListener('click', onClick, true));
      if (typeof ResizeObserver === 'function') {
        const observer = new ResizeObserver(() => measure());
        observer.observe(viewport);
        this.destroyRef.onDestroy(() => observer.disconnect());
      }
      if (typeof matchMedia === 'function') {
        const query = matchMedia('(prefers-reduced-motion: reduce)');
        this.reducedMotion.set(query.matches);
        const listener = (e: MediaQueryListEvent) => this.reducedMotion.set(e.matches);
        query.addEventListener?.('change', listener);
        this.destroyRef.onDestroy(() => query.removeEventListener?.('change', listener));
      }
    });
    // Layout or size changed: measure again, and keep the active item in place.
    effect(() => {
      this.layout();
      untracked(() => {
        const viewport = this.viewport().nativeElement;
        this.viewportSize.set(this.vertical() ? viewport.clientHeight : viewport.clientWidth);
      });
    });
    let lastActive = -1;
    effect(() => {
      const active = this.activeIndex();
      if (active !== lastActive) {
        lastActive = active;
        untracked(() => this.activeIndexChange.emit(active));
      }
    });
  }

  layoutOf(item: CarouselItem): Signal<CarouselItemLayout | null> {
    let layout = this.layoutSignals.get(item);
    if (!layout) {
      layout = computed(() => {
        const index = this.items().indexOf(item);
        return index < 0 ? null : (this.layouts()[index] ?? null);
      });
      this.layoutSignals.set(item, layout);
    }
    return layout;
  }

  labelOf(item: CarouselItem): Signal<string> {
    let label = this.labelSignals.get(item);
    if (!label) {
      label = computed(() => {
        const items = this.items();
        return this.texts().itemLabel(items.indexOf(item), items.length, item.label());
      });
      this.labelSignals.set(item, label);
    }
    return label;
  }

  /** Scrolls so that item `index` rests in the focal range. */
  scrollToItem(index: number, behavior: ScrollBehavior = 'smooth'): void {
    const count = this.items().length;
    if (!count) {
      return;
    }
    index = Math.max(0, Math.min(count - 1, index));
    this.scrollToOffset(this.offsetOfItem(index), behavior);
  }

  next(): void {
    this.scrollToItem(this.activeIndex() + 1);
  }

  previous(): void {
    this.scrollToItem(this.activeIndex() - 1);
  }

  // ------------------------------------------------------------------ scrolling

  protected onScroll(): void {
    const viewport = this.viewport().nativeElement;
    this.scrollOffset.set(this.vertical() ? viewport.scrollTop : Math.abs(viewport.scrollLeft));
  }

  private scrollToOffset(offset: number, behavior: ScrollBehavior): void {
    const viewport = this.viewport().nativeElement;
    if (this.reducedMotion()) {
      behavior = 'instant';
    }
    if (typeof viewport.scrollTo !== 'function') {
      return;
    }
    if (this.vertical()) {
      viewport.scrollTo({ top: offset, behavior });
    } else {
      viewport.scrollTo({ left: this.rtl() ? -offset : offset, behavior });
    }
  }

  /** Scroll position where item `index` rests. */
  private offsetOfItem(index: number): number {
    const strategy = this.strategy();
    const count = this.items().length;
    if (strategy) {
      return this.restingOffset(strategy, index, count);
    }
    const el = this.items()[index].elementRef.nativeElement;
    if (this.vertical()) {
      return el.offsetTop;
    }
    return Math.max(0, this.inlineStartOf(el) - this.contentPadding());
  }

  private restingOffset(strategy: Strategy, index: number, count: number): number {
    return this.reducedMotion() ? this.plainOffset(strategy, index, count) : snapScrollOffset(strategy, index, count);
  }

  /** Reduced motion: items in their slots, the active one at the start. */
  private plainOffset(strategy: Strategy, index: number, count: number): number {
    return Math.min(index * (strategy.itemMainAxisSize + strategy.itemSpacing), maxScrollOffset(strategy, count));
  }

  /** Distance of an element from the start of the track, in RTL too. */
  private inlineStartOf(el: HTMLElement): number {
    if (!this.rtl()) {
      return el.offsetLeft;
    }
    const track = el.offsetParent as HTMLElement | null;
    return (track?.clientWidth ?? 0) - el.offsetLeft - el.offsetWidth;
  }

  // ------------------------------------------------------------------ mouse drag

  protected onPointerDown(event: PointerEvent): void {
    // The browser focuses the pressed item in this same task; the flag outlives that focus only.
    this.pressing = true;
    setTimeout(() => (this.pressing = false));
    if (event.pointerType !== 'mouse' || event.button !== 0) {
      return;
    }
    const position = this.vertical() ? event.clientY : event.clientX;
    this.drag = {
      pointerId: event.pointerId,
      start: position,
      startScroll: this.scrollOffset(),
      startIndex: this.activeIndex(),
      moved: false,
      last: position,
      lastTime: event.timeStamp,
      velocity: 0,
    };
  }

  protected onPointerMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const position = this.vertical() ? event.clientY : event.clientX;
    let delta = position - drag.start;
    if (!drag.moved) {
      if (Math.abs(delta) < DRAG_THRESHOLD) {
        return;
      }
      drag.moved = true;
      this.dragging.set(true);
      try {
        this.viewport().nativeElement.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer: the drag works without capture.
      }
    }
    const dt = Math.max(1, event.timeStamp - drag.lastTime);
    drag.velocity = (position - drag.last) / dt;
    drag.last = position;
    drag.lastTime = event.timeStamp;
    if (!this.vertical() && this.rtl()) {
      delta = -delta;
    }
    const offset = Math.max(0, drag.startScroll - delta);
    const viewport = this.viewport().nativeElement;
    if (this.vertical()) {
      viewport.scrollTop = offset;
    } else {
      viewport.scrollLeft = this.rtl() ? -offset : offset;
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    this.drag = null;
    if (!drag.moved) {
      return;
    }
    this.suppressClick = true;
    // A flick carries on a little, in proportion to its speed; not after a pause.
    let velocity = event.timeStamp - drag.lastTime > 80 ? 0 : drag.velocity;
    if (!this.vertical() && this.rtl()) {
      velocity = -velocity;
    }
    // At most one viewport further.
    const fling = Math.max(-1, Math.min(1, velocity * 300 / Math.max(1, this.viewportSize()))) * this.viewportSize();
    const target = this.scrollOffset() - fling;
    this.dragging.set(false);
    if (!this.snap()) {
      this.scrollToOffset(Math.max(0, target), 'smooth');
      return;
    }
    let index = this.nearestIndex(target);
    if (this.singleAdvance()) {
      // One item at a time.
      index = Math.max(drag.startIndex - 1, Math.min(drag.startIndex + 1, index));
    }
    this.scrollToItem(index);
  }

  /**
   * A drag does not click the item it started on. A click without a drag brings a medium or
   * small item into the focal range, and still clicks it.
   */
  private onClickCapture(event: MouseEvent): void {
    if (this.suppressClick) {
      this.suppressClick = false;
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    const element = (event.target as Element | null)?.closest('carousel-item');
    const index = this.items().findIndex(item => item.elementRef.nativeElement === element);
    if (index >= 0 && !this.items()[index].disabled() && this.layouts()[index]?.sizeClass !== 'large') {
      this.scrollToItem(index);
    }
  }

  private nearestIndex(offset: number): number {
    const count = this.items().length;
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < count; i++) {
      const distance = Math.abs(this.offsetOfItem(i) - offset);
      if (distance < bestDistance - 0.5) {
        best = i;
        bestDistance = distance;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ keyboard

  /** An item focused from the keyboard scrolls into the focal range; one pressed stays where it is. */
  protected onFocusIn(event: FocusEvent): void {
    const index = this.indexOf(event.target);
    if (index >= 0 && index !== this.activeIndex() && !this.pressing) {
      this.scrollToItem(index);
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    const index = this.indexOf(event.target);
    if (index < 0) {
      return;
    }
    const items = this.items();
    const vertical = this.vertical();
    const forward = vertical ? 'ArrowDown' : this.rtl() ? 'ArrowLeft' : 'ArrowRight';
    const backward = vertical ? 'ArrowUp' : this.rtl() ? 'ArrowRight' : 'ArrowLeft';
    let target = -1;
    switch (event.key) {
      case forward: target = this.enabledFrom(index + 1, 1); break;
      case backward: target = this.enabledFrom(index - 1, -1); break;
      case 'Home': target = this.enabledFrom(0, 1); break;
      case 'End': target = this.enabledFrom(items.length - 1, -1); break;
      case 'ArrowDown':
      case 'ArrowUp':
        // Horizontal carousel: up and down leave it, to the element before or after.
        event.preventDefault();
        this.leave(event.key === 'ArrowDown' ? 1 : -1);
        return;
      case 'Enter':
      case ' ':
        if (event.target === items[index].elementRef.nativeElement) {
          event.preventDefault();
          items[index].elementRef.nativeElement.click();
        }
        return;
      default:
        return;
    }
    event.preventDefault();
    if (target >= 0) {
      items[target].focus({ preventScroll: true });
    }
  }

  private indexOf(target: EventTarget | null): number {
    return this.items().findIndex(item => item.elementRef.nativeElement === target);
  }

  private enabledFrom(start: number, step: 1 | -1): number {
    const items = this.items();
    for (let i = start; i >= 0 && i < items.length; i += step) {
      if (!items[i].disabled()) {
        return i;
      }
    }
    return -1;
  }

  /** Focuses the first focusable element after (1) or before (-1) the carousel. */
  private leave(direction: 1 | -1): void {
    const host = this.host.nativeElement;
    const candidates = Array.from(host.ownerDocument.querySelectorAll<HTMLElement>(TABBABLE)).filter(
      el => !host.contains(el) && (el.checkVisibility?.() ?? true),
    );
    const target = direction > 0
      ? candidates.find(el => host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
      : candidates.reverse().find(el => host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
    target?.focus();
  }
}

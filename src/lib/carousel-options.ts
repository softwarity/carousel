import { InjectionToken, Provider } from '@angular/core';

/** The six M3 layouts; center-aligned hero is `hero` with `alignment="center"`. */
export type CarouselLayout = 'multi-browse' | 'hero' | 'uncontained' | 'multi-aspect' | 'full-screen';

/** Defaults of every carousel of the application. */
export interface CarouselOptions {
  layout?: CarouselLayout;
  alignment?: 'start' | 'center';
  /** Size of the large items, in pixels. */
  itemSize?: number | null;
  /** Space between items, in pixels. */
  itemSpacing?: number;
  /** Padding before the first item and after the last one, in pixels. */
  contentPadding?: number;
}

export const CAROUSEL_DEFAULT_OPTIONS = new InjectionToken<CarouselOptions>('CAROUSEL_DEFAULT_OPTIONS');

export function provideCarouselOptions(options: CarouselOptions): Provider {
  return { provide: CAROUSEL_DEFAULT_OPTIONS, useValue: options };
}

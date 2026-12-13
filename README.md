<p align="center">
  <a href="https://www.softwarity.io/">
    <img src="https://www.softwarity.io/img/softwarity.svg" alt="Softwarity" height="60">
  </a>
</p>

# @softwarity/carousel

<p align="center">
  <a href="https://www.npmjs.com/package/@softwarity/carousel">
    <img src="https://img.shields.io/npm/v/@softwarity/carousel?color=blue&label=npm" alt="npm version">
  </a>
  <a href="https://github.com/softwarity/carousel/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="license">
  </a>
</p>

Material Design 3 carousel for Angular: the six M3 layouts, with items that resize, mask with a parallax effect and snap into place as they scroll.

**[Live Demo](https://softwarity.github.io/carousel/)**

<p align="center">
  <a href="https://softwarity.github.io/carousel/">
    <img src="assets/layouts.png" alt="Carousel layouts" width="800">
  </a>
</p>

## Features

- **The six M3 layouts** — multi-browse, uncontained, uncontained multi-aspect ratio, hero, center-aligned hero, full-screen
- **Same arrangement as Android** — large, medium and small items computed by a port of the Compose Material 3 carousel
- **Parallax** — content keeps the item's full size and is masked as the item shrinks
- **Snap scrolling** — native scrolling (touch, trackpad, wheel) snapping to the layout; one item at a time for hero and full-screen; mouse drag too
- **Adaptive** — more items as the carousel widens; text can follow each item's size (`data-size`, `--carousel-item-progress`)
- **Accessible** — named items ("Canyon, 2 of 10"), arrows between items, up and down to leave, reduced motion respected
- **Themeable** — follows `mat.theme()`; tokens named after the M3 `carousel-item` tokens

## Installation

```bash
npm install @softwarity/carousel
```

Requires Angular and Angular Material 22+.

## Usage

```typescript
import { Carousel, CarouselItem } from '@softwarity/carousel';

@Component({
  imports: [Carousel, CarouselItem],
  templateUrl: './app.component.html'
})
export class AppComponent {}
```

```html
<carousel layout="multi-browse" [itemSize]="186" aria-label="Photos">
  @for (photo of photos; track photo.id) {
    <carousel-item [aria-label]="photo.title" (click)="open(photo)">
      <img [src]="photo.url" alt="">
    </carousel-item>
  }
</carousel>
```

Give the carousel a height (220px by default; `full-screen` fills its parent). An image or a video placed directly in an item covers it.

### Layouts

| Layout | Best for |
|---|---|
| `multi-browse` | Browsing many visual items at once, like photos. Snaps. |
| `uncontained` | Items of one size flowing past the edge; text above or below them. Scrolls freely. |
| `multi-aspect` | Uncontained items of various widths (`aspectRatio` on each item, 9:16 to 16:9). |
| `hero` | One large item at a time and a peek at the next. With `alignment="center"`: a peek on each side. |
| `full-screen` | One edge-to-edge item at a time, scrolling vertically: feeds, immersive content. |

### API — `carousel`

| Input | Type | Default | Description |
|---|---|---|---|
| `layout` | `'multi-browse' \| 'hero' \| 'uncontained' \| 'multi-aspect' \| 'full-screen'` | `'multi-browse'` | One of the M3 layouts. |
| `alignment` | `'start' \| 'center'` | `'start'` | Centered: large items in the middle, smaller ones on both sides. |
| `itemSize` | `number` | 186 multi-browse, 240 uncontained, full width hero | Size of the large items in pixels: preferred size (adjusted to fit) for multi-browse and hero, exact size for uncontained. |
| `itemSpacing` | `number` | 8, 16 full-screen | Space between items. |
| `contentPadding` | `number` | 16, 0 full-screen | Padding before the first item and after the last; items cross it as they scroll. |
| `snap` | `boolean` | off for uncontained layouts | Snap items into place. Full-screen always snaps. |
| `minSmallItemSize`, `maxSmallItemSize` | `number` | 40, 56 | Range of the small items. |
| `aria-label`, `aria-labelledby` | `string` | — | Name of the carousel. |

`(activeIndexChange)` and the `activeIndex` signal give the first item of the focal range; `scrollToItem(index)`, `next()` and `previous()` scroll.

### API — `carousel-item`

| Input | Type | Description |
|---|---|---|
| `aria-label` | `string` | Read before the position: *Canyon, 2 of 10*. |
| `aspectRatio` | `number \| string` | `multi-aspect` only: `16/9`, `'9:16'`, `1`… |
| `outlined` | `boolean` | Adds an outline. |
| `disabled` | `boolean` | Dimmed, skipped by the keyboard. |

Items take `(click)`; <kbd>Enter</kbd> and <kbd>Space</kbd> click them too. Each item carries `data-size="large|medium|small"` and `--carousel-item-progress` (0 to 1) to adapt brief text to its size.

### Accessibility

On a page that scrolls vertically, add a way to see every item without scrolling sideways (not needed for full-screen): a *Show all* button below the carousel, or an arrow next to its header. With reduced motion, items keep the large size and the parallax stops.

| Key | Action |
|---|---|
| <kbd>Tab</kbd> | First item, then the next ones; the focused item scrolls into view |
| <kbd>←</kbd> <kbd>→</kbd> | Previous / next item (<kbd>↑</kbd> <kbd>↓</kbd> in full-screen) |
| <kbd>↑</kbd> <kbd>↓</kbd> | Leave the carousel |
| <kbd>Home</kbd> <kbd>End</kbd> | First / last item |
| <kbd>Space</kbd> <kbd>Enter</kbd> | Activate the item |

### Defaults, texts and theme

```typescript
providers: [
  provideCarouselOptions({ layout: 'hero', itemSpacing: 12 }),
  { provide: CarouselIntl, useClass: MyCarouselIntl },
]
```

```scss
@use '@softwarity/carousel/carousel-theme' as carousel;

:root {
  @include carousel.overrides((
    item-container-shape: 16px,
    item-focus-indicator-color: #006a6a,
  ));
}
```

Tokens: `item-container-color`, `item-container-shape`, `item-pressed-container-shape`, `item-hover-container-elevation-shadow`, `item-outline-color`, `item-outline-width`, `item-state-layer-color`, `item-hover-state-layer-opacity`, `item-focus-state-layer-opacity`, `item-pressed-state-layer-opacity`, `item-focus-indicator-color`, `item-focus-indicator-thickness`, `item-focus-indicator-offset`, `item-disabled-container-opacity` — also as CSS variables `--carousel-<token>`.

## License

Apache-2.0

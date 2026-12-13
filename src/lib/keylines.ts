/**
 * Layout engine of the carousel: a port of the Material 3 Compose carousel (keylines, arrangements,
 * shifting strategy). Pure functions, in pixels, along the scrolling axis.
 *
 * A keyline is a point of the viewport where an item whose center sits there takes a given size.
 * Items between two keylines interpolate their size and position; the keylines themselves shift at
 * the start and the end of the list so that the first and the last items can become large.
 */

export interface Keyline {
  /** Size of an item whose center is at `offset`. */
  size: number;
  /** Where, in the viewport, the item's center is drawn. */
  offset: number;
  /** Where the item's center would be if all items were laid end to end at full size. */
  unadjustedOffset: number;
  isFocal: boolean;
  isAnchor: boolean;
  isPivot: boolean;
  /** How far the item bleeds out of the viewport. */
  cutoff: number;
}

export type CarouselAlignment = 'start' | 'center' | 'end';

/** Small items: 40 to 56dp. */
export const MIN_SMALL_ITEM_SIZE = 40;
export const MAX_SMALL_ITEM_SIZE = 56;
/** Size of the off-screen keylines that items enter from and leave to. */
const ANCHOR_SIZE = 10;
const MEDIUM_LARGE_ITEM_DIFF_THRESHOLD = 0.85;
const MEDIUM_ITEM_FLEX_PERCENTAGE = 0.1;

const lerpNumber = (a: number, b: number, f: number) => a + (b - a) * f;

/** A list of keylines, with what the strategy needs to know about it. */
export class KeylineList {
  readonly minSize: number;
  readonly maxSize: number;
  readonly pivotIndex: number;
  readonly firstNonAnchorIndex: number;
  readonly lastNonAnchorIndex: number;
  readonly firstFocalIndex: number;
  readonly lastFocalIndex: number;

  constructor(readonly keylines: readonly Keyline[]) {
    this.minSize = keylines.length ? Math.min(...keylines.map(k => k.size)) : Number.MAX_VALUE;
    this.maxSize = keylines.length ? Math.max(...keylines.map(k => k.size)) : 0;
    this.pivotIndex = keylines.findIndex(k => k.isPivot);
    this.firstNonAnchorIndex = keylines.findIndex(k => !k.isAnchor);
    this.lastNonAnchorIndex = findLastIndex(keylines, k => !k.isAnchor);
    this.firstFocalIndex = keylines.findIndex(k => k.isFocal);
    this.lastFocalIndex = findLastIndex(keylines, k => k.isFocal);
  }

  get length(): number { return this.keylines.length; }
  get lastIndex(): number { return this.keylines.length - 1; }
  get isEmpty(): boolean { return this.keylines.length === 0; }
  at(i: number): Keyline { return this.keylines[i]; }
  get first(): Keyline { return this.keylines[0]; }
  get last(): Keyline { return this.keylines[this.keylines.length - 1]; }
  get pivot(): Keyline { return this.keylines[this.pivotIndex]; }
  get firstNonAnchor(): Keyline { return this.keylines[this.firstNonAnchorIndex]; }
  get lastNonAnchor(): Keyline { return this.keylines[this.lastNonAnchorIndex]; }
  get firstFocal(): Keyline { return this.keylines[this.firstFocalIndex]; }
  get lastFocal(): Keyline { return this.keylines[this.lastFocalIndex]; }
  get focalCount(): number { return this.lastFocalIndex - this.firstFocalIndex + 1; }

  isFirstFocalItemAtStartOfContainer(): boolean {
    const firstFocal = this.firstFocal;
    return firstFocal.offset - firstFocal.size / 2 >= 0 && firstFocal === this.firstNonAnchor;
  }

  isLastFocalItemAtEndOfContainer(carouselMainAxisSize: number): boolean {
    const lastFocal = this.lastFocal;
    return lastFocal.offset + lastFocal.size / 2 <= carouselMainAxisSize && lastFocal === this.lastNonAnchor;
  }

  firstIndexAfterFocalRangeWithSize(size: number): number {
    for (let i = this.lastFocalIndex; i <= this.lastIndex; i++) {
      if (this.keylines[i].size === size) {
        return i;
      }
    }
    return this.lastIndex;
  }

  lastIndexBeforeFocalRangeWithSize(size: number): number {
    for (let i = this.firstFocalIndex - 1; i >= 0; i--) {
      if (this.keylines[i].size === size) {
        return i;
      }
    }
    return 0;
  }

  /** Last keyline whose unadjusted offset is before `unadjustedOffset`, or the first one. */
  getKeylineBefore(unadjustedOffset: number): Keyline {
    for (let i = this.keylines.length - 1; i >= 0; i--) {
      if (this.keylines[i].unadjustedOffset < unadjustedOffset) {
        return this.keylines[i];
      }
    }
    return this.first;
  }

  /** First keyline whose unadjusted offset is at or after `unadjustedOffset`, or the last one. */
  getKeylineAfter(unadjustedOffset: number): Keyline {
    return this.keylines.find(k => k.unadjustedOffset >= unadjustedOffset) ?? this.last;
  }
}

export const EMPTY_KEYLINES = new KeylineList([]);

function findLastIndex<T>(list: readonly T[], predicate: (t: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) {
    if (predicate(list[i])) {
      return i;
    }
  }
  return -1;
}

interface TmpKeyline {
  size: number;
  isAnchor: boolean;
}

/** Builds a keyline list from sizes, in order: `add(size)`, `add(size, true)` for anchors. */
class KeylineListBuilder {
  private firstFocalIndex = -1;
  private focalItemSize = 0;
  readonly tmp: TmpKeyline[] = [];

  add(size: number, isAnchor = false): void {
    this.tmp.push({ size, isAnchor });
    // The first focal item is the first of the largest items.
    if (!isAnchor && size > this.focalItemSize) {
      this.firstFocalIndex = this.tmp.length - 1;
      this.focalItemSize = size;
    }
  }

  private findLastFocalIndex(): number {
    if (this.firstFocalIndex < 0) {
      return -1;
    }
    let last = this.firstFocalIndex;
    while (last < this.tmp.length - 1 && this.tmp[last + 1].size === this.focalItemSize) {
      last++;
    }
    return last;
  }

  createWithAlignment(carouselMainAxisSize: number, itemSpacing: number, alignment: CarouselAlignment): KeylineList {
    const lastFocalIndex = this.findLastFocalIndex();
    const focalItemCount = lastFocalIndex - this.firstFocalIndex;
    let pivotOffset: number;
    if (alignment === 'center') {
      const itemSpacingSplit = itemSpacing === 0 || focalItemCount % 2 === 0 ? 0 : itemSpacing / 2;
      const itemSpaceCounts = Math.trunc(focalItemCount / 2) * itemSpacing;
      pivotOffset = carouselMainAxisSize / 2 - (this.focalItemSize / 2) * focalItemCount - itemSpacingSplit - itemSpaceCounts;
    } else if (alignment === 'end') {
      pivotOffset = carouselMainAxisSize - this.focalItemSize / 2;
    } else {
      pivotOffset = this.focalItemSize / 2;
    }
    return new KeylineList(this.createKeylinesWithPivot(this.firstFocalIndex, pivotOffset, lastFocalIndex, carouselMainAxisSize, itemSpacing));
  }

  createWithPivot(carouselMainAxisSize: number, itemSpacing: number, pivotIndex: number, pivotOffset: number): KeylineList {
    return new KeylineList(this.createKeylinesWithPivot(pivotIndex, pivotOffset, this.findLastFocalIndex(), carouselMainAxisSize, itemSpacing));
  }

  private createKeylinesWithPivot(
    pivotIndex: number,
    pivotOffset: number,
    lastFocalIndex: number,
    carouselMainAxisSize: number,
    itemSpacing: number,
  ): Keyline[] {
    const tmp = this.tmp;
    if (!tmp.length || pivotIndex < 0 || pivotIndex >= tmp.length) {
      return [];
    }
    const firstFocalIndex = this.firstFocalIndex;
    const itemMainAxisSize = this.focalItemSize;
    const isFocal = (i: number) => i >= firstFocalIndex && i <= lastFocalIndex;
    const pivot = tmp[pivotIndex];
    const keylines: Keyline[] = [];

    let pivotCutoff = 0;
    if (isCutoffLeft(pivot.size, pivotOffset)) {
      pivotCutoff = pivotOffset - pivot.size / 2;
    } else if (isCutoffRight(pivot.size, pivotOffset, carouselMainAxisSize)) {
      pivotCutoff = pivotOffset + pivot.size / 2 - carouselMainAxisSize;
    }
    keylines.push({
      size: pivot.size,
      offset: pivotOffset,
      unadjustedOffset: pivotOffset,
      isFocal: isFocal(pivotIndex),
      isAnchor: pivot.isAnchor,
      isPivot: true,
      cutoff: pivotCutoff,
    });

    let offset = pivotOffset - itemMainAxisSize / 2 - itemSpacing;
    let unadjustedOffset = pivotOffset - itemMainAxisSize / 2 - itemSpacing;
    for (let i = pivotIndex - 1; i >= 0; i--) {
      const k = tmp[i];
      const kOffset = offset - k.size / 2;
      const kUnadjusted = unadjustedOffset - itemMainAxisSize / 2;
      const cutoff = isCutoffLeft(k.size, kOffset) ? Math.abs(kOffset - k.size / 2) : 0;
      keylines.unshift({ size: k.size, offset: kOffset, unadjustedOffset: kUnadjusted, isFocal: isFocal(i), isAnchor: k.isAnchor, isPivot: false, cutoff });
      offset -= k.size + itemSpacing;
      unadjustedOffset -= itemMainAxisSize + itemSpacing;
    }

    offset = pivotOffset + itemMainAxisSize / 2 + itemSpacing;
    unadjustedOffset = pivotOffset + itemMainAxisSize / 2 + itemSpacing;
    for (let i = pivotIndex + 1; i < tmp.length; i++) {
      const k = tmp[i];
      const kOffset = offset + k.size / 2;
      const kUnadjusted = unadjustedOffset + itemMainAxisSize / 2;
      const cutoff = isCutoffRight(k.size, kOffset, carouselMainAxisSize) ? kOffset + k.size / 2 - carouselMainAxisSize : 0;
      keylines.push({ size: k.size, offset: kOffset, unadjustedOffset: kUnadjusted, isFocal: isFocal(i), isAnchor: k.isAnchor, isPivot: false, cutoff });
      offset += k.size + itemSpacing;
      unadjustedOffset += itemMainAxisSize + itemSpacing;
    }
    return keylines;
  }
}

function isCutoffLeft(size: number, offset: number): boolean {
  return offset - size / 2 < 0 && offset + size / 2 > 0;
}

function isCutoffRight(size: number, offset: number, carouselMainAxisSize: number): boolean {
  return offset - size / 2 < carouselMainAxisSize && offset + size / 2 > carouselMainAxisSize;
}

export function keylineListOf(
  carouselMainAxisSize: number,
  itemSpacing: number,
  alignment: CarouselAlignment,
  build: (b: { add(size: number, isAnchor?: boolean): void }) => void,
): KeylineList {
  const builder = new KeylineListBuilder();
  build(builder);
  return builder.createWithAlignment(carouselMainAxisSize, itemSpacing, alignment);
}

function keylineListWithPivot(
  carouselMainAxisSize: number,
  itemSpacing: number,
  pivotIndex: number,
  pivotOffset: number,
  build: (b: { add(size: number, isAnchor?: boolean): void }) => void,
): KeylineList {
  const builder = new KeylineListBuilder();
  build(builder);
  return builder.createWithPivot(carouselMainAxisSize, itemSpacing, pivotIndex, pivotOffset);
}

export function lerpKeyline(start: Keyline, end: Keyline, fraction: number): Keyline {
  return {
    size: lerpNumber(start.size, end.size, fraction),
    offset: lerpNumber(start.offset, end.offset, fraction),
    unadjustedOffset: lerpNumber(start.unadjustedOffset, end.unadjustedOffset, fraction),
    isFocal: fraction < 0.5 ? start.isFocal : end.isFocal,
    isAnchor: fraction < 0.5 ? start.isAnchor : end.isAnchor,
    isPivot: fraction < 0.5 ? start.isPivot : end.isPivot,
    cutoff: lerpNumber(start.cutoff, end.cutoff, fraction),
  };
}

function lerpKeylines(from: KeylineList, to: KeylineList, fraction: number): KeylineList {
  return new KeylineList(from.keylines.map((k, i) => lerpKeyline(k, to.at(i), fraction)));
}

// ------------------------------------------------------------------ arrangement

/** How many small, medium and large items fill the viewport, and at which sizes. */
export class Arrangement {
  constructor(
    private readonly priority: number,
    readonly smallSize: number,
    readonly smallCount: number,
    readonly mediumSize: number,
    readonly mediumCount: number,
    readonly largeSize: number,
    readonly largeCount: number,
  ) {}

  private isValid(): boolean {
    if (this.largeCount > 0 && this.smallCount > 0 && this.mediumCount > 0) {
      return this.largeSize > this.mediumSize && this.mediumSize > this.smallSize;
    }
    if (this.largeCount > 0 && this.smallCount > 0) {
      return this.largeSize > this.smallSize;
    }
    return true;
  }

  cost(targetLargeSize: number): number {
    return this.isValid() ? Math.abs(targetLargeSize - this.largeSize) * this.priority : Number.MAX_VALUE;
  }

  itemCount(): number {
    return this.largeCount + this.mediumCount + this.smallCount;
  }

  static findLowestCostArrangement(p: {
    availableSpace: number;
    itemSpacing: number;
    targetSmallSize: number;
    minSmallSize: number;
    maxSmallSize: number;
    smallCounts: number[];
    targetMediumSize: number;
    mediumCounts: number[];
    targetLargeSize: number;
    largeCounts: number[];
  }): Arrangement | null {
    let lowest: Arrangement | null = null;
    let priority = 1;
    for (const largeCount of p.largeCounts) {
      for (const mediumCount of p.mediumCounts) {
        for (const smallCount of p.smallCounts) {
          const arrangement = Arrangement.fit(priority, p, smallCount, mediumCount, largeCount);
          if (lowest === null || arrangement.cost(p.targetLargeSize) < lowest.cost(p.targetLargeSize)) {
            lowest = arrangement;
            if (lowest.cost(p.targetLargeSize) === 0) {
              return lowest;
            }
          }
          priority++;
        }
      }
    }
    return lowest;
  }

  private static fit(
    priority: number,
    p: { availableSpace: number; itemSpacing: number; targetSmallSize: number; minSmallSize: number; maxSmallSize: number; targetMediumSize: number; targetLargeSize: number },
    smallCount: number,
    mediumCount: number,
    largeCount: number,
  ): Arrangement {
    const totalItemCount = largeCount + mediumCount + smallCount;
    const space = p.availableSpace - (totalItemCount - 1) * p.itemSpacing;
    let smallSize = clamp(p.targetSmallSize, p.minSmallSize, p.maxSmallSize);
    const taken = p.targetLargeSize * largeCount + p.targetMediumSize * mediumCount + smallSize * smallCount;
    const delta = space - taken;
    // First resize the small items within their range to fit the space.
    if (smallCount > 0 && delta > 0) {
      smallSize += Math.min(delta / smallCount, p.maxSmallSize - smallSize);
    } else if (smallCount > 0 && delta < 0) {
      smallSize += Math.max(delta / smallCount, p.minSmallSize - smallSize);
    }
    smallSize = smallCount > 0 ? smallSize : 0;
    let largeSize = (space - (smallCount + mediumCount / 2) * smallSize) / (largeCount + mediumCount / 2);
    let mediumSize = (largeSize + smallSize) / 2;
    // Bring the large items back toward their target size with the medium items' flex.
    if (mediumCount > 0 && largeSize !== p.targetLargeSize) {
      const targetAdjustment = (p.targetLargeSize - largeSize) * largeCount;
      const availableMediumFlex = mediumSize * MEDIUM_ITEM_FLEX_PERCENTAGE * mediumCount;
      const distribute = Math.min(Math.abs(targetAdjustment), availableMediumFlex);
      if (targetAdjustment > 0) {
        mediumSize -= distribute / mediumCount;
        largeSize += distribute / largeCount;
      } else {
        mediumSize += distribute / mediumCount;
        largeSize -= distribute / largeCount;
      }
    }
    return new Arrangement(priority, smallSize, smallCount, mediumSize, mediumCount, largeSize, largeCount);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function range(from: number, to: number): number[] {
  // Descending, from `to` down to `from`: more large items are tried first.
  const counts: number[] = [];
  for (let i = to; i >= from; i--) {
    counts.push(i);
  }
  return counts;
}

// ------------------------------------------------------------------ layouts

/** Large, medium and small items: browsing many items at once. */
export function multiBrowseKeylineList(p: {
  carouselMainAxisSize: number;
  preferredItemSize: number;
  itemSpacing: number;
  itemCount: number;
  alignment?: CarouselAlignment;
  minSmallItemSize?: number;
  maxSmallItemSize?: number;
}): KeylineList {
  const { carouselMainAxisSize, preferredItemSize, itemSpacing, itemCount } = p;
  const minSmall = p.minSmallItemSize ?? MIN_SMALL_ITEM_SIZE;
  const maxSmall = p.maxSmallItemSize ?? MAX_SMALL_ITEM_SIZE;
  const centered = p.alignment === 'center';
  if (carouselMainAxisSize <= 0 || preferredItemSize <= 0) {
    return EMPTY_KEYLINES;
  }
  // Centered: the small and medium items go on both sides, so there are twice as many.
  let smallCounts = centered ? [2] : [1];
  const mediumCounts = centered ? [2, 0] : [1, 0];
  const targetLargeSize = Math.min(preferredItemSize, carouselMainAxisSize);
  const targetSmallSize = clamp(targetLargeSize / 3, minSmall, maxSmall);
  const targetMediumSize = (targetLargeSize + targetSmallSize) / 2;
  if (carouselMainAxisSize < minSmall * 2) {
    smallCounts = [0];
  }
  const minAvailableLargeSpace = carouselMainAxisSize - targetMediumSize * Math.max(...mediumCounts) - maxSmall * Math.max(...smallCounts);
  const minLargeCount = Math.max(1, Math.floor(minAvailableLargeSpace / targetLargeSize));
  const maxLargeCount = Math.ceil(carouselMainAxisSize / targetLargeSize);
  const largeCounts = range(minLargeCount, maxLargeCount);
  const base = {
    availableSpace: carouselMainAxisSize,
    itemSpacing,
    targetSmallSize,
    minSmallSize: minSmall,
    maxSmallSize: maxSmall,
    targetMediumSize,
    targetLargeSize,
    largeCounts,
  };
  let arrangement = Arrangement.findLowestCostArrangement({ ...base, smallCounts, mediumCounts });

  if (arrangement && arrangement.itemCount() > itemCount) {
    let surplus = arrangement.itemCount() - itemCount;
    let smallCount = arrangement.smallCount;
    let mediumCount = arrangement.mediumCount;
    const step = centered ? 2 : 1;
    while (surplus > 0) {
      if (smallCount > 0) {
        smallCount -= step;
      } else if (mediumCount > step) {
        // Keep a medium item, so the large items do not fill the whole carousel.
        mediumCount -= step;
      }
      surplus -= step;
    }
    arrangement = Arrangement.findLowestCostArrangement({ ...base, smallCounts: [Math.max(0, smallCount)], mediumCounts: [mediumCount] });
  }
  if (!arrangement) {
    return EMPTY_KEYLINES;
  }
  const anchor = ANCHOR_SIZE;
  return centered
    ? createCenterAlignedKeylineList(carouselMainAxisSize, itemSpacing, anchor, anchor, arrangement)
    : createLeftAlignedKeylineList(carouselMainAxisSize, itemSpacing, anchor, anchor, arrangement);
}

/** Items of one size that flow past the edge, the last one cut off. */
export function uncontainedKeylineList(p: {
  carouselMainAxisSize: number;
  itemSize: number;
  itemSpacing: number;
  alignment?: CarouselAlignment;
}): KeylineList {
  const { carouselMainAxisSize, itemSize, itemSpacing } = p;
  if (carouselMainAxisSize <= 0 || itemSize <= 0) {
    return EMPTY_KEYLINES;
  }
  const largeItemSize = Math.min(itemSize + itemSpacing, carouselMainAxisSize);
  const largeCount = Math.max(1, Math.floor(carouselMainAxisSize / largeItemSize));
  const remainingSpace = carouselMainAxisSize - largeCount * largeItemSize;

  if (p.alignment === 'center') {
    // Centered: the cut-off items share the remaining space, one on each side.
    const mediumCount = remainingSpace > 0 ? 2 : 0;
    const mediumItemSize = calculateMediumChildSize(ANCHOR_SIZE, largeItemSize, remainingSpace / 2);
    const arrangement = new Arrangement(0, 0, 0, mediumItemSize, mediumCount, largeItemSize, largeCount);
    return createCenterAlignedKeylineList(carouselMainAxisSize, itemSpacing, ANCHOR_SIZE, ANCHOR_SIZE, arrangement);
  }

  const mediumCount = remainingSpace > 0 ? 1 : 0;
  const mediumItemSize = calculateMediumChildSize(ANCHOR_SIZE, largeItemSize, remainingSpace);
  const arrangement = new Arrangement(0, 0, 0, mediumItemSize, mediumCount, largeItemSize, largeCount);
  const xSmallSize = Math.min(ANCHOR_SIZE, itemSize);
  // The left anchor is half the cut-off item, so items leave on the left as they enter on the right.
  const leftAnchorSize = Math.max(xSmallSize, mediumItemSize * 0.5);
  return createLeftAlignedKeylineList(carouselMainAxisSize, itemSpacing, leftAnchorSize, ANCHOR_SIZE, arrangement);
}

/** One large item (or more, on wide screens) and a small one; centered: a small one on each side. */
export function heroKeylineList(p: {
  carouselMainAxisSize: number;
  preferredItemSize: number | null;
  itemSpacing: number;
  itemCount: number;
  alignment?: CarouselAlignment;
  minSmallItemSize?: number;
  maxSmallItemSize?: number;
}): KeylineList {
  const { carouselMainAxisSize, itemSpacing, itemCount } = p;
  const minSmall = p.minSmallItemSize ?? MIN_SMALL_ITEM_SIZE;
  const maxSmall = p.maxSmallItemSize ?? MAX_SMALL_ITEM_SIZE;
  if (carouselMainAxisSize <= 0) {
    return EMPTY_KEYLINES;
  }
  // Fewer than 3 items cannot be centered.
  const shouldCenter = p.alignment === 'center' && itemCount >= 3;
  let smallCounts = itemCount <= 1 ? [0] : shouldCenter ? [2] : [1];
  const targetLargeSize = Math.min(p.preferredItemSize ?? carouselMainAxisSize, carouselMainAxisSize);
  const targetSmallSize = clamp(targetLargeSize / 3, minSmall, maxSmall);
  // Room for the small items and a large item at least 25% larger than them.
  const fullscreenThreshold = minSmall * Math.max(...smallCounts) + minSmall * 1.25;
  if (carouselMainAxisSize < fullscreenThreshold) {
    smallCounts = [0];
  }
  const minAvailableLargeSpace = carouselMainAxisSize - minSmall * Math.max(...smallCounts);
  const minLargeCount = Math.max(1, Math.floor(minAvailableLargeSpace / targetLargeSize));
  const maxLargeCount = Math.ceil(carouselMainAxisSize / targetLargeSize);
  const arrangement = Arrangement.findLowestCostArrangement({
    availableSpace: carouselMainAxisSize,
    itemSpacing,
    targetSmallSize,
    minSmallSize: minSmall,
    maxSmallSize: maxSmall,
    smallCounts,
    targetMediumSize: 0,
    mediumCounts: [0],
    targetLargeSize,
    largeCounts: range(minLargeCount, maxLargeCount),
  });
  if (!arrangement) {
    return EMPTY_KEYLINES;
  }
  return shouldCenter && itemCount >= arrangement.itemCount()
    ? createCenterAlignedKeylineList(carouselMainAxisSize, itemSpacing, ANCHOR_SIZE, ANCHOR_SIZE, arrangement)
    : createLeftAlignedKeylineList(carouselMainAxisSize, itemSpacing, ANCHOR_SIZE, ANCHOR_SIZE, arrangement);
}

function createLeftAlignedKeylineList(size: number, spacing: number, leftAnchor: number, rightAnchor: number, a: Arrangement): KeylineList {
  return keylineListOf(size, spacing, 'start', b => {
    b.add(leftAnchor, true);
    for (let i = 0; i < a.largeCount; i++) b.add(a.largeSize);
    for (let i = 0; i < a.mediumCount; i++) b.add(a.mediumSize);
    for (let i = 0; i < a.smallCount; i++) b.add(a.smallSize);
    b.add(rightAnchor, true);
  });
}

function createCenterAlignedKeylineList(size: number, spacing: number, leftAnchor: number, rightAnchor: number, a: Arrangement): KeylineList {
  return keylineListOf(size, spacing, 'center', b => {
    b.add(leftAnchor, true);
    for (let i = 0; i < Math.trunc(a.smallCount / 2); i++) b.add(a.smallSize);
    for (let i = 0; i < Math.trunc(a.mediumCount / 2); i++) b.add(a.mediumSize);
    for (let i = 0; i < a.largeCount; i++) b.add(a.largeSize);
    for (let i = 0; i < Math.trunc(a.mediumCount / 2); i++) b.add(a.mediumSize);
    for (let i = 0; i < Math.trunc(a.smallCount / 2); i++) b.add(a.smallSize);
    b.add(rightAnchor, true);
  });
}

/** A cut-off item big enough to move as it scrolls, and different enough from the large ones. */
function calculateMediumChildSize(minimumMediumSize: number, largeItemSize: number, remainingSpace: number): number {
  let mediumItemSize = Math.max(remainingSpace * 1.5, minimumMediumSize);
  const largeItemThreshold = largeItemSize * MEDIUM_LARGE_ITEM_DIFF_THRESHOLD;
  if (mediumItemSize > largeItemThreshold) {
    mediumItemSize = Math.min(Math.max(largeItemThreshold, remainingSpace * 1.2), largeItemSize);
  }
  return mediumItemSize;
}

// ------------------------------------------------------------------ strategy

/**
 * The keylines at rest, plus the steps they go through at the start and the end of the list, so
 * that the first and last items reach the focal range.
 */
export class Strategy {
  readonly startKeylineSteps: KeylineList[];
  readonly endKeylineSteps: KeylineList[];
  readonly minItemSize: number;
  readonly maxItemSize: number;
  private readonly startShiftDistance: number;
  private readonly endShiftDistance: number;
  private readonly startShiftPoints: number[];
  private readonly endShiftPoints: number[];

  constructor(
    readonly defaultKeylines: KeylineList,
    readonly availableSpace: number,
    readonly itemSpacing: number,
    readonly beforeContentPadding: number,
    readonly afterContentPadding: number,
  ) {
    this.startKeylineSteps = getStartKeylineSteps(defaultKeylines, availableSpace, itemSpacing, beforeContentPadding);
    this.endKeylineSteps = getEndKeylineSteps(defaultKeylines, availableSpace, itemSpacing, afterContentPadding);
    let min = defaultKeylines.minSize;
    let max = defaultKeylines.maxSize;
    for (const step of [...this.startKeylineSteps, ...this.endKeylineSteps]) {
      min = Math.min(min, step.minSize);
      max = Math.max(max, step.maxSize);
    }
    this.minItemSize = min;
    this.maxItemSize = max;
    this.startShiftDistance = this.startKeylineSteps.length
      ? Math.max(this.startKeylineSteps[this.startKeylineSteps.length - 1].first.unadjustedOffset - this.startKeylineSteps[0].first.unadjustedOffset, beforeContentPadding)
      : 0;
    this.endShiftDistance = this.endKeylineSteps.length
      ? Math.max(this.endKeylineSteps[0].last.unadjustedOffset - this.endKeylineSteps[this.endKeylineSteps.length - 1].last.unadjustedOffset, afterContentPadding)
      : 0;
    this.startShiftPoints = getStepInterpolationPoints(this.startShiftDistance, this.startKeylineSteps, true);
    this.endShiftPoints = getStepInterpolationPoints(this.endShiftDistance, this.endKeylineSteps, false);
  }

  get itemMainAxisSize(): number {
    return this.defaultKeylines.isEmpty ? 0 : this.defaultKeylines.firstFocal.size;
  }

  get isValid(): boolean {
    return !this.defaultKeylines.isEmpty && this.availableSpace !== 0 && this.itemMainAxisSize !== 0;
  }

  /** The keylines for a scroll position: the default ones, or a step between two shifted lists. */
  getKeylineListForScrollOffset(scrollOffset: number, maxScrollOffset: number, roundToNearestStep = false): KeylineList {
    const position = Math.max(0, scrollOffset);
    const startShiftOffset = this.startShiftDistance;
    const endShiftOffset = Math.max(0, maxScrollOffset - this.endShiftDistance);
    if (position >= startShiftOffset && position <= endShiftOffset) {
      return this.defaultKeylines;
    }
    let interpolation = lerpRange(1, 0, 0, startShiftOffset, position);
    let shiftPoints = this.startShiftPoints;
    let steps = this.startKeylineSteps;
    if (position > endShiftOffset) {
      interpolation = lerpRange(0, 1, endShiftOffset, maxScrollOffset, position);
      shiftPoints = this.endShiftPoints;
      steps = this.endKeylineSteps;
      // Both ends at once (few items): go straight from the last start step to the last end step.
      if (endShiftOffset < 0.01 && this.startKeylineSteps.length === 2 && this.endKeylineSteps.length === 2) {
        steps = [this.startKeylineSteps[1], this.endKeylineSteps[1]];
      }
    }
    let fromStepIndex = 0;
    let toStepIndex = 0;
    let steppedInterpolation = 0;
    let lowerBounds = shiftPoints[0];
    for (let i = 1; i < steps.length; i++) {
      const upperBounds = shiftPoints[i];
      if (interpolation <= upperBounds) {
        fromStepIndex = i - 1;
        toStepIndex = i;
        steppedInterpolation = lerpRange(0, 1, lowerBounds, upperBounds, interpolation);
        break;
      }
      lowerBounds = upperBounds;
    }
    if (roundToNearestStep) {
      return steps[Math.round(steppedInterpolation) === 0 ? fromStepIndex : toStepIndex];
    }
    return lerpKeylines(steps[fromStepIndex], steps[toStepIndex], steppedInterpolation);
  }
}

function getStartKeylineSteps(defaults: KeylineList, size: number, spacing: number, beforeContentPadding: number): KeylineList[] {
  if (defaults.isEmpty) {
    return [];
  }
  const steps: KeylineList[] = [defaults];
  if (defaults.isFirstFocalItemAtStartOfContainer()) {
    if (beforeContentPadding !== 0) {
      steps.push(shiftedForContentPadding(defaults, size, spacing, beforeContentPadding, defaults.firstFocal, defaults.firstFocalIndex));
    }
    return steps;
  }
  const startIndex = defaults.firstNonAnchorIndex;
  const endIndex = defaults.firstFocalIndex;
  const numberOfSteps = endIndex - startIndex;
  if (numberOfSteps <= 0 && defaults.firstFocal.cutoff > 0) {
    steps.push(moveKeylineAndShift(defaults, 0, 0, size, spacing));
    return steps;
  }
  for (let i = 0; i < numberOfSteps; i++) {
    const prevStep = steps[steps.length - 1];
    const originalItemIndex = startIndex + i;
    let dstIndex = defaults.lastIndex;
    if (originalItemIndex > 0) {
      const originalNeighborBeforeSize = defaults.at(originalItemIndex - 1).size;
      dstIndex = prevStep.firstIndexAfterFocalRangeWithSize(originalNeighborBeforeSize) - 1;
    }
    steps.push(moveKeylineAndShift(prevStep, defaults.firstNonAnchorIndex, dstIndex, size, spacing));
  }
  if (beforeContentPadding !== 0) {
    const last = steps[steps.length - 1];
    steps[steps.length - 1] = shiftedForContentPadding(last, size, spacing, beforeContentPadding, last.firstFocal, last.firstFocalIndex);
  }
  return steps;
}

function getEndKeylineSteps(defaults: KeylineList, size: number, spacing: number, afterContentPadding: number): KeylineList[] {
  if (defaults.isEmpty) {
    return [];
  }
  const steps: KeylineList[] = [defaults];
  if (defaults.isLastFocalItemAtEndOfContainer(size)) {
    if (afterContentPadding !== 0) {
      steps.push(shiftedForContentPadding(defaults, size, spacing, -afterContentPadding, defaults.lastFocal, defaults.lastFocalIndex));
    }
    return steps;
  }
  const startIndex = defaults.lastFocalIndex;
  const endIndex = defaults.lastNonAnchorIndex;
  const numberOfSteps = endIndex - startIndex;
  if (numberOfSteps <= 0 && defaults.lastFocal.cutoff > 0) {
    steps.push(moveKeylineAndShift(defaults, 0, 0, size, spacing));
    return steps;
  }
  for (let i = 0; i < numberOfSteps; i++) {
    const prevStep = steps[steps.length - 1];
    const originalItemIndex = endIndex - i;
    let dstIndex = 0;
    if (originalItemIndex < defaults.lastIndex) {
      const originalNeighborAfterSize = defaults.at(originalItemIndex + 1).size;
      dstIndex = prevStep.lastIndexBeforeFocalRangeWithSize(originalNeighborAfterSize) + 1;
    }
    steps.push(moveKeylineAndShift(prevStep, defaults.lastNonAnchorIndex, dstIndex, size, spacing));
  }
  if (afterContentPadding !== 0) {
    const last = steps[steps.length - 1];
    steps[steps.length - 1] = shiftedForContentPadding(last, size, spacing, -afterContentPadding, last.lastFocal, last.lastFocalIndex);
  }
  return steps;
}

function shiftedForContentPadding(from: KeylineList, size: number, spacing: number, contentPadding: number, pivot: Keyline, pivotIndex: number): KeylineList {
  const nonAnchors = from.keylines.filter(k => !k.isAnchor).length;
  const sizeReduction = contentPadding / nonAnchors;
  const shifted = keylineListWithPivot(size, spacing, pivotIndex, pivot.offset - sizeReduction / 2 + contentPadding, b => {
    for (const k of from.keylines) {
      b.add(k.size - Math.abs(sizeReduction), k.isAnchor);
    }
  });
  return new KeylineList(shifted.keylines.map((k, i) => ({ ...k, unadjustedOffset: from.at(i).unadjustedOffset })));
}

function moveKeylineAndShift(from: KeylineList, srcIndex: number, dstIndex: number, size: number, spacing: number): KeylineList {
  const pivotDir = srcIndex > dstIndex ? 1 : -1;
  const pivotDelta = (from.at(srcIndex).size - from.at(srcIndex).cutoff + spacing) * pivotDir;
  const newPivotIndex = from.pivotIndex + pivotDir;
  const newPivotOffset = from.pivot.offset + pivotDelta;
  const moved = [...from.keylines];
  const [keyline] = moved.splice(srcIndex, 1);
  moved.splice(dstIndex, 0, keyline);
  return keylineListWithPivot(size, spacing, newPivotIndex, newPivotOffset, b => {
    for (const k of moved) {
      b.add(k.size, k.isAnchor);
    }
  });
}

function getStepInterpolationPoints(totalShiftDistance: number, steps: KeylineList[], isShiftingLeft: boolean): number[] {
  const points = [0];
  if (totalShiftDistance === 0 || !steps.length) {
    return points;
  }
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1];
    const curr = steps[i];
    const distanceShifted = isShiftingLeft
      ? curr.first.unadjustedOffset - prev.first.unadjustedOffset
      : prev.last.unadjustedOffset - curr.last.unadjustedOffset;
    points.push(i === steps.length - 1 ? 1 : points[i - 1] + distanceShifted / totalShiftDistance);
  }
  return points;
}

function lerpRange(outputMin: number, outputMax: number, inputMin: number, inputMax: number, value: number): number {
  if (value <= inputMin) {
    return outputMin;
  }
  if (value >= inputMax) {
    return outputMax;
  }
  return lerpNumber(outputMin, outputMax, (value - inputMin) / (inputMax - inputMin));
}

// ------------------------------------------------------------------ placement

/** Scroll position at which item `index` rests (snaps). */
export function snapScrollOffset(strategy: Strategy, index: number, itemCount: number): number {
  const itemSizeWithSpacing = strategy.itemMainAxisSize + strategy.itemSpacing;
  const max = maxScrollOffset(strategy, itemCount);
  return clamp(index * itemSizeWithSpacing - snapPositionOffset(strategy, index, itemCount), 0, max);
}

/** Where, in the viewport, the start of item `index` rests: the first focal keyline, or a shifted one. */
export function snapPositionOffset(strategy: Strategy, index: number, itemCount: number): number {
  if (!strategy.isValid) {
    return 0;
  }
  const half = strategy.itemMainAxisSize / 2;
  let offset = Math.round(strategy.defaultKeylines.firstFocal.unadjustedOffset - half);
  const start = strategy.startKeylineSteps;
  if (index <= start.length - 1) {
    const stepIndex = clamp(start.length - 1 - index, 0, start.length - 1);
    offset = Math.round(start[stepIndex].firstFocal.unadjustedOffset - half);
  }
  const end = strategy.endKeylineSteps;
  const lastItemIndex = itemCount - 1;
  if (index >= lastItemIndex - (end.length - 1) && itemCount > strategy.defaultKeylines.focalCount) {
    const stepIndex = clamp(end.length - 1 - (lastItemIndex - index), 0, end.length - 1);
    offset = Math.round(end[stepIndex].lastFocal.unadjustedOffset - half);
  }
  return offset;
}

export function maxScrollOffset(strategy: Strategy, itemCount: number): number {
  const total = strategy.itemMainAxisSize * itemCount + strategy.itemSpacing * Math.max(0, itemCount - 1);
  return Math.max(0, total - strategy.availableSpace);
}

/** How item `index` is drawn for a scroll position: its masked size and its shift from its slot. */
export interface ItemPlacement {
  /** Size of the visible (masked) part, centered in the item. */
  size: number;
  /** Shift of the item from its end-to-end slot, along the scrolling axis. */
  translation: number;
  isFocal: boolean;
}

export function placeItem(strategy: Strategy, keylines: KeylineList, index: number, scrollOffset: number): ItemPlacement {
  const itemSize = strategy.itemMainAxisSize;
  const unadjustedCenter = index * (itemSize + strategy.itemSpacing) + itemSize / 2 - scrollOffset;
  const before = keylines.getKeylineBefore(unadjustedCenter);
  const after = keylines.getKeylineAfter(unadjustedCenter);
  const progress = before === after ? 1 : (unadjustedCenter - before.unadjustedOffset) / (after.unadjustedOffset - before.unadjustedOffset);
  const keyline = lerpKeyline(before, after, progress);
  let translation = keyline.offset - unadjustedCenter;
  if (before === after) {
    // Past the first or the last keyline: keep moving with the scroll, masked.
    translation += (unadjustedCenter - keyline.unadjustedOffset) / keyline.size;
  }
  return { size: keyline.size, translation, isFocal: keyline.isFocal };
}

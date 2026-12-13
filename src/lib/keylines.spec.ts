import {
  Strategy,
  heroKeylineList,
  keylineListOf,
  multiBrowseKeylineList,
  snapPositionOffset,
  uncontainedKeylineList,
} from './keylines';

// Expectations ported from the Compose Material 3 carousel tests (MultiBrowseTest, UncontainedTest,
// CenteredHeroTest, KeylineSnapPositionTest), so the layouts match Android's.

const strategyOf = (keylines: ReturnType<typeof multiBrowseKeylineList>, size: number, spacing = 0) =>
  new Strategy(keylines, size, spacing, 0, 0);

describe('multi-browse keylines', () => {
  it('does not resize the large items when there is room', () => {
    const strategy = strategyOf(multiBrowseKeylineList({ carouselMainAxisSize: 500, preferredItemSize: 120, itemSpacing: 0, itemCount: 10 }), 500);
    expect(strategy.itemMainAxisSize).toBe(120);
  });

  it('shrinks an item larger than the carousel to fit a small item', () => {
    const keylines = multiBrowseKeylineList({ carouselMainAxisSize: 100, preferredItemSize: 200, itemSpacing: 0, itemCount: 10 });
    const strategy = strategyOf(keylines, 100);
    expect(strategy.itemMainAxisSize).toBeLessThanOrEqual(100);
    expect(keylines.length).toBe(4);
    expect(keylines.at(0).unadjustedOffset).toBeLessThan(0);
    expect(keylines.at(3).unadjustedOffset).toBeGreaterThan(100);
    expect(keylines.at(1).isFocal).toBe(true);
    expect(keylines.at(2).size).toBe(40);
  });

  it('has no small items without room for them', () => {
    const keylines = multiBrowseKeylineList({ carouselMainAxisSize: 40, preferredItemSize: 200, itemSpacing: 0, itemCount: 10 });
    expect(strategyOf(keylines, 40).itemMainAxisSize).toBe(40);
    expect(keylines.firstFocal).toBe(keylines.firstNonAnchor);
    expect(keylines.lastFocal).toBe(keylines.lastNonAnchor);
  });

  it('is empty without space', () => {
    expect(multiBrowseKeylineList({ carouselMainAxisSize: 0, preferredItemSize: 200, itemSpacing: 0, itemCount: 10 }).isEmpty).toBe(true);
    expect(multiBrowseKeylineList({ carouselMainAxisSize: -10, preferredItemSize: 200, itemSpacing: 0, itemCount: 10 }).isEmpty).toBe(true);
  });

  it('sizes the medium item between the large and the small ones', () => {
    const keylines = multiBrowseKeylineList({ carouselMainAxisSize: 200 * 2 + 56 * 2, preferredItemSize: 200, itemSpacing: 0, itemCount: 10 });
    expect(keylines.length).toBe(6);
    expect(keylines.at(1).isFocal).toBe(true);
    expect(keylines.at(2).isFocal).toBe(true);
    expect(keylines.at(3).size).toBeLessThan(keylines.at(2).size);
    expect(keylines.at(4).size).toBeLessThan(keylines.at(3).size);
  });

  it('drops keylines when there are fewer items', () => {
    const keylines = multiBrowseKeylineList({ carouselMainAxisSize: 200 * 2 + 56 * 2, preferredItemSize: 200, itemSpacing: 0, itemCount: 3 });
    expect(keylines.length).toBe(5);
    expect(keylines.at(3).size).toBeLessThan(keylines.at(2).size);
  });

  it('accounts for the item spacing', () => {
    const keylines = multiBrowseKeylineList({ carouselMainAxisSize: 380, preferredItemSize: 186, itemSpacing: 8, itemCount: 10 });
    const strategy = strategyOf(keylines, 380, 8);
    expect(keylines.firstFocal.size).toBe(186);
    expect(keylines.firstFocal.offset).toBe(186 / 2);
    expect(keylines.lastNonAnchor.offset + keylines.lastNonAnchor.size / 2).toBe(380);
    expect(strategy.defaultKeylines.at(3).size).toBe(56);
    expect(strategy.defaultKeylines.at(3).offset).toBe(380 - 56 / 2);
    const offsets = strategy.getKeylineListForScrollOffset(0, 186 * 10 + 8 * 10 - 380).keylines.map(k => k.unadjustedOffset);
    expect(offsets).toEqual([-101, 93, 287, 481, 675]);
  });

  it('puts the small and medium items on both sides when centered', () => {
    const keylines = multiBrowseKeylineList({ carouselMainAxisSize: 600, preferredItemSize: 200, itemSpacing: 0, itemCount: 10, alignment: 'center' });
    const sizes = keylines.keylines.filter(k => !k.isAnchor).map(k => Math.round(k.size));
    expect(sizes).toEqual([...sizes].reverse());
    expect(keylines.firstFocalIndex).toBeGreaterThan(1);
  });
});

describe('uncontained keylines', () => {
  it('fills the carousel with an item as large as it', () => {
    const keylines = uncontainedKeylineList({ carouselMainAxisSize: 500, itemSize: 500, itemSpacing: 0 });
    expect(keylines.length).toBe(3);
    expect(keylines.at(0).offset).toBe(-5);
    expect(keylines.at(1).size).toBe(500);
    expect(keylines.at(2).offset).toBe(505);
  });

  it('caps an item larger than the carousel', () => {
    const keylines = uncontainedKeylineList({ carouselMainAxisSize: 400, itemSize: 500, itemSpacing: 0 });
    expect(keylines.length).toBe(3);
    expect(keylines.at(1).size).toBe(400);
  });

  it('cuts off an item past half the carousel', () => {
    const keylines = uncontainedKeylineList({ carouselMainAxisSize: 1000, itemSize: 501, itemSpacing: 0 });
    expect(keylines.length).toBe(4);
    expect(keylines.at(0).offset).toBe(-125.25);
    expect(keylines.at(1).size).toBe(501);
    expect(keylines.at(2).size).toBe(501);
    expect(keylines.at(3).offset).toBe(501 * 2 + 5);
  });
});

describe('hero keylines', () => {
  it('fits a large item and two small ones when centered', () => {
    const keylines = heroKeylineList({ carouselMainAxisSize: 180, preferredItemSize: null, itemSpacing: 0, itemCount: 6, alignment: 'center' });
    expect(strategyOf(keylines, 180).itemMainAxisSize).toBe(100);
  });

  it('is start-aligned with fewer than 3 items', () => {
    const keylines = heroKeylineList({ carouselMainAxisSize: 180, preferredItemSize: null, itemSpacing: 0, itemCount: 2, alignment: 'center' });
    expect(strategyOf(keylines, 180).itemMainAxisSize).toBeGreaterThan(100);
    expect(keylines.firstFocalIndex).toBe(1);
  });

  it('fills the carousel with one item, or without room for small ones', () => {
    expect(strategyOf(heroKeylineList({ carouselMainAxisSize: 120, preferredItemSize: null, itemSpacing: 0, itemCount: 1, alignment: 'center' }), 120).itemMainAxisSize).toBe(120);
    expect(strategyOf(heroKeylineList({ carouselMainAxisSize: 120, preferredItemSize: null, itemSpacing: 0, itemCount: 6, alignment: 'center' }), 120).itemMainAxisSize).toBe(120);
  });
});

describe('snap positions', () => {
  it('rest the items of a start-aligned strategy', () => {
    const keylines = keylineListOf(1000, 0, 'start', b => {
      b.add(5, true);
      b.add(400);
      b.add(200);
      b.add(200);
      b.add(100);
      b.add(100);
      b.add(5, true);
    });
    const strategy = new Strategy(keylines, 1000, 0, 0, 0);
    expect([0, 1, 2, 3, 4, 5].map(i => snapPositionOffset(strategy, i, 6))).toEqual([0, 0, 100, 200, 400, 600]);
  });

  it('rest the items of a start-aligned strategy with two focal items', () => {
    const keylines = keylineListOf(1000, 0, 'start', b => {
      b.add(5, true);
      b.add(400);
      b.add(400);
      b.add(125);
      b.add(75);
      b.add(5, true);
    });
    const strategy = new Strategy(keylines, 1000, 0, 0, 0);
    expect([0, 1, 2, 3, 4].map(i => snapPositionOffset(strategy, i, 5))).toEqual([0, 0, 400, 475, 600]);
  });

  it('rest the items of a centered strategy with two focal items', () => {
    const size = 10 + 40 + 100 + 100 + 40 + 10;
    const keylines = keylineListOf(size, 0, 'center', b => {
      b.add(5, true);
      b.add(10);
      b.add(40);
      b.add(100);
      b.add(100);
      b.add(40);
      b.add(10);
      b.add(5, true);
    });
    const strategy = new Strategy(keylines, size, 0, 0, 0);
    expect([...Array(10).keys()].map(i => snapPositionOffset(strategy, i, 10))).toEqual([0, 40, 50, 50, 50, 50, 50, 150, 160, 200]);
  });
});

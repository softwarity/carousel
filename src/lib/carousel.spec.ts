import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Carousel } from './carousel';
import { CarouselItem } from './carousel-item';
import { CarouselIntl } from './carousel-intl';
import { CarouselLayout } from './carousel-options';

@Component({
  imports: [Carousel, CarouselItem],
  template: `
    <button id="before">before</button>
    <carousel [layout]="layout()" [itemSize]="186" aria-label="Photos" (activeIndexChange)="active = $event">
      @for (title of titles; track title; let i = $index) {
        <carousel-item [aria-label]="title" [disabled]="i === 2" (click)="clicked = title">{{ title }}</carousel-item>
      }
    </carousel>
    <button id="after">after</button>
  `,
})
class Host {
  readonly layout = signal<CarouselLayout>('multi-browse');
  readonly titles = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  clicked = '';
  active = -1;
}

describe('Carousel', () => {
  let widthDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    // jsdom has no layout: give every element a width, so the keylines can be computed.
    widthDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 380 });
  });

  afterEach(() => {
    if (widthDescriptor) {
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', widthDescriptor);
    }
  });

  async function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const items = Array.from(host.querySelectorAll<HTMLElement>('carousel-item'));
    return { fixture, host, items, carousel: host.querySelector<HTMLElement>('carousel')! };
  }

  it('names the carousel and each item with its position', async () => {
    const { carousel, items } = await setup();
    expect(carousel.getAttribute('role')).toBe('region');
    expect(carousel.getAttribute('aria-roledescription')).toBe('carousel');
    expect(items[1].getAttribute('role')).toBe('group');
    expect(items[1].getAttribute('aria-label')).toBe('B, 2 of 8');
  });

  it('follows the texts of CarouselIntl', async () => {
    const { fixture, items } = await setup();
    const intl = TestBed.inject(CarouselIntl);
    intl.itemLabel = (index, count, label) => `${label} (${index + 1}/${count})`;
    intl.changes.next();
    await fixture.whenStable();
    expect(items[0].getAttribute('aria-label')).toBe('A (1/8)');
  });

  it('lays out a multi-browse carousel from its keylines', async () => {
    const { items, carousel } = await setup();
    // 380px, 186px items, 8px apart: one large item, a medium and a small one (Compose's arrangement).
    expect(items[0].style.insetInlineStart).toBe('0px');
    expect(items[1].style.insetInlineStart).toBe('194px');
    expect(items[0].getAttribute('data-size')).toBe('large');
    expect(items[1].getAttribute('data-size')).toBe('medium');
    expect(items[2].getAttribute('data-size')).toBe('small');
    const track = carousel.querySelector<HTMLElement>('.carousel-track')!;
    expect(track.style.inlineSize).toBe(`${186 * 8 + 8 * 7}px`);
    expect(carousel.querySelectorAll('.carousel-snap-point').length).toBeGreaterThan(1);
  });

  it('lets the browser lay out the multi-aspect and full-screen layouts', async () => {
    const { fixture, items, carousel } = await setup();
    fixture.componentInstance.layout.set('full-screen');
    await fixture.whenStable();
    expect(carousel.classList).toContain('carousel-full-screen');
    expect(items[0].style.insetInlineStart).toBe('');
    expect(carousel.querySelectorAll('.carousel-snap-point').length).toBe(0);
  });

  it('moves between items with the arrows, skipping disabled ones', async () => {
    const { items } = await setup();
    items[1].focus();
    items[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(items[3]);
    items[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(items[0]);
    items[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(items[7]);
    expect(items[2].getAttribute('tabindex')).toBe('-1');
    expect(items[2].getAttribute('aria-disabled')).toBe('true');
  });

  it('leaves the carousel with the up and down arrows', async () => {
    const { host, items } = await setup();
    items[4].focus();
    items[4].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(host.querySelector('#after'));
    items[4].focus();
    items[4].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(host.querySelector('#before'));
  });

  it('activates the focused item with Enter and Space', async () => {
    const { fixture, items } = await setup();
    items[3].focus();
    items[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(fixture.componentInstance.clicked).toBe('D');
    items[4].dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(fixture.componentInstance.clicked).toBe('E');
  });

  it('scrolls to an item focused from the keyboard, not to one pressed', async () => {
    const { fixture, carousel, items } = await setup();
    const instance = fixture.debugElement.query(By.directive(Carousel)).componentInstance as Carousel;
    const scroll = vi.spyOn(instance, 'scrollToItem');
    const viewport = carousel.querySelector<HTMLElement>('.carousel-viewport')!;
    // A press: pointerdown, then the browser focuses the item in the same task.
    viewport.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 }));
    items[4].focus();
    expect(scroll).not.toHaveBeenCalled();
    await new Promise(resolve => setTimeout(resolve));
    items[5].focus();
    expect(scroll).toHaveBeenCalledWith(5);
  });

  it('brings a medium or small item into view when clicked, not a large one', async () => {
    const { fixture, items } = await setup();
    const instance = fixture.debugElement.query(By.directive(Carousel)).componentInstance as Carousel;
    const scroll = vi.spyOn(instance, 'scrollToItem');
    items[0].click();
    expect(scroll).not.toHaveBeenCalled();
    items[1].click();
    expect(scroll).toHaveBeenCalledWith(1);
    expect(fixture.componentInstance.clicked).toBe('B');
  });

  it('does not click the item a drag started on', async () => {
    const { fixture, carousel, items } = await setup();
    const viewport = carousel.querySelector<HTMLElement>('.carousel-viewport')!;
    const pointer = (type: string, clientX: number) =>
      viewport.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', button: 0, pointerId: 1, clientX }));
    pointer('pointerdown', 200);
    pointer('pointermove', 150);
    pointer('pointerup', 150);
    items[1].click();
    expect(fixture.componentInstance.clicked).toBe('');
  });

  it('reports the active item', async () => {
    const { fixture } = await setup();
    expect(fixture.componentInstance.active).toBe(0);
  });
});

import { Component, CUSTOM_ELEMENTS_SCHEMA, OnDestroy, computed, effect, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Carousel, CarouselItem, CarouselLayout } from '@softwarity/carousel';
import { PHOTOS, Photo, photoUrl } from './photos';
import '@softwarity/interactive-code';

const PALETTES = [
  'red', 'green', 'blue', 'yellow', 'cyan', 'magenta',
  'orange', 'chartreuse', 'spring-green', 'azure', 'violet', 'rose'
] as const;

/** Theme tokens the playground can override, with a light and a dark sample value. */
interface TokenOverride {
  key: string;
  token: string;
  enabled: ReturnType<typeof signal<boolean>>;
  light: ReturnType<typeof signal<string>>;
  dark: ReturnType<typeof signal<string>>;
}

function token(key: string, light: string, dark: string): TokenOverride {
  return { key, token: `--carousel-${key}`, enabled: signal(false), light: signal(light), dark: signal(dark) };
}

@Component({
  imports: [MatButtonModule, MatIconModule, Carousel, CarouselItem],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './playground.component.html',
  styleUrl: './playground.component.scss'
})
export class PlaygroundComponent implements OnDestroy {
  protected readonly palettes = PALETTES;
  protected readonly isDarkMode = signal(document.body.classList.contains('dark-mode'));
  protected readonly darkModeClass = computed(() => (this.isDarkMode() ? 'dark-mode' : ''));
  protected readonly selectedPalette = signal('violet');

  protected readonly photos = PHOTOS;
  protected readonly url = photoUrl;

  // Playground
  protected readonly layout = signal<CarouselLayout>('multi-browse');
  protected readonly alignment = signal<'start' | 'center'>('start');
  protected readonly itemSize = signal(186);
  protected readonly itemSpacing = signal(8);
  protected readonly snap = signal(true);
  protected readonly outlined = signal(false);
  protected readonly activeIndex = signal(0);
  protected readonly lastClick = signal('—');
  protected readonly showAll = signal(false);

  // Theme tokens
  protected readonly tokens = {
    containerColor: token('item-container-color', '#fff8e1', '#1a237e'),
    focusIndicator: token('item-focus-indicator-color', '#d84315', '#ffab40'),
    outlineColor: token('item-outline-color', '#bf360c', '#ffccbc'),
  };
  protected readonly shapeEnabled = signal(false);
  protected readonly shape = signal(16);

  constructor() {
    effect(() => {
      const palette = this.selectedPalette();
      const html = document.documentElement;
      PALETTES.forEach(p => html.classList.remove(p));
      html.classList.add(palette);
    });

    effect(() => {
      const style = document.documentElement.style;
      for (const t of Object.values(this.tokens)) {
        if (t.enabled()) {
          style.setProperty(t.token, `light-dark(${t.light()}, ${t.dark()})`);
        } else {
          style.removeProperty(t.token);
        }
      }
      if (this.shapeEnabled()) {
        style.setProperty('--carousel-item-container-shape', `${this.shape()}px`);
      } else {
        style.removeProperty('--carousel-item-container-shape');
      }
    });
  }

  ngOnDestroy(): void {
    const style = document.documentElement.style;
    for (const t of Object.values(this.tokens)) {
      style.removeProperty(t.token);
    }
    style.removeProperty('--carousel-item-container-shape');
  }

  protected toggleColorScheme(): void {
    this.isDarkMode.update(dark => !dark);
    document.body.classList.toggle('dark-mode', this.isDarkMode());
  }

  protected open(photo: Photo): void {
    this.lastClick.set(photo.title);
  }
}

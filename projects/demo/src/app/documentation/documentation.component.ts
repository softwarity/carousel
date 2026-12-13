import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@softwarity/interactive-code';

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './documentation.component.html',
  styleUrl: './documentation.component.scss'
})
export class DocumentationComponent {
  /** Token, Material 3 default, M3 token it stands for. */
  protected readonly tokens: ReadonlyArray<[string, string]> = [
    ['item-container-color', 'surface'],
    ['item-container-shape', 'corner-extra-large (28px); 0 in full-screen'],
    ['item-pressed-container-shape', 'corner-large-increased (20px)'],
    ['item-hover-container-elevation-shadow', 'level1'],
    ['item-outline-color', 'outline (outlined items)'],
    ['item-outline-width', '1px'],
    ['item-state-layer-color', 'on-surface'],
    ['item-hover-state-layer-opacity', '0.08'],
    ['item-focus-state-layer-opacity', '0.1'],
    ['item-pressed-state-layer-opacity', '0.1'],
    ['item-focus-indicator-color', 'secondary'],
    ['item-focus-indicator-thickness', '3px'],
    ['item-focus-indicator-offset', '2px'],
    ['item-disabled-container-opacity', '0.38'],
  ];
}

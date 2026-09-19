import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LucideDynamicIcon } from '@lucide/angular';

import { appConfig } from './app.config';
import { provideLucideIcons as provideTestLucideIcons } from './testing/provide-icons';

const applicationIconNames: readonly string[] = [
  'album',
  'arrow-down',
  'arrow-left',
  'arrow-up',
  'arrow-up-down',
  'boom-box',
  'cassette-tape',
  'chart-no-axes-column',
  'check',
  'chevron-right',
  'chevrons-left',
  'chevrons-right',
  'circle-alert',
  'circle-check',
  'columns-2',
  'disc-album',
  'ellipsis',
  'external-link',
  'folder',
  'folder-open',
  'group',
  'history',
  'house',
  'info',
  'list-music',
  'moon',
  'music',
  'pause',
  'pencil',
  'play',
  'plus',
  'radio',
  'rotate-ccw',
  'search',
  'settings',
  'skip-back',
  'skip-forward',
  'sun',
  'sun-moon',
  'turntable',
  'undo',
  'unlink',
  'x',
];

@Component({
  selector: 'app-lucide-test-host',
  imports: [LucideDynamicIcon],
  template: `
    @for (iconName of iconNames; track iconName) {
      <svg [lucideIcon]="iconName"></svg>
    }
  `,
})
class LucideTestHost {
  readonly iconNames = applicationIconNames;
}

function expectAllIconsToRender(fixture: ComponentFixture<LucideTestHost>): void {
  fixture.detectChanges();

  const root: unknown = fixture.nativeElement;
  if (!(root instanceof HTMLElement)) {
    throw new Error('The Lucide test host did not render an HTML element.');
  }

  const icons = root.querySelectorAll('svg');
  expect(icons).toHaveLength(applicationIconNames.length);
  for (const icon of icons) {
    expect(icon.querySelector('path, polygon, polyline, circle, line, rect')).not.toBeNull();
  }
}

describe('application icons', () => {
  it('renders every icon registered by the application provider', async () => {
    await TestBed.configureTestingModule({
      imports: [LucideTestHost],
      providers: appConfig.providers,
    }).compileComponents();

    expectAllIconsToRender(TestBed.createComponent(LucideTestHost));
  });

  it('renders every icon registered by the shared test provider', async () => {
    await TestBed.configureTestingModule({
      imports: [LucideTestHost],
      providers: [provideTestLucideIcons()],
    }).compileComponents();

    expectAllIconsToRender(TestBed.createComponent(LucideTestHost));
  });
});

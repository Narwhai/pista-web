import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideLucideIcons } from '../../testing/provide-icons';
import { ViewControlsComponent } from './view-controls';

@Component({
  standalone: true,
  imports: [ViewControlsComponent],
  template: `<app-view-controls viewId="test" />`,
})
class TestHostComponent {}

describe('ViewControlsComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideLucideIcons()],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    const viewControls = fixture.nativeElement.querySelector('app-view-controls');
    expect(viewControls).toBeTruthy();
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ViewControls } from './view-controls';

describe('ViewControls', () => {
  let component: ViewControls;
  let fixture: ComponentFixture<ViewControls>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ViewControls]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ViewControls);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

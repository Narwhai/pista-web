import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LibraryViewComponent } from './library-view';

describe('LibraryViewComponent', () => {
  let component: LibraryViewComponent;
  let fixture: ComponentFixture<LibraryViewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibraryViewComponent]
    })
      .compileComponents();

    fixture = TestBed.createComponent(LibraryViewComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { provideLucideIcons } from '../../testing/provide-icons';
import { LibrarySongsComponent } from './library-songs';

describe('LibrarySongsComponent', () => {
  let component: LibrarySongsComponent;
  let fixture: ComponentFixture<LibrarySongsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibrarySongsComponent],
      providers: [provideLucideIcons(), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(LibrarySongsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

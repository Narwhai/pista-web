import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { provideLucideIcons } from '../../testing/provide-icons';
import { LibraryAlbumsComponent } from './library-albums';

describe('LibraryAlbumsComponent', () => {
  let component: LibraryAlbumsComponent;
  let fixture: ComponentFixture<LibraryAlbumsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LibraryAlbumsComponent],
      providers: [provideLucideIcons(), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(LibraryAlbumsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

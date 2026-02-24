import { ApplicationConfig, provideZoneChangeDetection, importProvidersFrom } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import {
  LucideAngularModule,
  Search,
  House,
  Album,
  Music,
  Sun,
  Moon,
  ChevronsLeft,
  ChevronsRight,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Columns2,
  ArrowUp,
  ArrowDown,
  Info,
  ArrowUpDown,
  ArrowLeft,
} from 'lucide-angular';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
    importProvidersFrom(
      LucideAngularModule.pick({
        Search,
        House,
        Album,
        Music,
        Sun,
        Moon,
        ChevronsLeft,
        ChevronsRight,
        SkipBack,
        SkipForward,
        Play,
        Pause,
        Columns2,
        ArrowUp,
        ArrowDown,
        Info,
        ArrowUpDown,
        ArrowLeft,
      })
    ),
  ]
};

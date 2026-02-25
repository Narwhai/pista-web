import { ApplicationConfig, provideZoneChangeDetection, importProvidersFrom } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import {
  LucideAngularModule,
  Search,
  House,
  Album,
  DiscAlbum,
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
  Turntable,
  CassetteTape,
  ListMusic,
  BoomBox,
  Plus,
  Undo,
  X,
  ChevronRight,
  Pencil,
  Check,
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
        DiscAlbum,
        BoomBox,
        Turntable,
        ListMusic,
        CassetteTape,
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
        Plus,
        Undo,
        X,
        ChevronRight,
        Pencil,
        Check,
      })
    ),
  ]
};

import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'album/{:id}',
    loadComponent: () =>
      import('./components/album-view/album-view').then((m) => m.AlbumViewComponent),
  },
  {
    path: 'artist/:name',
    loadComponent: () =>
      import('./components/artist-view/artist-view').then((m) => m.ArtistViewComponent),
  },
  {
    path: '',
    loadComponent: () =>
      import('./components/library-view/library-view').then((m) => m.LibraryViewComponent),
  },
];

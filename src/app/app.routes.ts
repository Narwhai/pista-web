import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'home',
    loadComponent: () =>
      import('./components/home/home').then((m) => m.HomeComponent),
  },
  {
    path: 'history',
    loadComponent: () =>
      import('./components/history/history').then((m) => m.HistoryComponent),
  },
  {
    path: 'album/:id',
    loadComponent: () =>
      import('./components/album-view/album-view').then((m) => m.AlbumViewComponent),
  },
  {
    path: 'artist/:name',
    loadComponent: () =>
      import('./components/artist-view/artist-view').then((m) => m.ArtistViewComponent),
  },
  {
    path: 'label/:name',
    loadComponent: () =>
      import('./components/label-view/label-view').then((m) => m.LabelViewComponent),
  },
  {
    path: 'language/:lang',
    loadComponent: () =>
      import('./components/language-view/language-view').then((m) => m.LanguageViewComponent),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./components/settings/settings').then((m) => m.SettingsComponent),
  },
  {
    path: 'lastfm/callback',
    loadComponent: () =>
      import('./components/lastfm-callback/lastfm-callback').then(
        (m) => m.LastfmCallbackComponent,
      ),
  },
  {
    path: '',
    redirectTo: 'home',
    pathMatch: 'full',
  },
  {
    path: 'library',
    loadComponent: () =>
      import('./components/library-layout/library-layout').then((m) => m.LibraryLayoutComponent),
    children: [
      {
        path: 'albums',
        loadComponent: () =>
          import('./components/library-albums/library-albums').then(
            (m) => m.LibraryAlbumsComponent,
          ),
      },
      {
        path: 'songs',
        loadComponent: () =>
          import('./components/library-songs/library-songs').then((m) => m.LibrarySongsComponent),
      },
      {
        path: 'playlists',
        loadComponent: () =>
          import('./components/playlist-browser/playlist-browser').then(
            (m) => m.PlaylistBrowserComponent,
          ),
      },
      {
        path: 'playlist/:id',
        loadComponent: () =>
          import('./components/playlist-detail/playlist-detail').then(
            (m) => m.PlaylistDetailComponent,
          ),
      },
      {
        path: 'analytics',
        loadComponent: () =>
          import('./components/analytics/analytics').then((m) => m.AnalyticsComponent),
      },
      {
        path: '',
        redirectTo: 'albums',
        pathMatch: 'full',
      },
    ],
  },
];

import { Routes } from '@angular/router';



export const routes: Routes = [
  {
    path: 'album/{:id}',
    loadComponent: () => import('./components/album-view/album-view').then(m => m.AlbumViewComponent)
  },
  {
    path: '',
    loadComponent: () => import('./components/library-view/library-view').then(m => m.LibraryViewComponent)
  },
  // { path: '',
  //   redirectTo: '/',
  //   pathMatch: 'full'
  // },

];

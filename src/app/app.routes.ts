import { Routes } from '@angular/router';
import { AlbumViewComponent } from './components/album-view/album-view';
import { LibraryViewComponent } from './components/library-view/library-view';

export const routes: Routes = [
  {
    path: 'album/{:id}',
    component: AlbumViewComponent
  },
  {
    path: '',
    component: LibraryViewComponent
  },
  // { path: '',
  //   redirectTo: '/',
  //   pathMatch: 'full'
  // },

];

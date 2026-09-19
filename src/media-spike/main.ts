import { provideHttpClient, withXhr } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { MediaSpike } from './media-spike';

bootstrapApplication(MediaSpike, { providers: [provideHttpClient(withXhr())] }).catch(
  (error: unknown) => {
    console.error('Media spike bootstrap failed', error);
    const root = document.querySelector('app-media-spike');
    if (root !== null) {
      root.textContent = 'Media spike failed to start. Inspect the native WebView console.';
    }
  },
);

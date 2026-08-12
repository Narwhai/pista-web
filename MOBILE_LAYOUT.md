# Mobile Layout (Phase 2)

Plan for making the web-music-player UI adapt to mobile screen sizes. Written so a
fresh agent session can pick this up without re-discovering context.

## Current state (pre-Phase 2)

- The app shell (`src/app/app.html`) is a fixed horizontal flex row:
  `app-sidebar` + column(`router-outlet`, `app-player-bar`), `h-screen`.
  Almost no responsive (`sm:`/`md:`) classes outside album grids.
- **Sidebar** (`components/sidebar/`): custom CSS morph between
  collapsed/expanded (`sidebar--collapsed`), embedded `app-search-bar`, nav
  buttons for `/home`, `/library/albums`, `/library/songs`,
  `/library/playlists`, `/library/analytics`; bottom controls: settings, theme
  toggle, collapse toggle.
- **Player bar** (`components/player-bar/`): three fixed-width sections
  (`w-64` track info, `max-w-xl` transport+seek, `w-52` volume), `h-25`.
  Driven by `AudioService` signals (`currentSong`, `isPlaying`, `currentTime`,
  `duration`, `volume`; methods `previous()`, `togglePlay()`, `next()`,
  `seek(t)`, `setVolume(v)`).
- **Tracklist** (`components/shared/tracklist/`): TanStack Angular Table with
  ~15 columns (index, cover, title, artist, album, length, format, BPM, plays,
  producers, engineers, composers, lyricists, language, country). Inputs
  include `[columns]`, `[showTrackNumber]`, `[showHeader]`,
  `[showColumnMenu]`, `[disableSorting]`; playback via `(songDoubleClick)`.
  Column visibility prefs live in `ViewConfigService`.
- **Grids** (home, library-albums): already responsive
  (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5`).
- **Phase 1 (themes) is done**: 6 DaisyUI theme presets (Flexoki/Catppuccin/
  Solarized × light/dark), `ThemeService` (family/mode registry, `auto` mode),
  `AppearanceService` (radius/border/depth/noise as inline CSS-var overrides).
  All new mobile CSS must use semantic tokens (`bg-base-*`,
  `text-base-content`, …) — never hardcoded colors.

## Decisions (locked with the user)

1. **Mobile nav**: bottom navigation bar with **Home, Albums, Songs,
   Playlists, Search** (search opens a full-screen overlay). A slim mobile
   top bar carries the Settings gear (Analytics/theme toggle can live there
   too if space allows).
2. **Now playing**: smallest viable version — mini-player (artwork thumb,
   title/artist, play/pause, next) docked above the bottom nav; tap expands a
   full-screen sheet with artwork, title/artist, seek bar, prev/play/next and
   a close button. **No queue list, no swipe-to-dismiss** in v1.
3. **Mobile tracklist**: dedicated list-row layout below `md` (cover thumb,
   title, primary artists, duration, trailing `⋯` action button). **Single
   tap plays**; `⋯` opens actions (add to playlist, go to album/artist).
4. **Playlist reorder on touch**: keep CDK drag-drop, add press-and-hold
   delay (~250 ms, `cdkDragStartDelay`) on coarse pointers. Desktop unchanged.
5. **Scope**: every route must be *usable* on mobile; only core flows get
   *optimized* layouts (player, library, album/artist, playlists, search,
   settings). Analytics gets a minimal no-overflow pass. Directory picker and
   BPM admin controls stay desktop-as-is.
6. **PWA is out of scope** (see Phase 4 in `/PLAN.md`).
7. **Breakpoint**: shell switches at `md` (768 px). Phones = mobile shell;
   tablets and up = desktop shell with existing collapsible sidebar.

## Implementation steps

### Step 1 — Responsive shell foundation

- Add `BreakpointService` (`services/breakpoint.ts`): signal-based
  `isMobile` (`< md`), built on CDK BreakpointObserver (already a dependency —
  do NOT add packages). Tests must stub `window.matchMedia` (jsdom lacks it;
  see `theme.spec.ts` for the stub pattern).
- `app.html`/shell: below `md`, hide `app-sidebar`; render mobile top bar +
  bottom nav (`components/mobile-nav/` or similar). Use `h-dvh` (not
  `h-screen`) and `padding-bottom: env(safe-area-inset-bottom)` on the bottom
  nav.
- Search overlay component for the Search tab (full-screen, input + results,
  reusing existing search plumbing from `components/search-bar/` /
  `LibraryService`).

### Step 2 — Mobile player

- Mini-player component shown above bottom nav when `audio.currentSong()` is
  non-null; tap (outside the buttons) expands the now-playing sheet.
- Now-playing sheet: fixed overlay, large artwork, title/artists, seek range,
  prev/play/next, close button. Reuse `AudioService` directly; do not
  duplicate playback state.
- Hide the volume slider on mobile (hardware keys).
- Media Session API (`navigator.mediaSession`): metadata (title/artist/album/
  artwork) + action handlers (play/pause/previoustrack/nexttrack/seekto),
  wired to `AudioService`. Guard with `'mediaSession' in navigator`.
- Desktop `player-bar` stays as-is at `md` and above.

### Step 3 — Tracklist mobile rows

- In `tracklist` (or a sibling `tracklist-mobile` component fed by the same
  inputs): below `md`, render list rows instead of the TanStack table —
  cover thumb, title, primary artists, duration, `⋯` button.
- Single tap on a row plays (same handler as desktop double-click).
- Keep the desktop table and `ViewConfigService` column prefs untouched.

### Step 4 — Route-by-route pass

- `album-view` / `artist-view` / `label-view`: hero headers stack vertically;
  fixed `w-56` artwork and `p-8`/`mx-8` need fluid mobile variants.
- `playlist-detail`: add `cdkDragStartDelay` on touch; check action buttons
  are reachable without hover.
- `home`, `library-albums`: verify grids + padding at 360–430 px widths.
- `analytics`: minimal — stack cards, allow horizontal scroll for wide charts,
  no overflow of the viewport.
- `settings`: already wraps; verify tap targets.

### Step 5 — Touch affordances & verification

- Coarse-pointer pass (`@media (pointer: coarse)` or Tailwind variants):
  min 44 px touch targets (sidebar/bottom-nav buttons, row actions), larger
  `.range` thumbs, hover-only affordances become visible on touch.
- Screenshot pass with the web-browser skill
  (`/home/roman/.pi/agent/skills/web-browser`, launch with
  `BROWSER_BIN=/usr/bin/google-chrome-stable ./scripts/start.js --headless`,
  then `./scripts/emulate.js iphone-14` / `pixel-7`) covering every route at
  phone width, in at least one light and one dark theme.
- User verifies on a real device before the phase is called done.

## Constraints & standards

- No new dependencies without asking. Everything above works with Tailwind 4,
  DaisyUI 5, Angular CDK, and native browser APIs.
- Angular conventions: standalone components, signals + `computed()`,
  `inject()`, feature code colocated. No `any`, no non-null assertions, no
  type assertions (`as`).
- Unit tests with Vitest (`npx ng test`) for the breakpoint service and any
  non-trivial branching; TestBed pattern per existing specs.
- Verify with `npm run build` + `npx eslint <changed files>` + Prettier.
- Dev servers for manual/e2e checks: backend `go run cmd/server/main.go`
  (:8080), frontend `npm start` (:4200).

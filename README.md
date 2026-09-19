# Frontend

This project uses [Angular CLI](https://github.com/angular/angular-cli) 22.1.8.

## Toolchain

Use Node 24.15.0 from `.node-version` and npm 11.19.1 as declared by `packageManager` and enforced by `engines`. Install the locked tree with the pinned npm; unreviewed dependency scripts then fail closed, and reviewed packages are recorded in `allowScripts`.

From the repository root:

```bash
npm exec --yes --package=npm@11.19.1 -- npm --prefix frontend ci
```

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with Vitest through Angular's unit-test builder, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Listening queues

Queues are listening sessions, not playlists. Playing an album, playlist, library result, or search result starts a temporary session stored on the server; it starts at the selected track and keeps the remaining source order. Save a temporary session with an explicit name to keep it permanently.

- Completed and skipped tracks leave the remaining queue. Previous uses a separate history: drafts retain the full session history, while saved queues retain the last three tracks.
- Temporary listening sessions are kept for 14 days after your last playback or queue change. Viewing one does not renew retention; saving it prevents expiry.
- **Main** is the optional quick destination for adding tracks. **Active** is the queue currently driving Play Next and player navigation.

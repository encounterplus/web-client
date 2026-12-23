<p align="center">
  <img src="src/assets/img/icon.png" alt="Encounter+" width="128">
</p>

# Web Client for Encounter+

A browser client for the [Encounter+](https://encounter.plus) virtual tabletop app. Encounter+ serves this client to players' browsers, TVs and table displays. The client shows the current map, tokens, lighting and fog of war, the initiative order and the chat. Everything updates live over a WebSocket. Depending on how the host has set up the screen, players can also move their tokens, ping the map and send messages.

## Environment

| | Version |
|---|---|
| Node.js | 22.22+, 24.15+ or 26+ (Angular's minimum) |
| Angular (CLI, core, build) | 22.3 |
| TypeScript | 6.0 |
| PixiJS | 8.23 |
| pixi-viewport | 6.0 |
| RxJS | 7.8 |
| Bootstrap / ng-bootstrap | 5.3 / 21 |
| Tests | Vitest 5 (browser mode, Playwright Chromium) |

The app is **zoneless**: it uses `provideZonelessChangeDetection()`, loads no `zone.js`, and relies on signals for reactive UI state. It builds with the `application` builder (esbuild). Components are declared in `AppModule` (`standalone: false`).

## Installing

```
npm ci
```

The scripts below call the Angular CLI through `npm run`, so you don't need a global `ng`.

## Development server

```
npm start
```

This starts a dev server at `http://localhost:4200/`. Point it at a running Encounter+ instance with the `remoteHost` query parameter:

```
http://localhost:4200/?remoteHost=192.168.1.10:8080
```

### Query parameters

| Parameter | Values | Effect |
|---|---|---|
| `remoteHost` | `host:port` | Encounter+ server to connect to. Falls back to the last host that connected successfully, then to `window.location.host`. |
| `viewMode` | `player` (default), `dm`, `spectator` | Controls which content is visible. |
| `runMode` | `normal`, `tv` | `tv` hides the interactive chrome, such as the zoom controls. Falls back to the run mode saved in Settings, then to `tv` when `device` is set. |
| `device` | e.g. `gameboard` | Marks a dedicated display device. `gameboard` also applies a 1.5× viewport scale. |
| `interactions` | `all` | Enables every interaction, whatever the screen settings say. |

User preferences (name and colour, max FPS, video playback, soft fog edges, run mode, dice material and whose dice to show, selected token, open panel) are kept in `localStorage`.

### Signing in

Encounter+ can ask players to sign in. The GM gives each player a code in the app (Settings → Server → Players & Sign-in), and the client exchanges it for an access token once per device.

- `SessionService` asks `GET /api/server` whether the app supports sign-in. An older app answers nothing useful there, and the client works as before.
- Tokens are kept per server id (`encounterplus.accessTokens` in `localStorage`), not per address, so a server whose address changes keeps its sign-in. A client the app served also writes `encounterplus.accessToken`, which sheets on the same origin read through the sheet SDK; a client served from elsewhere passes the token to entity pages as `#accessToken=…`.
- On every connection the socket signs in first (`authenticate { accessToken }`), before anything else is sent, and `GET /api` carries `Authorization: Bearer`. A token the app refuses — a new code, a revoked sign-in — is forgotten, and the client asks to sign in again.
- The sign-in dialog opens by itself the first time an app with sign-in is met, unless the user continued as a guest before; it never opens on a display (`runMode=tv`, `device`), which stays a guest — unless the app lets no guest in, and then it can't be dismissed. Settings has an Account section to sign in and out. A signed-in player's name and colour come from the app.
- A GM device (signed in with the GM code) gets every interaction, like `interactions=all`. What the map lets anyone else do follows the `interaction` the app sends, which is `none` for a guest who may only watch.

## Architecture

```
src/app
├── app.component.*        root component: connection, event dispatch, app-wide signals
├── app.module.ts          declarations + zoneless / HttpClient providers
├── core/
│   ├── map/               PixiJS rendering (see below)
│   ├── toolbar/, zoombar/ on-screen controls
│   ├── initiative-list/, combatant/
│   ├── message-list/, message/
│   ├── character-bar/     a signed-in player's characters, each opening its sheet
│   ├── resources-bar/     player-visible game resources (read only)
│   ├── floating-window/   movable windows for sheets, stat blocks and reference links
│   ├── overlay/, image-handout/, lightbox/, paused/, toast-list/
│   └── *-modal/           settings, about, sign-in (ng-bootstrap modals)
└── shared/
    ├── models/            data models mirroring the Encounter+ API (map, token, tile, light, wall, …)
    ├── services/          DataService (HTTP + WebSocket), SessionService (sign-in),
    │                      DiceService (3D dice), ToastService
    ├── icons/             game-icons glyph map for resource icons
    └── utils.ts
```

### Data flow

1. **Bootstrap.** `AppComponent` reads the query parameters into `AppState` and configures `DataService` with the remote host.
2. **Initial load.** `DataService.getData()` fetches the full state (`ApiData`) from `GET /api`.
3. **Live updates.** `DataService.connect()` opens a WebSocket to `/ws` that reconnects automatically. Incoming `WSEvent`s (`WSEventName` lists them: `mapLoaded`, `tokenMoved`, `fogUpdated`, `gameUpdated`, `messageCreated`, …) go to `AppComponent.handleEvent`. That method updates `AppState` and the Angular signals (`game`, `messages`, `screen`, `paused`), then forwards map changes to `MapComponent`.
4. **Outgoing events.** Player actions, such as moving a token, pinging or sending a message, go back to the server as `WSEvent`s through `DataService.send`.

The Angular UI (initiative, chat, toolbar, overlays) renders from signals. The map runs its own PixiJS ticker outside Angular change detection. In development builds, `provideCheckNoChangesConfig({ exhaustive: true })` flags any Pixi callback that changes Angular-rendered state without going through a signal.

### Map rendering (`core/map`)

`MapComponent` creates the `PIXI.Application` and a `pixi-viewport` `Viewport` for pan and zoom. The viewport holds a `MapContainer`, which stacks one **layer** (`layers/`) for each kind of content, listed here from bottom to top:

```
mapLayer: background → bottom tiles → grid → middle tiles → top tiles → drawings
lights → paths → auras → area effects → measurements → markers
monsters → vision / fog → effects → players → tools → overlay
```

- **Layers** (`layers/*-layer.ts`) own a collection of models and manage their views.
- **Views** (`views/*-view.ts`) draw a single object: a token, tile, aura, marker, area effect, measurement or pointer. `asset-artwork` / `asset-sprite` / `split-alpha-video` handle image and video assets.
- **Models** (`models/`) cover grid geometry (`square-grid`, `hex-grid`), measuring, snapping, hit testing, area-effect geometry and the shared asset `Loader`.
- **Tools** (`tools/`) let players place measurements and area effects. They draw their drafts in the tools layer and send the result to the server through `MapContainer.change`.
- **Renderers** (`renderers/vision-renderer.ts`) compute line of sight and fog from walls, lights and token sight.
- `TrackedObjectsContainer` shows tracked objects (physical tokens and pointers that a touch-enabled table display reports).

### Floating windows and dice

Character sheets, stat blocks and the links inside them open in floating windows (`core/floating-window`) that load the app's pages in an iframe. Windows remember where they were left, and entity windows fit their height to the page before they show.

`DiceService` throws 3D dice for roll messages. The renderer is the app's own `ep-dice.js`, loaded from the server the first time dice are thrown; an app without it shows no dice. Settings chooses the dice material and whose dice this browser shows.

## Build

```
npm run build          # development build
npm run build:prod     # production build → dist/web-client/browser
npm run package        # production build + zip → dist/web-client.zip
```

`dist/web-client.zip` is the archive Encounter+ imports. `node scripts/package.mjs` packs an existing production build without rebuilding; it also writes a legacy `meta.json` (`scripts/legacy-meta.mjs`) for older app builds that read the version from it.

## Releasing

`package.json` owns the version; `src/manifest.json` follows it. Bump both and tag in one step, then push:

```
npm version 0.9.18
git push --follow-tags
```

The tag triggers the Release workflow (`.github/workflows/release.yml`). It builds with the production configuration and publishes `web-client.zip` and `manifest.json` as a GitHub release titled `v0.9.18`. A pre-release suffix (`npm version 0.9.18-beta`) publishes a pre-release; Encounter+ lists it but never offers it as an update. The workflow refuses to release when the tag, `package.json` and `src/manifest.json` disagree.

A newly created release is announced in Discord through the `WEBCLIENT_DISCORD_WEBHOOK_URL` repository secret. Without the secret the step is skipped, and a failed announcement doesn't fail the run.

To rebuild an existing release, run the Release workflow manually with its tag. The assets are replaced, and Discord isn't notified again.

## Tests

```
npm test               # Vitest in watch mode
npm run test:ci        # single run
```

Specs run in headless Chromium through Playwright, with a 1280×800 viewport (`angular.json` → `test`). On a new machine, download that browser once with `npx playwright install chromium`. `vitest-base.config.mts` holds the Vitest settings the builder merges in.

Specs sit next to the code they cover (`*.spec.ts`). `core/map/testing/` and `shared/models/testing/` hold stubs and fixtures.

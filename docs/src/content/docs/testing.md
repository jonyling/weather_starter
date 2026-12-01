---
title: Testing
description: Test commands, coverage boundaries, database isolation, and docs validation.
---

## Commands

Run from the `weather_starter` root:

```bash
npm test
npm run test:watch
npx vitest run backend/src/routes/locations.errors.test.ts
npx vitest run -t 'rejects duplicate coordinates'
```

`vitest.config.ts` includes `backend/src/**/*.test.ts` and `frontend/src/**/*.test.ts`, uses the Node environment and forked workers, and disables file parallelism. It sets `NODE_ENV=test` and `LOG_LEVEL=silent`.

## Existing coverage

| Test file | Behavior exercised |
| --- | --- |
| `backend/src/server.test.ts` | Health endpoint and frontend log-event validation |
| `backend/src/routes/locations.test.ts` | Initial weather refresh on create and deletion |
| `backend/src/routes/locations.errors.test.ts` | Coordinate validation, ordering, duplicates, missing IDs, refresh persistence, and provider/unexpected failures |
| `backend/src/weather.test.ts` | Provider payload mapping, nearest-area/station/region selection, forecast fields, and partial failure handling |
| `frontend/src/components/mapPins.test.ts` | Pin labels, HTML escaping, selected styling, and map framing |
| `frontend/src/useMyLocation.test.ts` | Geolocation options/errors, creation, exact duplicate selection, and retry behavior |
| `frontend/src/mapClickAddLocation.test.ts` | Map-coordinate creation, duplicate handling, failures, logging, and retry behavior |

Frontend tests exercise helpers through injected dependencies. There is no DOM environment or browser end-to-end test suite configured here. Map interaction, visual themes, focus behavior, and layout still need browser checks.

## Isolate database tests

`db.ts` opens SQLite and applies migrations at module import. The API tests create a temporary directory and set `process.env.DATABASE_PATH` **before dynamically importing** the server. This avoids opening the normal development database.

Follow the existing pattern when adding a database-backed test:

1. Create a temporary directory and set `DATABASE_PATH` before importing `server.ts` or `db.ts`.
2. Call `createApp({ serveFrontend: false, enableRequestLogging: false, weatherClient })`.
3. Inject a deterministic client so tests do not call live weather services.
4. Use `resetStore()` between cases that require an empty database and reset ID sequence.
5. Close the handle with `closeDatabase()` and remove the temporary directory during teardown.

Tests in the same worker reuse the imported module and its connection. The current Vitest configuration runs test files without parallelism; preserve that setup unless the connection and module-isolation strategy is also reviewed.

## Provider and frontend seams

Weather-client tests stub global `fetch` with endpoint-specific payloads and restore globals after each case. Route tests inject a client through `createApp({ weatherClient })`, allowing provider errors to be tested separately from transport behavior.

For frontend helper tests, inject `create`, `select`, `logInteraction`, and, for geolocation, `getCurrentPosition`. This keeps coordinate and error logic testable without mounting React or Leaflet.

## Build and lint checks

```bash
npm run lint
npm run build
npm run docs:build
```

The application build typechecks and builds the frontend, then compiles the backend with TypeScript. The docs build compiles the independent Starlight site and generates its search index. It does not run the application tests.

For a docs-only TypeScript check after Astro has generated its types:

```bash
npm exec --workspace docs -- tsc --noEmit --project tsconfig.json
```

The docs build prepares Mermaid containers and bundles the browser renderer. Diagrams are rendered client-side; successful compilation alone does not prove their Mermaid syntax is valid. Check diagrams in the browser or validate their source with Mermaid's parser when changing them.

## Manual checks

With the application running, add a Singapore coordinate, select it, refresh it, and delete it. Check duplicate and out-of-bounds errors. Exercise geolocation permission denial and map click-to-add. Switch themes and reload to verify persistence.

For documentation changes, open `npm run docs`, follow the sidebar and cross-page links, check search after a production build, and inspect architecture diagrams in both Starlight color modes.

Source: `vitest.config.ts`, the test files listed above, `package.json`, and `docs/package.json`.

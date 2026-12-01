---
title: Backend
description: Express composition, storage mapping, migrations, logging, and extension points.
---

## Application factory

`backend/src/server.ts` exports async `createApp(options)`. It creates an Express application without opening a listening socket, which lets Supertest exercise routes in tests. The executable entry point calls it and listens on `127.0.0.1` using `PORT` or `3000`.

| Option | Behavior |
| --- | --- |
| `serveFrontend` | Enables Vite middleware or production static serving; defaults off when `NODE_ENV=test` |
| `enableRequestLogging` | Enables `pino-http`; defaults off when `NODE_ENV=test` |
| `weatherClient` | Injects the provider used by the locations router; otherwise uses `SingaporeWeatherClient` |

Middleware is mounted in this order: request logging, JSON parsing, `/health`, `/api/logs`, the locations router under `/api`, optional frontend serving, and the final error handler. Unexpected errors are logged and returned as `500` with `{ "detail": "Internal server error" }`.

## Location routes

`createLocationsRouter({ weatherClient })` separates HTTP behavior from storage and upstream fetching. Its injected client implements:

```ts
interface WeatherClient {
  getCurrentWeather(latitude: number, longitude: number): Promise<WeatherSnapshot>;
}
```

Creation coerces coordinates with `Number()`, checks for `NaN`, and enforces latitude `1.1`–`1.5` and longitude `103.6`–`104.1`, including the boundaries. Numeric strings are accepted. Coordinates are stored without rounding; duplicate detection uses exact latitude/longitude equality.

The database layer names a duplicate error `DuplicateLocationError`, which the router maps to `409`. Missing records return `404`. A provider error during initial creation preserves the inserted row and returns `201`; during explicit refresh it returns `502`. See the [API reference](/api/) for endpoint details.

## SQLite and Drizzle

`db.ts` opens `DatabaseSync` from `node:sqlite`, enables WAL journaling, and passes a custom callback to Drizzle's `sqlite-proxy` driver. The exported storage functions are async, while the underlying SQLite statements execute synchronously.

At module import, the database directory is created and committed migrations are applied with top-level `await`. Both the default database path and `backend/drizzle` migration path are resolved from the current working directory. Set `DATABASE_PATH` before importing this module when using a separate database, especially in tests.

| Function | Responsibility |
| --- | --- |
| `listLocations()` | Returns all records ordered by `created_at` descending, then ID descending |
| `createLocation(lat, lon)` | Checks duplicates and inserts placeholder weather |
| `getLocation(id)` | Returns one record or `null` |
| `updateWeather(id, snapshot)` | Replaces the weather fields and returns the updated record or `null` |
| `deleteLocation(id)` | Deletes a row and reports whether it existed |
| `resetStore()` | Deletes rows and resets the location ID sequence; used by tests |
| `closeDatabase()` | Closes the SQLite handle |

## Data mapping

The `locations` table contains one row per coordinate pair and has a unique index across `(latitude, longitude)`. Coordinates, creation timestamp, and all scalar weather fields are columns. `forecast_periods` and `daily_forecast` are JSON text columns.

Drizzle property names use camelCase, while SQL column names and API fields use snake_case. `weatherToColumns()` flattens a weather snapshot into storage columns; `rowToRecord()` reconstructs the API's nested `weather` object.

New rows start with `condition: "Not refreshed"`, `source: "not-refreshed"`, null scalar metrics, and empty forecast arrays. `created_at` is generated from an ISO timestamp with the timezone suffix and fractional seconds removed. It is a creation timestamp, not a provider observation time.

## Migrations and adding fields

For a new weather metric:

1. Update the persisted `WeatherSnapshot` type and table in `backend/src/schema.ts`.
2. Run `npm run db:generate` and review the generated SQL and migration metadata.
3. Update `defaultWeather`, `weatherToColumns`, and `rowToRecord` in `db.ts`.
4. Extend the provider snapshot type and mapping in `weather.ts`.
5. Update `frontend/src/types.ts`, affected UI components, and tests.

`npm run db:migrate` invokes Drizzle Kit explicitly. Normal backend startup also applies committed migrations automatically. Generate a new migration for schema changes instead of editing an already applied migration.

## Logging

Pino writes JSON to stdout and, outside tests, to `LOG_FILE_PATH` or `backend/logs/app.log`. Every log has `service: "weather-starter"`. `pino-http` records requests; the final error handler records unexpected exceptions; creation logs a warning when a provider error leaves placeholder weather.

The frontend sends interaction events to `POST /api/logs`. The API validates the event name and logs optional metadata and page path with `source: "frontend"`. The browser sender is best effort and ignores network failures. Coordinates can appear in these events. File rotation is not configured in this codebase.

Source: `backend/src/server.ts`, `backend/src/routes/locations.ts`, `backend/src/db.ts`, `backend/src/schema.ts`, `backend/src/logger.ts`, and `drizzle.config.ts`.

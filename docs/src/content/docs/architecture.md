---
title: Architecture
description: Runtime boundaries, request flows, and the stored weather snapshot model.
---

## Runtime boundaries

The weather application has one HTTP server. Express mounts API routes first, then serves the React application using Vite middleware during development or static files in production. The browser calls relative `/api` paths, so the main development flow needs no separate API proxy or CORS configuration.

```mermaid
flowchart TB
  subgraph Browser["Browser"]
    React["React dashboard and context store"]
    Map["React Leaflet map"]
  end
  Proxy["Portless in development"] --> Express["Express: server.ts"]
  React -->|"HTTP through Portless in development"| Proxy
  React -->|"Direct HTTP in production"| Express
  Express --> Routes["Locations router"]
  Express --> Logs["Pino request and interaction logs"]
  Express --> Assets["Vite middleware or frontend/dist"]
  Routes --> DB["db.ts: Drizzle sqlite-proxy"]
  DB --> SQLite[("node:sqlite database")]
  Routes --> Client["SingaporeWeatherClient"]
  Client --> OpenAPI["api-open.data.gov.sg: realtime APIs"]
  Client --> LegacyAPI["api.data.gov.sg: four-day forecast"]
  Map --> Tiles["OpenStreetMap tile server"]
  Docs["Astro Starlight docs server"]
```

The docs server runs separately on port 4321. Weather provider requests originate from the backend; map tiles are requested directly by the browser.

## Snapshot lifecycle

`locations` stores coordinates and the latest weather fields together in one row. Reads return saved values. There is no background worker, provider cache shared across locations, polling loop, or history table.

Creating a location is a two-stage operation: insert placeholder weather, then fetch and save a snapshot. The insert is not rolled back if the subsequent provider call fails.

```mermaid
sequenceDiagram
  actor User
  participant UI as React store
  participant API as Locations router
  participant DB as SQLite
  participant Provider as Weather client
  User->>UI: Add coordinates
  UI->>API: POST /api/locations
  API->>DB: Insert location with placeholder weather
  API->>Provider: getCurrentWeather(latitude, longitude)
  alt Snapshot returned
    Provider-->>API: Snapshot, possibly with missing metrics
    API->>DB: Replace stored weather fields
    API-->>UI: 201 Location with snapshot
  else WeatherProviderError thrown
    Provider-->>API: Provider error
    API-->>UI: 201 Location with placeholder weather
  else Unexpected error thrown
    Provider-->>API: Unexpected error
    API-->>UI: 500 Internal server error
  end
  Note over DB: The inserted location remains even after a failed initial refresh
  opt Create returned successfully
    UI->>API: GET /api/locations
    API->>DB: Read stored rows, newest first
    API-->>UI: Locations
    UI->>UI: Select the created location
  end
```

On explicit refresh, the router looks up the existing location, calls the weather client, and replaces the snapshot. A thrown `WeatherProviderError` produces `502`; an unexpected exception produces `500`. In either case the existing snapshot is retained because the update was not reached.

The concrete weather client catches many individual upstream failures and returns null fields instead of throwing. Such a partial or unavailable snapshot is still persisted by a successful refresh. See [Weather data](/weather-data/) for the exact failure boundaries.

## State ownership

| State | Owner | Lifetime |
| --- | --- | --- |
| Coordinates and latest weather | SQLite | Persists across app restarts |
| Locations list and selected ID | React context | Reloaded from the API on page mount |
| Form, search, and map modal state | Individual React components | Current browser session/component lifetime |
| Chosen dashboard theme | Browser `localStorage` | Persists on that browser under `weather-theme` |
| Request and interaction events | Pino stdout and log file | Depends on external log retention |

## Source layout

| Directory | Responsibility |
| --- | --- |
| `backend/src` | Express app, API routes, provider client, storage, and tests |
| `backend/drizzle` | SQL migrations and Drizzle migration metadata |
| `frontend/src` | React UI, API wrapper, state, themes, map helpers, and tests |
| `scripts` | Development/production launchers, health check, and reset |
| `docs/src/content/docs` | Published Starlight documentation pages |

Source: `backend/src/server.ts`, `backend/src/routes/locations.ts`, `backend/src/db.ts`, and `frontend/src/state/store.tsx`.

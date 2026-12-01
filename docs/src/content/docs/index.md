---
title: Weather Starter
description: Developer documentation for the Singapore weather dashboard.
---

Weather Starter is a TypeScript application for saving Singapore coordinates and viewing their latest stored weather. The dashboard combines area forecasts, nearby station readings, air quality, a location map, and selectable visual themes.

Add a location by entering coordinates, using browser geolocation, or clicking the expanded map. Creating a location attempts an initial weather refresh. After that, the dashboard reads the stored snapshot until you press **Refresh**.

## System at a glance

```mermaid
flowchart LR
  Browser["React dashboard"] -->|"Same-origin /api requests"| Server["Express application"]
  Server -->|"Drizzle and node:sqlite"| DB[("SQLite snapshots")]
  Server -->|"Create or refresh"| Weather["data.gov.sg weather APIs"]
  Browser -->|"Map tiles"| OSM["OpenStreetMap"]
```

The frontend uses React 18, Vite, Tailwind CSS, and React Leaflet. The backend uses Express, Drizzle ORM, Node's built-in SQLite driver, and Pino logging. The documentation is a separate Astro Starlight workspace.

## Explore the codebase

| Page | What you will find |
| --- | --- |
| [Getting started](/getting-started/) | Installation, local servers, configuration, and production commands |
| [Architecture](/architecture/) | Process boundaries, request flows, and the snapshot lifecycle |
| [Backend](/backend/) | Application factory, routing, SQLite, migrations, and logging |
| [Frontend](/frontend/) | React state, component responsibilities, map interactions, and errors |
| [Weather data](/weather-data/) | Provider endpoints, spatial matching, fields, and failure handling |
| [API reference](/api/) | Request bodies, response shapes, and status codes |
| [Themes](/themes/) | Theme selection, CSS conventions, and adding a theme |
| [Testing](/testing/) | Existing coverage, isolated databases, and validation commands |

## Important behavior

- Reloading the page or selecting a location does not fetch fresh provider data.
- Each location has one current snapshot; refresh replaces it. There is no weather history or scheduled polling.
- Coordinates must fall within the backend's Singapore bounding box. Duplicate checks use the exact coordinate pair.
- Locations are shared through one server-side database. The application has no authentication or per-user ownership layer.
- Missing provider values are displayed as placeholders. A successful HTTP response does not guarantee every weather metric is available.

Source entry points: `backend/src/server.ts`, `frontend/src/App.tsx`, and `frontend/src/state/store.tsx`.

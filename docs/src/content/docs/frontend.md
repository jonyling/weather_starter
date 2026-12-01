---
title: Frontend
description: React components, API access, state transitions, and location interactions.
---

## Entry points and components

`main.tsx` mounts `App` inside React Strict Mode and imports `index.css`. `App` wraps the layout in `StoreProvider`, making location state available throughout the dashboard.

```mermaid
flowchart TB
  App["App"] --> Store["StoreProvider"]
  Store --> Layout["Layout"]
  Layout --> Sidebar["Sidebar"]
  Layout --> Hero["Hero"]
  Layout --> Theme["ThemeSelector"]
  Sidebar --> Form["AddLocationForm"]
  Sidebar --> Cards["SidebarCard list"]
  Hero --> Forecast["HourlyStrip and TenDayForecast"]
  Hero --> Map["WeatherMapCard"]
  Hero --> Tiles["TileGrid"]
  Store --> API["api.ts"]
  API --> Server["Same-origin /api"]
```

| Component | Responsibility |
| --- | --- |
| `Sidebar` | Filters saved locations by area or condition; shows loading and empty states |
| `AddLocationForm` | Adds coordinates manually or through browser geolocation; displays local errors |
| `SidebarCard` | Selects or deletes a saved location and displays a compact snapshot |
| `Hero` | Displays the selected location, forecast panels, map, metrics, and refresh button |
| `HourlyStrip` | Displays the provider's 24-hour regional periods; these are not hourly measurements |
| `TenDayForecast` | Displays `daily_forecast`; despite its filename, its heading uses the actual number of returned days |
| `WeatherMapCard` | Shows a map preview and an expanded interactive map |
| `TileGrid` | Displays conditions, temperature, rainfall, humidity, wind, UV, and air quality |
| `ThemeSelector` | Selects the app theme and updates weather-related HTML attributes |

The first record in the newest-first list receives the **Home** label. There is no separate persisted home-location setting.

## Context store

`state/store.tsx` owns `locations`, `selectedId`, `isAdding`, `isLoading`, `refreshingId`, and `error`. `useStore()` accesses actions and state; `useSelectedLocation()` returns the selected record. The effective selection falls back to the first record when the previous selection is missing, and becomes `null` for an empty list.

On mount, `load()` calls `GET /api/locations`, saves the returned list, and chooses the first location if none is already selected. This reads saved snapshots only.

| Action | API operation and state update |
| --- | --- |
| `create(payload)` | POST a location, reload the list, select the created ID, and close the add form |
| `refresh(id)` | Mark the refreshing ID, POST refresh, reload the list, then clear the refreshing ID |
| `remove(id)` | DELETE the location and reload the list; effective selection handles a removed selected record |
| `select(id)` | Changes selection locally without a provider request |

Mutations emit interaction events. `create()` stores and rethrows errors so forms and map helpers can show them. `refresh()` and `remove()` store errors without rethrowing. The current layout does not render a global error banner, so a stored refresh/delete error is not automatically visible as an inline message.

`load()` catches its own failures and returns an empty array without clearing an existing list. Consequently, a successful mutation followed by a failed reload can leave stale displayed data. This is separate from an HTTP failure of the mutation itself.

## API wrapper

`api.ts` uses `fetch` against `/api`, decodes JSON, and throws `ApiRequestError` with the server's `detail` and HTTP status. A `204` response maps to `null`.

`logInteraction()` posts the event, metadata, and current page path to `/api/logs` with `keepalive: true`. It does not block the main action and ignores network failures.

## Adding locations

All three entry paths use the context store's `create()` action, so validation and persistence remain on the backend.

- **Manual form:** converts input strings to numbers and submits latitude and longitude.
- **Use my location:** `browserGetCurrentPosition()` calls browser geolocation with a 10-second timeout and no forced high-accuracy setting. `addMyLocation()` maps permission, unavailable-position, unsupported-browser, and timeout errors to messages. The returned coordinate still has to pass the backend's Singapore bounds check.
- **Map click:** `mapClickAddLocation()` submits raw click coordinates from the expanded map. The component disables further map additions while one is pending.

The geolocation and map helpers accept injected dependencies for tests. If creation fails with a duplicate error, they select an existing location only when the exact coordinates match a record already in the store. They still return a failure result for the UI to display.

## Map behavior

The dashboard preview is noninteractive. Clicking it opens a React portal containing a fullscreen map with dragging, zooming, selectable markers, and click-to-add. Escape closes the expanded map; the component temporarily disables body scrolling while it is open.

Tiles come directly from `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. `mapPins.ts` determines the view: Singapore center at zoom 11 for no locations, a single location at zoom 12, or bounds fitted around multiple locations. Multi-location fitting caps zoom at 13.

Markers use Leaflet `DivIcon` HTML built by `pinHtml()`. Dynamic text is escaped with `escapeHtml()` before interpolation. The selected marker receives a distinct class and a higher stacking order.

## Formatting and missing values

Temperature helpers round finite values and show `--°` when missing. Metric tiles use placeholders for unavailable numbers. Wind is stored in knots and converted to km/h by multiplying by `1.852`. Times use the browser's locale and timezone; the UI does not force Singapore time.

Source: `frontend/src/App.tsx`, `frontend/src/state/store.tsx`, `frontend/src/api.ts`, `frontend/src/components/`, `frontend/src/useMyLocation.ts`, and `frontend/src/mapClickAddLocation.ts`.

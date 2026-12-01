---
title: API reference
description: Weather Starter HTTP endpoints, payloads, responses, and error behavior.
---

The API is served by the same Express application as the dashboard. Except for `/health`, all endpoints below use the `/api` prefix. There is no authentication or per-user location ownership.

## Endpoints

| Method | Path | Success | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | `200` | Returns `{ "status": "healthy" }` |
| `GET` | `/api/locations` | `200` | Returns `{ "locations": Location[] }`, newest first |
| `POST` | `/api/locations` | `201` | Creates a location and attempts its initial weather refresh |
| `GET` | `/api/locations/:id` | `200` | Returns one saved location |
| `POST` | `/api/locations/:id/refresh` | `200` | Fetches provider data, replaces the stored snapshot, and returns the location |
| `DELETE` | `/api/locations/:id` | `204` | Deletes a saved location; no response body |
| `POST` | `/api/logs` | `204` | Records a frontend interaction event; no response body |

Listing and reading locations return stored snapshots without contacting the weather provider. The health endpoint returns a static status; it does not probe SQLite or external weather APIs per request.

## Create a location

Send JSON with numeric latitude and longitude:

```json
{
  "latitude": 1.3508,
  "longitude": 103.839
}
```

Latitude must be between `1.1` and `1.5`, longitude between `103.6` and `104.1`, inclusive. Numeric strings are also accepted through `Number()` coercion. The server stores the raw numeric values without rounding.

An exact duplicate coordinate pair returns `409`. A different coordinate in the same forecast area can create a separate location.

## Location response

Create, get, and refresh return a location object. The following is an illustrative response shape; values depend on provider availability:

```json
{
  "id": 1,
  "latitude": 1.3508,
  "longitude": 103.839,
  "created_at": "2026-11-29T05:00:00",
  "weather": {
    "condition": "Cloudy",
    "observed_at": "2026-11-29T13:00:00+08:00",
    "source": "api-open.data.gov.sg",
    "area": "Bishan",
    "valid_period_text": "1 pm to 3 pm",
    "temperature_c": 29,
    "humidity_percent": 80,
    "rainfall_mm": 0,
    "wind_speed_knots": 6,
    "wind_direction_degrees": 90,
    "forecast_low_c": 25,
    "forecast_high_c": 32,
    "uv_index": 3,
    "psi_twenty_four_hourly": 40,
    "pm25_one_hourly": 8,
    "air_quality_region": "central",
    "forecast_periods": [
      { "label": "1 pm to 6 pm", "forecast": "Cloudy" }
    ],
    "daily_forecast": [
      {
        "date": "2026-11-30",
        "forecast": "Thundery Showers",
        "temperature_low_c": 25,
        "temperature_high_c": 32
      }
    ]
  }
}
```

Snapshot scalar fields can be null; arrays can be empty. A placeholder record has `condition: "Not refreshed"` and `source: "not-refreshed"`. A provider-derived snapshot can instead have `condition: "Unavailable"` and an empty `observed_at`. These cases are explained in [Weather data](/weather-data/).

## Errors

Handled route errors have a JSON body with a `detail` string:

```json
{ "detail": "Location already exists" }
```

| Status | Trigger | Detail |
| --- | --- | --- |
| `422` | Missing or non-numeric coordinates after coercion | `latitude and longitude are required` |
| `422` | Coordinates outside the accepted bounds | `Coordinates must be within Singapore (lat 1.1-1.5, lon 103.6-104.1)` |
| `409` | Exact coordinate duplicate | `Location already exists` |
| `404` | Missing get/refresh/delete target, or non-integer delete ID | `Location not found` |
| `502` | Explicit refresh throws `WeatherProviderError` | Provider error message |
| `422` | Invalid frontend event name | `event is required` |
| `500` | Unexpected exception handled by the final middleware | `Internal server error` |

Creation still returns `201` with placeholder weather when its initial refresh throws `WeatherProviderError`. It returns `500` on unexpected refresh exceptions, but the location was already inserted. Check the saved list before retrying a failed create, since a retry may encounter a duplicate.

The real weather client converts many upstream failures into partial snapshots. Therefore provider unavailability does not always cause `502`; a refresh can return `200` with missing metrics.

## Frontend interaction logging

`POST /api/logs` accepts:

```json
{
  "event": "location_refresh_clicked",
  "metadata": { "locationId": 1 },
  "page": "/"
}
```

The event must match `^[a-z][a-z0-9_.:-]{1,63}$`: 2–64 characters, starting with a lowercase letter, followed by lowercase letters, numbers, underscores, periods, colons, or hyphens. Metadata and page are optional. Object-valued metadata and string-valued page paths are included in the log.

## Try the API locally

With `npm run dev` running, these requests create data and refresh/delete location ID 1. Replace the ID with the one returned by creation:

```bash
curl http://weather-starter.localhost:1355/health
curl http://weather-starter.localhost:1355/api/locations
curl -X POST http://weather-starter.localhost:1355/api/locations \
  -H 'Content-Type: application/json' \
  -d '{"latitude":1.3508,"longitude":103.839}'
curl -X POST http://weather-starter.localhost:1355/api/locations/1/refresh
curl -X DELETE http://weather-starter.localhost:1355/api/locations/1
```

For `npm start`, use `http://127.0.0.1:3000` unless `PORT` is configured differently.

Source: `backend/src/server.ts`, `backend/src/routes/locations.ts`, `backend/src/db.ts`, and `frontend/src/types.ts`.

---
title: Weather data
description: Provider requests, spatial matching, snapshot fields, and partial failures.
---

## Provider client

`SingaporeWeatherClient` in `backend/src/weather.ts` builds a single `WeatherSnapshot` for a latitude/longitude pair. The router supplies the optional `WEATHER_API_KEY`. Constructor options also allow a different realtime `baseUrl`, request timeout, and user agent for programmatic callers.

Each refresh starts ten concurrent tasks. One task fetches PSI and PM2.5 in parallel, giving eleven upstream HTTP requests in total. There is no retry or cross-location request cache in this client.

## Endpoints and fields

Realtime paths below are appended to `https://api-open.data.gov.sg/v2/real-time/api/`. The four-day forecast uses the separate legacy host shown in the table.

| Endpoint | Snapshot fields | Selection |
| --- | --- | --- |
| `two-hr-forecast` | `condition`, `observed_at`, `area`, `valid_period_text` | Nearest forecast-area label coordinate; falls back to the first forecast if no usable area match exists |
| `air-temperature` | `temperature_c` | Nearest station with a reading |
| `relative-humidity` | `humidity_percent` | Nearest station with a reading |
| `rainfall` | `rainfall_mm` | Nearest station with a reading |
| `wind-speed` | `wind_speed_knots` | Nearest station with a reading |
| `wind-direction` | `wind_direction_degrees` | Nearest station with a reading |
| `uv` | `uv_index` | First index entry from the first returned record; nationwide |
| `psi` and `pm25` | `psi_twenty_four_hourly`, `pm25_one_hourly`, `air_quality_region` | Nearest region from PSI metadata; shared region name for both metrics |
| `twenty-four-hr-forecast` | `forecast_low_c`, `forecast_high_c`, `forecast_periods` | General temperature range and regional forecast periods |
| `https://api.data.gov.sg/v1/environment/4-day-weather-forecast` | `daily_forecast` | Forecast days from the first item |

The configurable `baseUrl` affects the realtime APIs only; the legacy forecast host is fixed in the current implementation.

## Spatial and time selection

Nearest-area, station, and region matching compare squared latitude/longitude distance. They do not calculate road distance or geodesic distance. Each metric can come from a different nearby station, depending on which stations have data.

The 24-hour forecast uses five hard-coded region centers (`west`, `north`, `central`, `south`, `east`) and falls back to central region text where needed. The client uses the first items/records/readings in the returned provider arrays rather than sorting the payload by observation time.

`observed_at` comes from the two-hour forecast's `update_timestamp` or `timestamp`. It is not a timestamp synthesized from every metric. When that forecast request fails, it is an empty string even if individual station readings are available. Numeric reading timestamps are not stored separately in the location record.

## Snapshot structure

The persisted/API snapshot allows nullable scalar fields and always includes the two forecast arrays.

| Group | Fields and units |
| --- | --- |
| Description | `condition`, `source`, `area`, `valid_period_text`, `observed_at` |
| Station measurements | Temperature in °C, humidity in percent, rainfall in mm, wind speed in knots, direction in degrees |
| Forecast range | `forecast_low_c`, `forecast_high_c` in °C |
| Environment | `uv_index` and `psi_twenty_four_hourly` are indices; `pm25_one_hourly` is in µg/m³; `air_quality_region` identifies the region |
| Regional periods | `forecast_periods`: objects with `label` and `forecast` |
| Daily forecast | `daily_forecast`: objects with `date`, `forecast`, `temperature_low_c`, and `temperature_high_c` |

The condition is an area forecast, while temperature and other station metrics are observations. The record combines different products; it is not a single station observation at one instant. The successful client sets `source` to `api-open.data.gov.sg`, including when the daily forecast portion came from the legacy host.

## Failures and unavailable data

Each HTTP request uses an `AbortController`, with an 8-second default timeout. Requests send JSON accept headers and a user agent. HTTP 429 becomes a rate-limit error, 401/403 become API-key rejection errors, other unsuccessful HTTP statuses become provider errors, and transport/JSON failures become `Unable to reach weather provider`.

Most task failures are caught inside `getCurrentWeather()` and converted into missing data:

```mermaid
flowchart TD
  Start["Create or explicit refresh"] --> Fetch["Concurrent provider requests"]
  Fetch --> Forecast{"Two-hour request returned a payload?"}
  Forecast -->|"No"| Empty["Unavailable condition and empty timestamp"]
  Forecast -->|"Yes"| Validate{"Forecast payload is usable?"}
  Validate -->|"No"| Error["Throw WeatherProviderError"]
  Validate -->|"Yes"| Area["Resolve nearest area forecast"]
  Empty --> Merge["Merge available metrics; missing values stay null"]
  Area --> Merge
  Merge --> Save["Persist replacement snapshot"]
  Error --> Route["Create: 201 placeholder; refresh: 502"]
```

A failed temperature request does not discard the other metrics. PSI and PM2.5 share one task: if either fails, both air-quality values become null. Failed forecast-card tasks yield empty arrays.

A failed two-hour network request produces an `Unavailable` base snapshot. In contrast, a returned two-hour payload with a nonzero provider code, no items, or no forecasts throws during payload interpretation. This distinction determines whether the route persists an unavailable snapshot or returns its provider-error behavior.

Successful refreshes replace the whole snapshot, so missing new values can overwrite older non-null readings. The client does not merge new metrics into the previous stored snapshot.

Source: `backend/src/weather.ts`, `backend/src/weather.test.ts`, `backend/src/schema.ts`, and `backend/src/routes/locations.ts`.

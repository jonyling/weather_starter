---
title: Getting started
description: Install dependencies, configure Weather Starter, and run the application and docs.
---

## Prerequisites

Use Node.js 24 and npm. The backend imports `node:sqlite`, and the docs depend on Astro 7, so older Node runtimes may not work. Run the commands below from the `weather_starter` directory: database and migration paths depend on the working directory.

## Install and configure

```bash
cd weather_starter
npm install
cp .env.example .env
```

The root npm project has three workspaces: `backend`, `frontend`, and `docs`. One root install installs their dependencies.

The backend loads `.env` through `dotenv/config`. `WEATHER_API_KEY` is optional and is sent to the provider as `x-api-key` when configured. Keep local credentials in `.env`.

## Run the application

```bash
npm run dev
```

The development script starts `tsx watch backend/src/server.ts` through Portless. With the default settings, open `http://weather-starter.localhost:1355`. Portless assigns the backend's internal `PORT`; Express serves both `/api` and the frontend through Vite middleware.

The SQLite database and its parent directory are created on first backend import. Committed migrations run automatically before the app starts serving requests.

To check a running development instance:

```bash
WEATHER_STARTER_URL=http://weather-starter.localhost:1355 npm run doctor
```

`doctor` checks that `/health` and `/api/locations` return successful HTTP responses. It does not fetch weather or validate external provider availability.

## Run the documentation

```bash
npm run docs
```

Open `http://localhost:4321`. This is a separate server from the weather application. If Astro reports an existing docs server, use that server or stop it before restarting:

```bash
npm run docs -- stop
```

Build the static site with `npm run docs:build`. Pages live in `docs/src/content/docs/`; fenced `mermaid` blocks are handled by the integration configured before Starlight in `docs/astro.config.mjs`.

## Configuration

| Variable | Default | Used by |
| --- | --- | --- |
| `WEATHER_API_KEY` | Unset | Backend weather client; optional provider API key |
| `DATABASE_PATH` | `backend/weather.db` under the current directory | SQLite connection and reset script |
| `LOG_FILE_PATH` | `backend/logs/app.log` under the current directory | Backend JSON file logging |
| `LOG_LEVEL` | `info`; `silent` in tests | Pino logger |
| `PORT` | `3000` when starting the server directly | Express; Portless injects it in normal development |
| `PORTLESS_PORT` | `1355` | Development proxy |
| `PORTLESS_HTTPS` | `0` | Development proxy |
| `NODE_ENV` | Determined by the launch environment | Frontend serving mode and logging defaults |
| `WEATHER_STARTER_URL` | `http://127.0.0.1:3000` | `doctor` script |

The development launcher reads Portless settings before the backend loads `.env`, so set overrides in the shell, for example `PORTLESS_PORT=1356 npm run dev`. `WEATHER_STARTER_URL` must also be present in the script's environment; `doctor.mjs` does not load `.env`.

The current frontend uses relative `/api` URLs. Although `frontend/.env.local.example` mentions `VITE_API_TARGET` and `VITE_BACKEND_PORT`, the current Vite configuration does not consume them.

## Build and start production locally

```bash
npm run build
npm start
```

The build produces `frontend/dist` and `backend/dist`. The start script sets `NODE_ENV=production`, and Express serves the compiled frontend and API at `http://127.0.0.1:3000` by default. The server binds to loopback (`127.0.0.1`). The docs build is independent of the application build.

## Reset local data

Stop the backend before running:

```bash
npm run reset
```

This removes the configured SQLite database and its `-wal` and `-shm` files, deleting saved locations and weather snapshots. Restarting the app recreates the database through migrations.

Source: `scripts/dev.mjs`, `scripts/start.mjs`, `scripts/doctor.mjs`, `scripts/reset.mjs`, `backend/src/server.ts`, and `.env.example`.

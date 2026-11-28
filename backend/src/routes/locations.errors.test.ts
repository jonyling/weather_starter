import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WeatherProviderError, type WeatherSnapshot } from '../weather.js';

const weather: WeatherSnapshot = {
  condition: 'Rainy',
  observed_at: '2026-05-04T00:00:00Z',
  source: 'test',
  area: 'Bishan',
  valid_period_text: 'Now',
  temperature_c: 27,
  humidity_percent: 90,
  rainfall_mm: 2,
  wind_speed_knots: 6,
  wind_direction_degrees: 90,
  forecast_low_c: 24,
  forecast_high_c: 30,
  uv_index: 3,
  psi_twenty_four_hourly: 40,
  pm25_one_hourly: 8,
  air_quality_region: 'central',
  forecast_periods: [{ label: 'Now', forecast: 'Rainy' }],
  daily_forecast: [
    { date: '2026-05-04', forecast: 'Rainy', temperature_low_c: 24, temperature_high_c: 30 },
  ],
};

describe('locations API validation and error handling', () => {
  let tempDir: string;
  let app: Awaited<ReturnType<typeof import('../server.js').createApp>>;
  let behavior: () => Promise<WeatherSnapshot>;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'weather-starter-test-'));
    process.env.DATABASE_PATH = join(tempDir, 'weather.db');
    process.env.LOG_LEVEL = 'silent';

    const { createApp } = await import('../server.js');
    app = await createApp({
      serveFrontend: false,
      enableRequestLogging: false,
      weatherClient: {
        getCurrentWeather: () => behavior(),
      },
    });
  });

  beforeEach(async () => {
    behavior = async () => weather;
    const { resetStore } = await import('../db.js');
    await resetStore();
  });

  afterAll(async () => {
    const { closeDatabase } = await import('../db.js');
    closeDatabase();
    await rm(tempDir, { recursive: true, force: true });
  });

  describe('GET /api/locations', () => {
    it('returns an empty list initially', async () => {
      const response = await request(app).get('/api/locations').expect(200);
      expect(response.body).toEqual({ locations: [] });
    });

    it('lists newest locations first', async () => {
      await request(app).post('/api/locations').send({ latitude: 1.3, longitude: 103.8 });
      await request(app).post('/api/locations').send({ latitude: 1.4, longitude: 103.9 });

      const response = await request(app).get('/api/locations').expect(200);
      expect(response.body.locations.map((l: { id: number }) => l.id)).toEqual([2, 1]);
    });
  });

  describe('POST /api/locations', () => {
    it.each([
      ['missing body fields', {}],
      ['non-numeric latitude', { latitude: 'abc', longitude: 103.8 }],
      ['non-numeric longitude', { latitude: 1.3, longitude: 'abc' }],
    ])('rejects %s with 422', async (_name, body) => {
      const response = await request(app).post('/api/locations').send(body).expect(422);
      expect(response.body.detail).toBe('latitude and longitude are required');
    });

    it.each([
      ['latitude too low', { latitude: 1.0, longitude: 103.8 }],
      ['latitude too high', { latitude: 1.6, longitude: 103.8 }],
      ['longitude too low', { latitude: 1.3, longitude: 103.0 }],
      ['longitude too high', { latitude: 1.3, longitude: 105 }],
    ])('rejects out-of-bounds coordinates (%s) with 422', async (_name, body) => {
      const response = await request(app).post('/api/locations').send(body).expect(422);
      expect(response.body.detail).toMatch(/within Singapore/);
    });

    it('accepts numeric strings and boundary values', async () => {
      const response = await request(app)
        .post('/api/locations')
        .send({ latitude: '1.1', longitude: '104.1' })
        .expect(201);
      expect(response.body).toMatchObject({ latitude: 1.1, longitude: 104.1 });
    });

    it('rejects duplicate coordinates with 409', async () => {
      const body = { latitude: 1.35, longitude: 103.85 };
      await request(app).post('/api/locations').send(body).expect(201);
      const response = await request(app).post('/api/locations').send(body).expect(409);
      expect(response.body.detail).toBe('Location already exists');
    });

    it('still returns 201 with placeholder weather when the provider fails', async () => {
      behavior = async () => {
        throw new WeatherProviderError('provider down');
      };
      const response = await request(app)
        .post('/api/locations')
        .send({ latitude: 1.35, longitude: 103.85 })
        .expect(201);
      expect(response.body).toMatchObject({ id: 1, latitude: 1.35, longitude: 103.85 });
      expect(response.body.weather.condition).not.toBe('Rainy');
    });

    it('returns 500 on unexpected weather client errors', async () => {
      behavior = async () => {
        throw new Error('boom');
      };
      const response = await request(app)
        .post('/api/locations')
        .send({ latitude: 1.35, longitude: 103.85 })
        .expect(500);
      expect(response.body).toEqual({ detail: 'Internal server error' });
    });
  });

  describe('GET /api/locations/:id', () => {
    it('returns a location by id', async () => {
      const created = await request(app)
        .post('/api/locations')
        .send({ latitude: 1.35, longitude: 103.85 })
        .expect(201);
      const response = await request(app).get(`/api/locations/${created.body.id}`).expect(200);
      expect(response.body).toEqual(created.body);
    });

    it('returns 404 for unknown ids', async () => {
      const response = await request(app).get('/api/locations/999').expect(404);
      expect(response.body).toEqual({ detail: 'Location not found' });
    });
  });

  describe('POST /api/locations/:id/refresh', () => {
    it('overwrites the stored weather snapshot', async () => {
      behavior = async () => {
        throw new WeatherProviderError('down');
      };
      const created = await request(app)
        .post('/api/locations')
        .send({ latitude: 1.35, longitude: 103.85 })
        .expect(201);

      behavior = async () => weather;
      const refreshed = await request(app)
        .post(`/api/locations/${created.body.id}/refresh`)
        .expect(200);
      expect(refreshed.body.weather).toMatchObject({ condition: 'Rainy', temperature_c: 27 });

      const fetched = await request(app).get(`/api/locations/${created.body.id}`).expect(200);
      expect(fetched.body.weather.condition).toBe('Rainy');
    });

    it('returns 404 for unknown ids', async () => {
      await request(app).post('/api/locations/999/refresh').expect(404);
    });

    it('returns 502 when the provider fails', async () => {
      const created = await request(app)
        .post('/api/locations')
        .send({ latitude: 1.35, longitude: 103.85 })
        .expect(201);
      behavior = async () => {
        throw new WeatherProviderError('rate limited');
      };
      const response = await request(app)
        .post(`/api/locations/${created.body.id}/refresh`)
        .expect(502);
      expect(response.body).toEqual({ detail: 'rate limited' });
    });

    it('returns 500 on unexpected errors', async () => {
      const created = await request(app)
        .post('/api/locations')
        .send({ latitude: 1.35, longitude: 103.85 })
        .expect(201);
      behavior = async () => {
        throw new Error('boom');
      };
      await request(app).post(`/api/locations/${created.body.id}/refresh`).expect(500);
    });
  });
});


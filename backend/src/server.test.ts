import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('server endpoints', () => {
  let tempDir: string;
  let app: Awaited<ReturnType<typeof import('./server.js').createApp>>;

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'weather-starter-test-'));
    process.env.DATABASE_PATH = join(tempDir, 'weather.db');
    process.env.LOG_LEVEL = 'silent';

    const { createApp } = await import('./server.js');
    app = await createApp({
      serveFrontend: false,
      enableRequestLogging: false,
      weatherClient: {
        async getCurrentWeather() {
          throw new Error('unexpected weather call');
        },
      },
    });
  });

  afterAll(async () => {
    const { closeDatabase } = await import('./db.js');
    closeDatabase();
    await rm(tempDir, { recursive: true, force: true });
  });

  it('reports health', async () => {
    const response = await request(app).get('/health').expect(200);
    expect(response.body).toEqual({ status: 'healthy' });
  });

  describe('POST /api/logs', () => {
    it('accepts a valid frontend event', async () => {
      await request(app)
        .post('/api/logs')
        .send({ event: 'location.added', metadata: { id: 1 }, page: '/' })
        .expect(204);
    });

    it('accepts an event without metadata or page', async () => {
      await request(app).post('/api/logs').send({ event: 'app.loaded' }).expect(204);
    });

    it.each([
      ['missing event', {}],
      ['non-string event', { event: 42 }],
      ['uppercase event', { event: 'Bad Event' }],
      ['too-short event', { event: 'a' }],
      ['event starting with a digit', { event: '1abc' }],
      ['overlong event', { event: `a${'b'.repeat(64)}` }],
    ])('rejects %s with 422', async (_name, body) => {
      const response = await request(app).post('/api/logs').send(body).expect(422);
      expect(response.body).toEqual({ detail: 'event is required' });
    });
  });
});

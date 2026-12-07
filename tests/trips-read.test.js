import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/trips', () => {
  test('returns seeded trips with paging', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      page: 1,
      limit: 10,
      total: 6,
      totalPages: 1
    });
    expect(response.body.data).toHaveLength(6);
    expect(response.body.data).toContainEqual(expect.objectContaining({
      id: 'alpine-panorama',
      name: 'Alpine Panorama Express',
      region: 'central',
      startStation: 'nagoya',
      endStation: 'toyama',
      bestSeason: 'autumn'
    }));
  });
});

describe('GET /api/trips/:id', () => {
  test('returns a seeded trip by ID', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: 'alpine-panorama',
      name: 'Alpine Panorama Express',
      description: 'Journey through the Japanese Alps with stunning mountain views and traditional villages.',
      region: 'central',
      startStation: 'nagoya',
      endStation: 'toyama',
      duration: '4.5 hours',
      distance: 180,
      bestSeason: 'autumn'
    });
  });

  test('returns 404 for a trip that does not exist', async () => {
    const response = await request(app).get('/api/trips/not-a-trip');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Trip not found' });
  });
});
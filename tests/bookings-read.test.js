import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { bookingDoc, createAgent } from './helpers.js';

beforeEach(async () => {
  await getDb().collection('bookings').insertMany([
    bookingDoc('JRMAYA', 'maya@example.com'),
    bookingDoc('JRLEO', 'leo@example.com')
  ]);
});

describe('GET /api/bookings', () => {
  test('returns every booking to an admin', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.get('/api/bookings');

    expect(response.status).toBe(200);
    expect(response.body.total).toBe(2);
    expect(response.body.data.map((booking) => booking.id).sort()).toEqual(['JRLEO', 'JRMAYA']);
  });

  test('returns 403 to a standard user', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.get('/api/bookings');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ message: 'Forbidden' });
  });
});

describe('GET /api/bookings/mine', () => {
  test('returns only the signed-in user\'s bookings', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.get('/api/bookings/mine');

    expect(response.status).toBe(200);
    expect(response.body.map((booking) => booking.id)).toEqual(['JRMAYA']);
  });
});

describe('GET /api/bookings/:id', () => {
  test('returns 401 when not signed in', async () => {
    const response = await request(app).get('/api/bookings/JRMAYA');

    expect(response.status).toBe(401);
  });

  test('returns any booking to an admin', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.get('/api/bookings/JRLEO');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: 'JRLEO', tripId: 'alpine-panorama', scheduleId: 1 });
  });

  test('returns a standard user their own booking', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.get('/api/bookings/JRMAYA');

    expect(response.status).toBe(200);
    expect(response.body.passengers[0].email).toBe('maya@example.com');
  });

  test('returns 403 when a standard user asks for someone else\'s booking', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.get('/api/bookings/JRLEO');

    expect(response.status).toBe(403);
  });

  test('returns 404 for a booking that does not exist', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.get('/api/bookings/JRNOTREAL');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Booking not found' });
  });
});

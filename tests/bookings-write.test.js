import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { bookingDoc, createAgent } from './helpers.js';

const bookings = () => getDb().collection('bookings');

beforeEach(async () => {
  await bookings().insertMany([
    bookingDoc('JRMAYA', 'maya@example.com'),
    bookingDoc('JRLEO', 'leo@example.com')
  ]);
});

describe('POST /trips/book', () => {
  test('creates a booking for a seeded trip, schedule, and ticket class', async () => {
    const response = await request(app).post('/trips/book').type('form').send({
      scheduleId: '1',
      tripId: 'alpine-panorama',
      ticketClass: 'first',
      selectedDay: 'monday',
      'passengers[0][firstName]': 'Maya',
      'passengers[0][lastName]': 'Rivera',
      'passengers[0][email]': 'maya@example.com'
    });

    expect(response.status).toBe(302);
    const id = response.headers.location.split('/').pop();
    const saved = await bookings().findOne({ id });
    expect(saved).toMatchObject({ scheduleId: 1, tripId: 'alpine-panorama', ticketClass: 'first' });
  });
});

describe('PUT /api/bookings/:id', () => {
  test('returns 401 when not signed in and leaves the booking unchanged', async () => {
    const response = await request(app).put('/api/bookings/JRMAYA').send({ ticketClass: 'first' });

    expect(response.status).toBe(401);
    expect((await bookings().findOne({ id: 'JRMAYA' })).ticketClass).toBe('standard');
  });

  test('lets the owner change their booking', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.put('/api/bookings/JRMAYA').send({ ticketClass: 'first', selectedDay: 'friday' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: 'JRMAYA', ticketClass: 'first', selectedDay: 'friday' });
    expect(await bookings().findOne({ id: 'JRMAYA' })).toMatchObject({ ticketClass: 'first', selectedDay: 'friday' });
  });

  test('lets an admin change any booking', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.put('/api/bookings/JRLEO').send({ ticketClass: 'premium' });

    expect(response.status).toBe(200);
    expect(await bookings().findOne({ id: 'JRLEO' })).toMatchObject({ ticketClass: 'premium', selectedDay: 'monday' });
  });

  test('returns 403 when a user changes someone else\'s booking', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.put('/api/bookings/JRLEO').send({ ticketClass: 'first' });

    expect(response.status).toBe(403);
    expect((await bookings().findOne({ id: 'JRLEO' })).ticketClass).toBe('standard');
  });

  test('returns 400 for an unknown ticket class', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.put('/api/bookings/JRMAYA').send({ ticketClass: 'economy' });

    expect(response.status).toBe(400);
    expect((await bookings().findOne({ id: 'JRMAYA' })).ticketClass).toBe('standard');
  });

  test('returns 404 for a booking that does not exist', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.put('/api/bookings/JRNOTREAL').send({ ticketClass: 'first' });

    expect(response.status).toBe(404);
  });
});

describe('DELETE /api/bookings/:id', () => {
  test('lets the owner delete their booking', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.delete('/api/bookings/JRMAYA');

    expect(response.status).toBe(204);
    expect(await bookings().findOne({ id: 'JRMAYA' })).toBeNull();
    expect(await bookings().countDocuments()).toBe(1);
  });

  test('lets an admin delete any booking', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.delete('/api/bookings/JRLEO');

    expect(response.status).toBe(204);
    expect(await bookings().findOne({ id: 'JRLEO' })).toBeNull();
  });

  test('returns 403 when a user deletes someone else\'s booking', async () => {
    const maya = await createAgent('customer', 'maya@example.com');
    const response = await maya.delete('/api/bookings/JRLEO');

    expect(response.status).toBe(403);
    expect(await bookings().findOne({ id: 'JRLEO' })).not.toBeNull();
  });

  test('returns 401 when not signed in', async () => {
    const response = await request(app).delete('/api/bookings/JRMAYA');

    expect(response.status).toBe(401);
    expect(await bookings().countDocuments()).toBe(2);
  });
});

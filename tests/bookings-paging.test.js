import { beforeEach, describe, expect, test } from 'vitest';
import { getDb } from '../src/db/connect.js';
import { bookingDoc, createAgent } from './helpers.js';

// 12 bookings, one per day from Nov 1 to Nov 12. Every third one is first class.
beforeEach(async () => {
  await getDb().collection('bookings').insertMany(
    Array.from({ length: 12 }, (_, i) => bookingDoc(`JR${String(i + 1).padStart(2, '0')}`, 'rider@example.com', {
      ticketClass: (i + 1) % 3 === 0 ? 'first' : 'standard',
      createdAt: new Date(Date.UTC(2026, 10, i + 1, 12))
    }))
  );
});

const ids = (response) => response.body.data.map((booking) => booking.id);

describe('GET /api/bookings pagination', () => {
  test('returns a full first page and a partial last page with metadata', async () => {
    const admin = await createAgent('admin', 'admin@example.com');

    const first = await admin.get('/api/bookings?page=1&limit=5');
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ page: 1, limit: 5, total: 12, totalPages: 3 });
    expect(ids(first)).toEqual(['JR12', 'JR11', 'JR10', 'JR09', 'JR08']);

    const last = await admin.get('/api/bookings?page=3&limit=5');
    expect(last.body).toMatchObject({ page: 3, total: 12, totalPages: 3 });
    expect(ids(last)).toEqual(['JR02', 'JR01']);
  });

  test('returns an empty page past the last page', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.get('/api/bookings?page=4&limit=5');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ data: [], total: 12, totalPages: 3 });
  });
});

describe('GET /api/bookings filters', () => {
  test('filters by ticket class across multiple pages', async () => {
    const admin = await createAgent('admin', 'admin@example.com');

    const first = await admin.get('/api/bookings?ticketClass=first&limit=3');
    expect(first.body).toMatchObject({ total: 4, totalPages: 2 });
    expect(ids(first)).toEqual(['JR12', 'JR09', 'JR06']);

    const second = await admin.get('/api/bookings?ticketClass=first&limit=3&page=2');
    expect(ids(second)).toEqual(['JR03']);
  });

  test('filters by booking date range', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.get('/api/bookings?from=2026-11-04&to=2026-11-06');

    expect(response.body.total).toBe(3);
    expect(ids(response)).toEqual(['JR06', 'JR05', 'JR04']);
    expect(response.body.filters).toEqual({ ticketClass: null, from: '2026-11-04', to: '2026-11-06' });
  });

  test('returns no matches for a date range with no bookings', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.get('/api/bookings?from=2026-12-01&to=2026-12-31');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ data: [], total: 0, totalPages: 0 });
  });

  test('returns no matches when ticket class and dates do not overlap', async () => {
    const admin = await createAgent('admin', 'admin@example.com');
    const response = await admin.get('/api/bookings?ticketClass=first&from=2026-11-01&to=2026-11-02');

    expect(response.body).toMatchObject({ data: [], total: 0 });
  });
});

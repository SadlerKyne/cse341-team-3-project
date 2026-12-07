import { Router } from 'express';
import { getDb } from '../db/connect.js';
import { getSchedulesForTrip, getSchedulesForTripAndMonth } from '../controllers/schedules.js';
import { parsePaging } from '../includes/pagination.js';
import { createTripApi, deleteTripApi, updateTripApi } from '../controllers/trips.js';
import { requireApiRole } from '../middleware/auth.js';

const router = Router();

/**
 * @swagger
 * /api/trips:
 *   get:
 *     summary: Get one page of trips, optionally filtered by region, season, and keyword
 *     tags: [Trips]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 10 }
 *       - in: query
 *         name: region
 *         schema: { type: string }
 *       - in: query
 *         name: season
 *         description: Matches the trip's bestSeason field
 *         schema: { type: string }
 *       - in: query
 *         name: q
 *         description: Case-insensitive keyword search in trip names and descriptions
 *         schema: { type: string, maxLength: 100 }
 *     responses:
 *       200:
 *         description: One page of trips, along with paging metadata and filter options
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Trip'
 *                 page: { type: integer, example: 1 }
 *                 limit: { type: integer, example: 10 }
 *                 total: { type: integer, example: 12 }
 *                 totalPages: { type: integer, example: 2 }
 *                 filters:
 *                   type: object
 *                   example: { region: central, season: autumn, q: alpine }
 *                 filterOptions:
 *                   type: object
 *                   properties:
 *                     regions: { type: array, items: { type: string } }
 *                     seasons: { type: array, items: { type: string } }
 *       400:
 *         description: Invalid page, limit, region, season, or q
 *       500:
 *         description: Failed to fetch trips
 */
router.get('/trips', async (req, res, next) => {
    const paging = parsePaging(req.query);
    if (paging.error) {
        return res.status(400).json({ error: paging.error });
    }

    const { page, limit } = paging;
    const { region, season, q } = req.query;
    for (const [name, value] of [['region', region], ['season', season], ['q', q]]) {
        if (value !== undefined && (typeof value !== 'string' || !value.trim() || value.length > 100)) {
            return res.status(400).json({ error: `${name} must be a non-empty string of at most 100 characters` });
        }
    }

    const filter = {};
    if (region !== undefined) {
        filter.region = region.trim();
    }
    if (season !== undefined) {
        filter.bestSeason = season.trim();
    }
    if (q !== undefined) {
        const keyword = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
            { name: { $regex: keyword, $options: 'i' } },
            { description: { $regex: keyword, $options: 'i' } }
        ];
    }

    try {
        const tripsCollection = getDb().collection('trips');
        const [trips, total, regions, seasons] = await Promise.all([
            tripsCollection.find(filter).sort({ name: 1, id: 1 })
                .skip((page - 1) * limit).limit(limit).toArray(),
            tripsCollection.countDocuments(filter),
            tripsCollection.distinct('region'),
            tripsCollection.distinct('bestSeason')
        ]);
        return res.json({
            data: trips,
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            filters: { region: region ?? null, season: season ?? null, q: q ?? null },
            filterOptions: {
                regions: regions.filter((value) => typeof value === 'string').sort(),
                seasons: seasons.filter((value) => typeof value === 'string').sort()
            }
        });
    } catch (error) {
        return next(error);
    }
});

/**
 * @swagger
 * /api/trips:
 *   post:
 *     summary: Create a trip (administrators only)
 *     tags: [Trips]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Trip'
 *     responses:
 *       201: { description: The created trip }
 *       400: { description: Invalid trip data }
 *       401: { description: Authentication required }
 *       403: { description: Forbidden }
 *       409: { description: A trip with that ID already exists }
 */
router.post('/trips', requireApiRole('admin'), createTripApi);

/**
 * @swagger
 * /api/trips/{id}:
 *   get:
 *     summary: Get a trip by ID
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip ID
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The requested trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       404:
 *         description: Trip not found
 *       500:
 *         description: Failed to fetch trip
 */
router.get('/trips/:id', async (req, res, next) => {
    try {
        const trip = await getDb().collection('trips').findOne({ id: req.params.id });
        if (!trip) {
            return res.status(404).json({ error: 'Trip not found' });
        }

        return res.json(trip);
    } catch (error) {
        return next(error);
    }
});

/**
 * @swagger
 * /api/trips/{id}:
 *   put:
 *     summary: Update a trip (administrators only)
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: One or more mutable trip fields; the trip ID cannot be changed.
 *     responses:
 *       200: { description: The updated trip }
 *       400: { description: Invalid trip data }
 *       401: { description: Authentication required }
 *       403: { description: Forbidden }
 *       404: { description: Trip not found }
 *   delete:
 *     summary: Delete a trip (administrators only)
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       204: { description: Trip deleted }
 *       401: { description: Authentication required }
 *       403: { description: Forbidden }
 *       404: { description: Trip not found }
 */
router.put('/trips/:id', requireApiRole('admin'), updateTripApi);
router.delete('/trips/:id', requireApiRole('admin'), deleteTripApi);

/**
 * @swagger
 * components:
 *   schemas:
 *     Schedule:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           example: 1
 *         tripId:
 *           type: string
 *           example: alpine-panorama
 *         departureTime:
 *           type: string
 *           example: "08:30"
 *         arrivalTime:
 *           type: string
 *           example: "13:00"
 *         daysOfWeek:
 *           type: array
 *           items:
 *             type: string
 *           example: [monday, tuesday, wednesday]
 *         status:
 *           type: boolean
 *           example: true
 *
 * /api/trips/{id}/schedules:
 *   get:
 *     summary: Get the schedules for a trip, optionally for one month
 *     tags: [Schedules]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip ID
 *         schema:
 *           type: string
 *           example: alpine-panorama
 *       - in: query
 *         name: month
 *         required: false
 *         description: Month number (1-12). Returns an empty list if the trip does not run that month.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 12
 *     responses:
 *       200:
 *         description: The schedules for the trip (an empty array if there are none)
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Schedule'
 *       400:
 *         description: month is not a whole number from 1 to 12
 *       404:
 *         description: Trip not found
 *       500:
 *         description: Failed to fetch schedules
 */
router.get('/trips/:id/schedules', (req, res) => {
    if (req.query.month !== undefined) {
        return getSchedulesForTripAndMonth(req, res);
    }

    return getSchedulesForTrip(req, res);
});

export default router;
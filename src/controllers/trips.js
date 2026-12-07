import {
  createTrip as insertTrip,
  deleteTrip as removeTrip,
  getTripById as findTripById,
  getAllTrips as findAllTrips,
  updateTrip as saveTrip,
} from "../models/trips.js";

const TRIP_FIELDS = new Set([
  "id",
  "name",
  "description",
  "region",
  "startStation",
  "endStation",
  "duration",
  "distance",
  "highlights",
  "bestSeason",
  "operatingMonths",
  "imageUrl",
]);
const UPDATABLE_TRIP_FIELDS = new Set([...TRIP_FIELDS].filter((field) => field !== "id"));

const isRequestObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const handleTripWriteError = (error, res, operation) => {
  if (error.code === 11000) {
    return res.status(409).json({ error: "A trip with that ID already exists" });
  }
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({ error: "Invalid trip data" });
  }

  console.error(`Error ${operation} trip:`, error);
  return res.status(500).json({ error: `Failed to ${operation} trip` });
};

export function listTripsPage(req, res) {
  return res.render('trips/list', {
    title: 'Scenic Train Trips'
  });
}

export async function getTripById(req, res) {
  try {
    const { id } = req.params;

    const trip = await findTripById(id);

    if (!trip) {
      return res.status(404).json({
        error: "Trip not found",
      });
    }

    return res.status(200).json(trip);
  } catch (error) {
    console.error("Error fetching trip:", error);

    return res.status(500).json({
      error: "Failed to fetch trip",
    });
  }
}

export async function getAllTrips(req, res) {
  try {
    const trips = await findAllTrips();

    return res.status(200).json(trips);
  } catch (error) {
    console.error("Error fetching trips:", error);

    return res.status(500).json({
      error: "Failed to fetch trips",
    });
  }
}

export async function createTripApi(req, res) {
  if (!isRequestObject(req.body)) {
    return res.status(400).json({ error: "Trip data must be an object" });
  }
  if (Object.keys(req.body).some((field) => !TRIP_FIELDS.has(field))) {
    return res.status(400).json({ error: "Trip data contains unsupported fields" });
  }

  try {
    const created = await insertTrip(req.body);
    return res.status(201).json(created);
  } catch (error) {
    return handleTripWriteError(error, res, "create");
  }
}

export async function updateTripApi(req, res) {
  if (!isRequestObject(req.body)) {
    return res.status(400).json({ error: "Trip data must be an object" });
  }

  const fields = Object.keys(req.body);
  if (fields.length === 0 || fields.some((field) => !UPDATABLE_TRIP_FIELDS.has(field))) {
    return res.status(400).json({ error: "Trip data contains no updatable fields or has unsupported fields" });
  }

  try {
    const updated = await saveTrip(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ error: "Trip not found" });
    }

    return res.status(200).json(updated);
  } catch (error) {
    return handleTripWriteError(error, res, "update");
  }
}

export async function deleteTripApi(req, res) {
  try {
    const deleted = await removeTrip(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Trip not found" });
    }

    return res.status(204).end();
  } catch (error) {
    return handleTripWriteError(error, res, "delete");
  }
}

export async function tripDetailsPage(req, res) {
  const { tripId } = req.params;
  const details = await findTripById(tripId);

  if (!details) {
    return res.status(404).render('errors/404', {
      title: 'Page Not Found',
      error: 'Trip not found',
      stack: ''
    });
  }

  return res.render('trips/details', {
    title: 'Trip Details',
    details
  });
}
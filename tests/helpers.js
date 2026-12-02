import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import { Role } from '../src/models/schemas/roles.js';
import { User } from '../src/models/schemas/users.js';

// Creates a user with the given role and returns a Supertest agent signed in as them.
export const createAgent = async (roleName, email) => {
  const role = await Role.findOne({ name: roleName });
  await User.create({
    name: email,
    username: email.split('@')[0],
    email,
    passwordHash: await bcrypt.hash('test-password', 4),
    role: role._id
  });

  const agent = request.agent(app);
  await agent.post('/login').type('form').send({ email, password: 'test-password' });
  return agent;
};

// Builds a booking for the seeded alpine-panorama trip and schedule 1.
export const bookingDoc = (id, email, extra = {}) => ({
  id,
  scheduleId: 1,
  tripId: 'alpine-panorama',
  ticketClass: 'standard',
  selectedDay: 'monday',
  passengers: [{ firstName: 'Test', lastName: 'Rider', email }],
  createdAt: new Date('2026-11-01'),
  ...extra
});

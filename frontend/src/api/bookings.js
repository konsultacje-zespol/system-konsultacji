import { http } from './http.js';

// books a slot: body is { slotId, topic }; returns the new BookingDto (201)
export async function createBooking(body) {
  const response = await http.post('/bookings', body);
  return response.data;
}

// the student's own bookings: scope is 'upcoming', 'past' or 'cancelled'; returns BookingDto[]
export async function getMyBookings(scope) {
  const response = await http.get('/bookings/mine', { params: { scope } });
  return response.data;
}

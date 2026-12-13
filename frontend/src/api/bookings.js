import { http } from './http.js';

// books a slot: body is { slotId, topic }; returns the new BookingDto (201)
export async function createBooking(body) {
  const response = await http.post('/bookings', body);
  return response.data;
}

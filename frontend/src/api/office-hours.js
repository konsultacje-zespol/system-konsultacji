import { http } from './http.js';

// list of the logged-in lecturer's office hours, each with futureSlots and bookingsCount
export async function getOfficeHours() {
  const response = await http.get('/lecturer/office-hours');
  return response.data;
}

// creates an office hour and its slots; returns { officeHour, slotsCreated }
export async function createOfficeHour(body) {
  const response = await http.post('/lecturer/office-hours', body);
  return response.data;
}

// deletes an office hour without bookings (the server answers 204 with no body)
export async function deleteOfficeHour(id) {
  await http.delete(`/lecturer/office-hours/${id}`);
}

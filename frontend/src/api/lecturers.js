import { http } from './http.js';

// list of lecturers (max 50, alphabetical); an empty search returns all of them
export async function getLecturers(search) {
  const response = await http.get('/lecturers', { params: { search } });
  return response.data;
}

// one lecturer: { id, title, firstName, lastName, department }
export async function getLecturer(id) {
  const response = await http.get(`/lecturers/${id}`);
  return response.data;
}

// StudentSlot[] of one week; weekStart is the Monday in Polish time, e.g. '2026-11-23'
export async function getLecturerSlots(id, weekStart) {
  const response = await http.get(`/lecturers/${id}/slots`, { params: { weekStart } });
  return response.data;
}

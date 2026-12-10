import ical, { ICalCalendarMethod, ICalEventStatus } from 'ical-generator';

// Builds a calendar file (.ics) for one booking. data = the booking e-mail data
// (see booking-email-data.js). method:
//   'REQUEST' — invitation sent with the confirmation e-mail (Outlook adds it to the calendar)
//   'CANCEL'  — cancellation (sprint 3): Outlook removes the same event
//   'PUBLISH' — the file the student downloads
// Returns the file content as text.
export function buildInvitation(data, method) {
  const calendar = ical({
    prodId: { company: 'konsultacje', product: 'konsultacje' },
    method: ICalCalendarMethod[method],
  });

  // The UID is the same for every file of one booking, so a calendar app updates or removes
  // the same event instead of creating a second one. SEQUENCE grows with every change.
  let sequence = 0;
  let status = ICalEventStatus.CONFIRMED;
  if (method === 'CANCEL') {
    sequence = 1;
    status = ICalEventStatus.CANCELLED;
  }

  calendar.createEvent({
    id: `booking-${data.bookingId}@konsultacje.local`,
    start: data.startsAt,
    end: data.endsAt,
    summary: `Konsultacje / Consultation: ${data.lecturerName}`,
    description: buildDescription(data),
    location: buildLocation(data),
    url: data.mode === 'ONLINE' ? data.location : null,
    organizer: { name: data.lecturerName, email: data.lecturerEmail },
    attendees: [{ name: data.studentName, email: data.studentEmail, rsvp: false }],
    sequence,
    status,
  });

  return calendar.toString();
}

// The topic, and for online office hours also the Teams link
function buildDescription(data) {
  if (data.mode === 'ONLINE') {
    return `${data.topic}\n\nMicrosoft Teams: ${data.location}`;
  }
  return data.topic;
}

// The room as typed by the lecturer, or just "Microsoft Teams" (the link is in the description and URL)
function buildLocation(data) {
  if (data.mode === 'ONLINE') {
    return 'Microsoft Teams';
  }
  return data.location;
}

import { describe, expect, it } from 'vitest';
import { sampleBookingEmailData } from './booking-email-data.js';
import { buildInvitation } from './invitation.js';

// Long lines in a calendar file are split into several lines ("folded"): a line break and a space.
// We join them back, so the checks do not depend on where a line was split.
function unfold(text) {
  return text.replace(/\r?\n[ \t]/g, '');
}

describe('buildInvitation', () => {
  it('REQUEST has the method, a stable UID, SEQUENCE 0 and the student as attendee', () => {
    const text = unfold(buildInvitation(sampleBookingEmailData, 'REQUEST'));

    expect(text).toContain('METHOD:REQUEST');
    expect(text).toContain(`UID:booking-${sampleBookingEmailData.bookingId}@konsultacje.local`);
    expect(text).toContain('SEQUENCE:0');
    expect(text).toMatch(new RegExp(`ATTENDEE[^\\r\\n]*${sampleBookingEmailData.studentEmail}`));
  });

  it('CANCEL has the method, SEQUENCE 1 and STATUS:CANCELLED', () => {
    const text = unfold(buildInvitation(sampleBookingEmailData, 'CANCEL'));

    expect(text).toContain('METHOD:CANCEL');
    expect(text).toContain('SEQUENCE:1');
    expect(text).toContain('STATUS:CANCELLED');
  });

  it('ONLINE contains the Teams link', () => {
    const teamsLink = 'https://teams.microsoft.com/l/meetup-join/abc';
    const data = { ...sampleBookingEmailData, mode: 'ONLINE', location: teamsLink };

    const text = unfold(buildInvitation(data, 'REQUEST'));

    expect(text).toContain(teamsLink);
    expect(text).toContain('LOCATION:Microsoft Teams');
  });

  it('IN_PERSON has the room as the location', () => {
    // a room without commas: in calendar files a comma is written as "\,"
    const data = { ...sampleBookingEmailData, location: 'Sala 204' };

    const text = unfold(buildInvitation(data, 'PUBLISH'));

    expect(text).toContain('METHOD:PUBLISH');
    expect(text).toContain('LOCATION:Sala 204');
  });
});

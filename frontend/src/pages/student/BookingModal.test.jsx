import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBooking } from '../../api/bookings.js';
import { renderWithProviders } from '../../test/render-with-providers.jsx';
import BookingModal from './BookingModal.jsx';

// STEP 1: replace the API module and the toast library with fakes.
// Vitest moves vi.mock above the imports, so BookingModal gets these fakes — no request leaves the test.
vi.mock('../../api/bookings.js', () => ({
  createBooking: vi.fn(),
}));
vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// jsdom (the fake browser in tests) knows <dialog>, but not its showModal() and close() methods,
// so Modal would crash. These tiny versions only switch the dialog's "open" flag.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close() {
  this.open = false;
};

// a bookable slot in the shape of StudentSlot from GET /lecturers/:id/slots
const slot = {
  id: '11111111-1111-1111-1111-111111111111',
  startsAt: '2026-11-25T13:00:00.000Z',
  endsAt: '2026-11-25T13:15:00.000Z',
  capacity: 3,
  freePlaces: 1,
  mode: 'IN_PERSON',
  locationLabel: 'Sala 204',
  status: 'OPEN',
  bookable: true,
  unavailableReason: null,
  myBookingId: null,
};

describe('BookingModal', () => {
  beforeEach(() => {
    // forget the answers and calls set up by the previous test
    vi.mocked(createBooking).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  it('shows the SLOT_FULL toast and closes the modal when the slot was taken (409)', async () => {
    // STEP 2: the fake API answers like axios does when the server returns 409 SLOT_FULL
    // (isAxiosError: true is the flag axios puts on its errors; getErrorCode checks it)
    vi.mocked(createBooking).mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { code: 'SLOT_FULL' } },
    });
    const onClose = vi.fn();
    const user = userEvent.setup();

    // STEP 3: render the modal with TanStack Query and the router around it
    renderWithProviders(<BookingModal slot={slot} lecturerName="dr Jan Kowalski" onClose={onClose} />);

    // STEP 4: type a topic and click "Potwierdź", like a student does
    await user.type(screen.getByLabelText('Temat konsultacji'), 'Pytanie o projekt');
    await user.click(screen.getByRole('button', { name: 'Potwierdź' }));

    // STEP 5: the toast shows the Polish SLOT_FULL text and the modal asks the parent to close it
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Ten termin nie jest już dostępny');
    });
    expect(onClose).toHaveBeenCalled();
    // the first argument of the first call is the request body (TanStack Query adds a second, internal one)
    expect(vi.mocked(createBooking).mock.calls[0][0]).toEqual({ slotId: slot.id, topic: 'Pytanie o projekt' });
  });
});

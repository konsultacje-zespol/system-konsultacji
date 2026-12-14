import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createOfficeHour } from '../../api/office-hours.js';
import { renderWithProviders } from '../../test/render-with-providers.jsx';
import NewOfficeHourPage from './NewOfficeHourPage.jsx';

// no request leaves the test: the API module is replaced with a fake
vi.mock('../../api/office-hours.js', () => ({
  createOfficeHour: vi.fn(),
}));

const NOT_DIVISIBLE = 'Czas dyżuru musi dzielić się bez reszty na sloty o wybranej długości';

// date and time inputs are set with fireEvent, because jsdom has no date/time picker to type into
function setValue(label, value) {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

describe('NewOfficeHourPage', () => {
  beforeEach(() => {
    vi.mocked(createOfficeHour).mockReset();
  });

  it('shows "date in the past" as soon as the lecturer leaves the field, without submitting', async () => {
    renderWithProviders(<NewOfficeHourPage />);

    setValue('Data', '2020-01-01');

    expect(await screen.findByText('Data nie może być w przeszłości')).toBeInTheDocument();
    expect(createOfficeHour).not.toHaveBeenCalled();
  });

  it('removes the "not divisible" error under "Godzina do" when the slot length is fixed', async () => {
    const user = userEvent.setup();
    renderWithProviders(<NewOfficeHourPage />);

    // 07:00–12:00 is 300 min, which does not divide into 45-minute slots
    setValue('Godzina od', '07:00');
    setValue('Godzina do', '12:00');
    await user.selectOptions(screen.getByLabelText('Długość slotu'), '45');
    await user.type(screen.getByLabelText('Numer sali'), 'Sala 204');
    await user.click(screen.getByRole('button', { name: 'Utwórz dyżur' }));

    expect(await screen.findByText(NOT_DIVISIBLE)).toBeInTheDocument();
    expect(createOfficeHour).not.toHaveBeenCalled();

    // 300 min divides into 60-minute slots, so the error under the OTHER field must disappear
    await user.selectOptions(screen.getByLabelText('Długość slotu'), '60');

    await waitFor(() => {
      expect(screen.queryByText(NOT_DIVISIBLE)).not.toBeInTheDocument();
    });
  });
});

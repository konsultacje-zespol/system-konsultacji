import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../i18n/useLanguage.js';
import { formatDate, formatTime } from '../../lib/dates.js';
import styles from './SlotTile.module.scss';

// one slot as a button in one of three states:
// - the student's own booking (blue outline) → goes to "My bookings"
// - bookable (green) → opens the booking modal
// - unavailable (grey, disabled) → the reason is written on the tile
export default function SlotTile({ slot, onSelect }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const navigate = useNavigate();

  const time = `${formatTime(slot.startsAt, language)}–${formatTime(slot.endsAt, language)}`;
  const date = formatDate(slot.startsAt, language);

  // checked first: a slot the student booked can also be full, but it should still look like "mine"
  if (slot.myBookingId) {
    const status = t('student.slot.mine');
    return (
      <button
        type="button"
        className={`${styles.tile} ${styles.mine}`}
        aria-label={`${date}, ${time} · ${status} · ${slot.locationLabel}`}
        onClick={() => navigate('/student/bookings')}
      >
        <span className={styles.time}>{time}</span>
        <span>{status}</span>
        <span className={styles.location}>{slot.locationLabel}</span>
      </button>
    );
  }

  if (slot.bookable) {
    const status = t('student.slot.free', { free: slot.freePlaces, capacity: slot.capacity });
    return (
      <button
        type="button"
        className={`${styles.tile} ${styles.free}`}
        aria-label={`${date}, ${time} · ${status} · ${slot.locationLabel}`}
        onClick={() => onSelect(slot)}
      >
        <span className={styles.time}>{time}</span>
        <span>{status}</span>
        <span className={styles.location}>{slot.locationLabel}</span>
      </button>
    );
  }

  // unavailableReason is 'FULL', 'CANCELLED' or 'CLOSED' (booking closes 15 min before the start)
  const status = t(`student.slot.${slot.unavailableReason}`);
  return (
    <button
      type="button"
      className={`${styles.tile} ${styles.unavailable}`}
      aria-label={`${date}, ${time} · ${status}`}
      disabled
    >
      <span className={slot.unavailableReason === 'CANCELLED' ? styles.cancelledTime : styles.time}>{time}</span>
      <span>{status}</span>
    </button>
  );
}

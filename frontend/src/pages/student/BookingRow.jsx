import { useTranslation } from 'react-i18next';
import DateTime from '../../components/DateTime/DateTime.jsx';
import LocationLabel from '../../components/LocationLabel/LocationLabel.jsx';
import StatusBadge from '../../components/StatusBadge/StatusBadge.jsx';
import styles from './BookingRow.module.scss';

// "dr hab. Jan Kowalski" — the title is optional
function formatLecturerName(lecturer) {
  const fullName = `${lecturer.firstName} ${lecturer.lastName}`;
  if (!lecturer.title) {
    return fullName;
  }
  return `${lecturer.title} ${fullName}`;
}

// who cancelled is not a separate field in the API — we read it from the booking status
function getCancelledByKey(status) {
  if (status === 'CANCELLED_BY_LECTURER') {
    return 'student.myBookings.cancelledByLecturer';
  }
  return 'student.myBookings.cancelledByStudent';
}

// one booking in the "Moje rezerwacje" table; scope is 'upcoming', 'past' or 'cancelled'
export default function BookingRow({ booking, scope }) {
  const { t } = useTranslation();

  return (
    <tr>
      <td className={styles.noWrap}>
        <DateTime iso={booking.slot.startsAt} />
        {' – '}
        <DateTime iso={booking.slot.endsAt} format="time" showLabel />
      </td>
      <td>{formatLecturerName(booking.lecturer)}</td>
      <td className={styles.topic}>{booking.topic}</td>
      <td>
        <LocationLabel mode={booking.slot.mode} location={booking.slot.location} />
      </td>
      <td>
        <StatusBadge status={booking.status} />
      </td>

      {scope === 'upcoming' && (
        <td>
          <div className={styles.actions}>
            {/* the "Odwołaj" button is added here in task S3-FE-2 */}
            <a href={`/api/v1/bookings/${booking.id}/calendar.ics`} download>
              {t('student.myBookings.downloadIcs')}
            </a>
          </div>
        </td>
      )}

      {scope === 'cancelled' && (
        <>
          {/* the reason is typed by a person, so we never translate it */}
          <td className={styles.topic}>{booking.cancelReason || '—'}</td>
          <td>{t(getCancelledByKey(booking.status))}</td>
        </>
      )}
    </tr>
  );
}

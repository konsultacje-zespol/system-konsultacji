import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getMyBookings } from '../../api/bookings.js';
import { getErrorCode } from '../../api/errors.js';
import EmptyState from '../../components/EmptyState/EmptyState.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import BookingRow from './BookingRow.jsx';
import styles from './MyBookingsPage.module.scss';

// the three tabs, in the order they are shown; each value is also the "scope" sent to the API
const SCOPES = ['upcoming', 'past', 'cancelled'];

export default function MyBookingsPage() {
  const { t } = useTranslation();
  const [scope, setScope] = useState('upcoming');

  const bookingsQuery = useQuery({
    queryKey: ['my-bookings', scope],
    queryFn: () => getMyBookings(scope),
  });

  function renderTableHeader() {
    return (
      <thead>
        <tr>
          <th scope="col">{t('student.myBookings.columns.dateTime')}</th>
          <th scope="col">{t('student.myBookings.columns.lecturer')}</th>
          <th scope="col">{t('student.myBookings.columns.topic')}</th>
          <th scope="col">{t('student.myBookings.columns.place')}</th>
          <th scope="col">{t('student.myBookings.columns.status')}</th>
          {scope === 'upcoming' && <th scope="col">{t('student.myBookings.columns.actions')}</th>}
          {scope === 'cancelled' && <th scope="col">{t('student.myBookings.columns.cancelReason')}</th>}
          {scope === 'cancelled' && <th scope="col">{t('student.myBookings.columns.cancelledBy')}</th>}
        </tr>
      </thead>
    );
  }

  function renderBody() {
    if (bookingsQuery.isPending) {
      return <Spinner />;
    }

    if (bookingsQuery.isError) {
      return <ErrorState code={getErrorCode(bookingsQuery.error)} onRetry={() => bookingsQuery.refetch()} />;
    }

    const bookings = bookingsQuery.data;
    if (bookings.length === 0) {
      return (
        <EmptyState
          title={t(`student.myBookings.empty.${scope}`)}
          action={<Link to="/student/dashboard">{t('nav.findLecturer')}</Link>}
        />
      );
    }

    return (
      <table className={styles.table}>
        {renderTableHeader()}
        <tbody>
          {bookings.map((booking) => (
            <BookingRow key={booking.id} booking={booking} scope={scope} />
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <main className="page-container">
      <h1 className={styles.title}>{t('pages.myBookings')}</h1>

      <div className={styles.tabs} role="group" aria-label={t('student.myBookings.tabsLabel')}>
        {SCOPES.map((tabScope) => (
          <button
            key={tabScope}
            type="button"
            className={tabScope === scope ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            aria-pressed={tabScope === scope}
            onClick={() => setScope(tabScope)}
          >
            {t(`student.myBookings.tabs.${tabScope}`)}
          </button>
        ))}
      </div>

      {renderBody()}
    </main>
  );
}

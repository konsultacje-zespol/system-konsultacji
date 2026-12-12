import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { deleteOfficeHour, getOfficeHours } from '../../api/office-hours.js';
import { getErrorCode } from '../../api/errors.js';
import { describeOfficeHour } from '../../lib/describe-office-hour.js';
import Button from '../../components/Button/Button.jsx';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog.jsx';
import EmptyState from '../../components/EmptyState/EmptyState.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import LocationLabel from '../../components/LocationLabel/LocationLabel.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import styles from './OfficeHoursPage.module.scss';

// the API sends a calendar date as midnight UTC, e.g. "2026-11-23T00:00:00.000Z";
// we need only the "2026-11-23" part, shown as "23.11.2026"
function formatCalendarDate(iso) {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}.${month}.${year}`;
}

function formatPeriod(officeHour) {
  const start = formatCalendarDate(officeHour.startDate);
  if (officeHour.recurrence === 'ONCE') {
    return start;
  }
  return `${start} – ${formatCalendarDate(officeHour.endDate)}`;
}

export default function OfficeHoursPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // the office hour the lecturer wants to delete; null = the confirm dialog is closed
  const [officeHourToDelete, setOfficeHourToDelete] = useState(null);

  const officeHoursQuery = useQuery({
    queryKey: ['office-hours'],
    queryFn: getOfficeHours,
  });

  function goToNewOfficeHour() {
    navigate('/lecturer/office-hours/new');
  }

  function closeDeleteDialog() {
    setOfficeHourToDelete(null);
  }

  // ConfirmDialog waits for this function and disables its button in the meantime
  async function handleDeleteConfirm() {
    try {
      await deleteOfficeHour(officeHourToDelete.id);
      toast.success(t('lecturer.officeHours.deleted'));
    } catch (error) {
      // e.g. OFFICE_HOUR_HAS_BOOKINGS: a student booked a slot after the list was loaded
      toast.error(t(`errors.${getErrorCode(error)}`));
    }
    // in both cases the list may be out of date, so we close the dialog and reload it
    closeDeleteDialog();
    queryClient.invalidateQueries({ queryKey: ['office-hours'] });
    queryClient.invalidateQueries({ queryKey: ['schedule'] });
  }

  function renderBody() {
    if (officeHoursQuery.isPending) {
      return <Spinner />;
    }

    if (officeHoursQuery.isError) {
      return <ErrorState code={getErrorCode(officeHoursQuery.error)} onRetry={() => officeHoursQuery.refetch()} />;
    }

    const officeHours = officeHoursQuery.data;
    if (officeHours.length === 0) {
      return (
        <EmptyState
          title={t('lecturer.officeHours.emptyTitle')}
          text={t('lecturer.officeHours.emptyText')}
          action={<Button onClick={goToNewOfficeHour}>{t('lecturer.officeHours.newButton')}</Button>}
        />
      );
    }

    return (
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t('lecturer.officeHours.columns.description')}</th>
            <th scope="col">{t('lecturer.officeHours.columns.period')}</th>
            <th scope="col">{t('lecturer.officeHours.columns.location')}</th>
            <th scope="col" className={styles.number}>
              {t('lecturer.officeHours.columns.futureSlots')}
            </th>
            <th scope="col" className={styles.number}>
              {t('lecturer.officeHours.columns.bookings')}
            </th>
            <th scope="col">{t('lecturer.officeHours.columns.actions')}</th>
          </tr>
        </thead>
        <tbody>
          {officeHours.map((officeHour) => (
            <tr key={officeHour.id}>
              <td>
                {describeOfficeHour(officeHour, t)}
                {officeHour.note && <p className={styles.note}>{officeHour.note}</p>}
              </td>
              <td className={styles.noWrap}>{formatPeriod(officeHour)}</td>
              <td>
                <LocationLabel mode={officeHour.mode} location={officeHour.location} />
              </td>
              <td className={styles.number}>{officeHour.futureSlots}</td>
              <td className={styles.number}>{officeHour.bookingsCount}</td>
              <td>
                {/* an office hour with any booking (also a cancelled one) cannot be deleted */}
                {officeHour.bookingsCount === 0 && (
                  <Button variant="danger" onClick={() => setOfficeHourToDelete(officeHour)}>
                    {t('lecturer.officeHours.delete')}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <main className="page-container">
      <div className={styles.header}>
        <h1>{t('pages.officeHours')}</h1>
        <Button onClick={goToNewOfficeHour}>{t('lecturer.officeHours.newButton')}</Button>
      </div>

      {renderBody()}

      <ConfirmDialog
        open={officeHourToDelete !== null}
        onClose={closeDeleteDialog}
        title={t('lecturer.officeHours.deleteTitle')}
        description={officeHourToDelete ? describeOfficeHour(officeHourToDelete, t) : ''}
        confirmLabel={t('lecturer.officeHours.delete')}
        variant="danger"
        onConfirm={handleDeleteConfirm}
      />
    </main>
  );
}

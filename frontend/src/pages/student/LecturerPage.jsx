import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getLecturer, getLecturerSlots } from '../../api/lecturers.js';
import { getErrorCode } from '../../api/errors.js';
import { addWeeks, getCurrentWeekStart, getWeekDays } from '../../lib/week.js';
import Button from '../../components/Button/Button.jsx';
import EmptyState from '../../components/EmptyState/EmptyState.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import SlotBoard from './SlotBoard.jsx';
import BookingModal from './BookingModal.jsx';
import styles from './LecturerPage.module.scss';

const REFRESH_INTERVAL_MS = 15000;

function formatLecturerName(lecturer) {
  if (lecturer.title) {
    return `${lecturer.title} ${lecturer.firstName} ${lecturer.lastName}`;
  }
  return `${lecturer.firstName} ${lecturer.lastName}`;
}

// '2026-11-23' → '23.11.2026'
function formatDay(date) {
  const [year, month, day] = date.split('-');
  return `${day}.${month}.${year}`;
}

export default function LecturerPage() {
  const { t } = useTranslation();
  const { lecturerId } = useParams();
  const currentWeekStart = getCurrentWeekStart(new Date());
  const [weekStart, setWeekStart] = useState(currentWeekStart);
  // the slot the student clicked; null = the booking modal is closed
  const [selectedSlot, setSelectedSlot] = useState(null);

  const lecturerQuery = useQuery({
    queryKey: ['lecturer', lecturerId],
    queryFn: () => getLecturer(lecturerId),
  });

  const slotsQuery = useQuery({
    queryKey: ['lecturer-slots', lecturerId, weekStart],
    queryFn: () => getLecturerSlots(lecturerId, weekStart),
    // free places change when other students book, so we ask again every 15 s (only while the tab is visible)
    refetchInterval: REFRESH_INTERVAL_MS,
  });

  // students cannot look at weeks before the current one
  const isCurrentWeek = weekStart <= currentWeekStart;
  const weekDays = getWeekDays(weekStart);

  function closeBookingModal() {
    setSelectedSlot(null);
  }

  function renderSlots() {
    if (slotsQuery.isPending) {
      return <Spinner />;
    }

    if (slotsQuery.isError) {
      return <ErrorState code={getErrorCode(slotsQuery.error)} onRetry={() => slotsQuery.refetch()} />;
    }

    if (slotsQuery.data.length === 0) {
      return <EmptyState title={t('student.lecturer.noSlotsTitle')} text={t('student.lecturer.noSlotsText')} />;
    }

    return <SlotBoard weekStart={weekStart} slots={slotsQuery.data} onSelectSlot={setSelectedSlot} />;
  }

  if (lecturerQuery.isPending) {
    return (
      <main className="page-container">
        <Spinner />
      </main>
    );
  }

  if (lecturerQuery.isError) {
    return (
      <main className="page-container">
        <ErrorState code={getErrorCode(lecturerQuery.error)} onRetry={() => lecturerQuery.refetch()} />
      </main>
    );
  }

  const lecturer = lecturerQuery.data;
  const lecturerName = formatLecturerName(lecturer);

  return (
    <main className="page-container">
      <div className={styles.header}>
        <h1>{lecturerName}</h1>
        {lecturer.department && <p className={styles.department}>{lecturer.department}</p>}
      </div>

      <nav className={styles.weekNavigation} aria-label={t('student.lecturer.weekNavigation')}>
        <Button variant="secondary" disabled={isCurrentWeek} onClick={() => setWeekStart(addWeeks(weekStart, -1))}>
          {t('student.lecturer.previousWeek')}
        </Button>
        <Button variant="secondary" onClick={() => setWeekStart(currentWeekStart)}>
          {t('student.lecturer.today')}
        </Button>
        <Button variant="secondary" onClick={() => setWeekStart(addWeeks(weekStart, 1))}>
          {t('student.lecturer.nextWeek')}
        </Button>
        <p className={styles.weekLabel}>
          {t('student.lecturer.week', { from: formatDay(weekDays[0]), to: formatDay(weekDays[6]) })}
        </p>
      </nav>

      {renderSlots()}

      {/* rendered only for a chosen slot, so every booking starts with an empty form */}
      {selectedSlot && <BookingModal slot={selectedSlot} lecturerName={lecturerName} onClose={closeBookingModal} />}
    </main>
  );
}

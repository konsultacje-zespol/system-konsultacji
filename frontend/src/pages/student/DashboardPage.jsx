import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getLecturers } from '../../api/lecturers.js';
import { getErrorCode } from '../../api/errors.js';
import EmptyState from '../../components/EmptyState/EmptyState.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import Spinner from '../../components/Spinner/Spinner.jsx';
import TextField from '../../components/TextField/TextField.jsx';
import LecturerCard from './LecturerCard.jsx';
import styles from './DashboardPage.module.scss';

const SEARCH_DELAY_MS = 300;

export default function DashboardPage() {
  const { t } = useTranslation();
  // what the user is typing right now
  const [search, setSearch] = useState('');
  // the same text, but updated only 300 ms after the last key press — this one goes to the API
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, SEARCH_DELAY_MS);

    // cleanup: a new key press cancels the old timer, so we do not send a request for every letter
    return () => clearTimeout(timer);
  }, [search]);

  const lecturersQuery = useQuery({
    queryKey: ['lecturers', debouncedSearch],
    queryFn: () => getLecturers(debouncedSearch),
  });

  function renderResults() {
    if (lecturersQuery.isPending) {
      return <Spinner />;
    }

    if (lecturersQuery.isError) {
      return <ErrorState code={getErrorCode(lecturersQuery.error)} onRetry={() => lecturersQuery.refetch()} />;
    }

    const lecturers = lecturersQuery.data;
    if (lecturers.length === 0 && debouncedSearch !== '') {
      return <EmptyState title={t('student.dashboard.notFound', { search: debouncedSearch })} />;
    }
    if (lecturers.length === 0) {
      return <EmptyState title={t('student.dashboard.noLecturers')} />;
    }

    return (
      <ul className={styles.list}>
        {lecturers.map((lecturer) => (
          <LecturerCard key={lecturer.id} lecturer={lecturer} />
        ))}
      </ul>
    );
  }

  return (
    <main className="page-container">
      <h1 className={styles.title}>{t('pages.studentDashboard')}</h1>

      <TextField
        type="search"
        className={styles.search}
        label={t('student.dashboard.searchLabel')}
        placeholder={t('student.dashboard.searchPlaceholder')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {renderResults()}
    </main>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { addDays, addWeeks } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { createOfficeHour } from '../../api/office-hours.js';
import { getErrorCode } from '../../api/errors.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import { APP_TIMEZONE, formatDateTime, formatTime } from '../../lib/dates.js';
import Button from '../../components/Button/Button.jsx';
import TextField from '../../components/TextField/TextField.jsx';
import TextArea from '../../components/TextArea/TextArea.jsx';
import Select from '../../components/Select/Select.jsx';
import { officeHourSchema } from './office-hour-schema.js';
import styles from './NewOfficeHourPage.module.scss';

const SLOT_DURATIONS = [10, 15, 20, 30, 45, 60];
const WEEKDAYS = ['1', '2', '3', '4', '5', '6', '7'];

const RECURRENCE_DEPS = ['endDate', 'weekdays'];

// defaults from the plan: tomorrow, 14:00–16:00, 15 min, 1 person, in person
function getDefaultValues() {
  const tomorrow = addDays(new Date(), 1);

  return {
    recurrence: 'ONCE',
    startDate: formatInTimeZone(tomorrow, APP_TIMEZONE, 'yyyy-MM-dd'),
    // used only for a weekly office hour; four weeks is a sensible start the lecturer can change
    endDate: formatInTimeZone(addWeeks(tomorrow, 4), APP_TIMEZONE, 'yyyy-MM-dd'),
    // tomorrow's day of the week is ticked; 'i' gives its number: '1' = Monday … '7' = Sunday
    weekdays: [formatInTimeZone(tomorrow, APP_TIMEZONE, 'i')],
    startTime: '14:00',
    endTime: '16:00',
    slotDurationMin: 15,
    capacity: 1,
    mode: 'IN_PERSON',
    location: '',
    note: '',
  };
}

// turns the form values into the body expected by POST /lecturer/office-hours
function buildRequestBody(values) {
  const isWeekly = values.recurrence === 'WEEKLY';

  const body = {
    recurrence: values.recurrence,
    startDate: values.startDate,
    // a one-off office hour lasts one day and has no weekdays
    endDate: isWeekly ? values.endDate : values.startDate,
    weekdays: isWeekly ? values.weekdays.map(Number).sort((a, b) => a - b) : [],
    startTime: values.startTime,
    endTime: values.endTime,
    slotDurationMin: values.slotDurationMin,
    capacity: values.capacity,
    mode: values.mode,
    location: values.location,
  };

  // the note is optional, so an empty note is not sent at all
  if (values.note !== '') {
    body.note = values.note;
  }
  return body;
}

export default function NewOfficeHourPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [conflicts, setConflicts] = useState([]);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(officeHourSchema),
    defaultValues: getDefaultValues(),
    // a field is checked when the lecturer leaves it, and after that on every change
    mode: 'onTouched',
  });

  // watch() re-renders the page when these fields change, so the form can show or hide parts of itself
  const isWeekly = watch('recurrence') === 'WEEKLY';
  const isOnline = watch('mode') === 'ONLINE';
  const note = watch('note');

  // error messages in the form are translation keys (see office-hour-schema.js)
  function getFieldError(fieldName) {
    const error = errors[fieldName];
    if (!error) {
      return undefined;
    }
    return t(error.message);
  }

  // e.g. "środa, 25 listopada 2026, 14:00–14:15 (czas polski)"
  function formatConflict(conflict) {
    const start = formatDateTime(conflict.startsAt, language);
    const end = formatTime(conflict.endsAt, language);
    return `${start}–${end} (${t('common.polishTime')})`;
  }

  function showServerFieldErrors(serverErrors) {
    for (const serverError of serverErrors) {
      // "weekdays.0" → "weekdays": the message is shown under the whole field
      const fieldName = serverError.field.split('.')[0];
      setError(fieldName, { type: 'server', message: 'errors.VALIDATION_FAILED' });
    }
  }

  function handleCreateError(error) {
    const code = getErrorCode(error);

    if (code === 'OFFICE_HOUR_OVERLAP') {
      setConflicts(error.response.data.conflicts);
      return;
    }

    // the server says which fields are wrong → show a message under each of them;
    // without that list (e.g. "date in the past") the toast below is shown instead
    if (code === 'VALIDATION_FAILED' && error.response.data.errors) {
      showServerFieldErrors(error.response.data.errors);
      return;
    }

    toast.error(t(`errors.${code}`));
  }

  // react-hook-form calls this only when the Zod schema accepts the values;
  // while it runs, isSubmitting is true and the submit button is disabled
  async function onSubmit(values) {
    setConflicts([]);
    try {
      const result = await createOfficeHour(buildRequestBody(values));
      toast.success(t('lecturer.officeHours.created', { count: result.slotsCreated }));
      queryClient.invalidateQueries({ queryKey: ['office-hours'] });
      queryClient.invalidateQueries({ queryKey: ['schedule'] });
      navigate('/lecturer/schedule');
    } catch (error) {
      handleCreateError(error);
    }
  }

  return (
    <main className="page-container">
      <h1 className={styles.title}>{t('pages.newOfficeHour')}</h1>

      <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* 1. type */}
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{t('lecturer.newOfficeHour.type')}</legend>
          <div className={styles.optionRow}>
            <label className={styles.option}>
              <input type="radio" value="ONCE" {...register('recurrence', { deps: RECURRENCE_DEPS })} />
              {t('lecturer.newOfficeHour.once')}
            </label>
            <label className={styles.option}>
              <input type="radio" value="WEEKLY" {...register('recurrence', { deps: RECURRENCE_DEPS })} />
              {t('lecturer.newOfficeHour.weekly')}
            </label>
          </div>
        </fieldset>

        {/* 2. dates and hours */}
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{t('lecturer.newOfficeHour.when')}</legend>

          {/* one-off: one date ("Data"); weekly: the same field becomes "Od" and "Do" appears next to it */}
          <div className={styles.fieldRow}>
            <TextField
              type="date"
              label={isWeekly ? t('lecturer.newOfficeHour.from') : t('lecturer.newOfficeHour.date')}
              error={getFieldError('startDate')}
              {...register('startDate', { deps: ['endDate'] })}
            />
            {isWeekly && (
              <TextField
                type="date"
                label={t('lecturer.newOfficeHour.to')}
                error={getFieldError('endDate')}
                {...register('endDate')}
              />
            )}
          </div>

          {isWeekly && (
            <fieldset className={styles.innerFieldset}>
              <legend className={styles.label}>{t('lecturer.newOfficeHour.weekdays')}</legend>
              <div className={styles.optionRow}>
                {WEEKDAYS.map((day) => (
                  <label key={day} className={styles.option}>
                    <input type="checkbox" value={day} {...register('weekdays')} />
                    {t(`weekdays.long.${day}`)}
                  </label>
                ))}
              </div>
              {errors.weekdays && <p className={styles.error}>{getFieldError('weekdays')}</p>}
            </fieldset>
          )}

          <div className={styles.fieldRow}>
            <TextField
              type="time"
              step="300"
              label={t('lecturer.newOfficeHour.startTime')}
              error={getFieldError('startTime')}
              {...register('startTime', { deps: ['endTime'] })}
            />
            <TextField
              type="time"
              step="300"
              label={t('lecturer.newOfficeHour.endTime')}
              error={getFieldError('endTime')}
              {...register('endTime')}
            />
          </div>
          <p className={styles.hint}>{t('lecturer.newOfficeHour.timeHint')}</p>
        </fieldset>

        {/* 3. slots */}
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{t('lecturer.newOfficeHour.slots')}</legend>
          <div className={styles.fieldRow}>
            <Select
              label={t('lecturer.newOfficeHour.slotDuration')}
              error={getFieldError('slotDurationMin')}
              {...register('slotDurationMin', { valueAsNumber: true, deps: ['endTime'] })}
            >
              {SLOT_DURATIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {t('lecturer.newOfficeHour.minutes', { minutes })}
                </option>
              ))}
            </Select>
            <TextField
              type="number"
              min="1"
              max="20"
              label={t('lecturer.newOfficeHour.capacity')}
              error={getFieldError('capacity')}
              {...register('capacity', { valueAsNumber: true })}
            />
          </div>
        </fieldset>

        {/* 4. place */}
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>{t('lecturer.newOfficeHour.place')}</legend>
          <div className={styles.optionRow}>
            <label className={styles.option}>
              <input type="radio" value="IN_PERSON" {...register('mode', { deps: ['location'] })} />
              {t('lecturer.newOfficeHour.inPerson')}
            </label>
            <label className={styles.option}>
              <input type="radio" value="ONLINE" {...register('mode', { deps: ['location'] })} />
              {t('lecturer.newOfficeHour.online')}
            </label>
          </div>

          {/* one field for both modes: a room number or a Teams meeting link */}
          <TextField
            label={isOnline ? t('lecturer.newOfficeHour.teamsLink') : t('lecturer.newOfficeHour.room')}
            placeholder={isOnline ? 'https://teams.microsoft.com/...' : t('lecturer.newOfficeHour.roomPlaceholder')}
            error={getFieldError('location')}
            {...register('location')}
          />
          {isOnline && <p className={styles.hint}>{t('lecturer.newOfficeHour.teamsHint')}</p>}
        </fieldset>

        {/* 5. note */}
        <TextArea
          label={t('lecturer.newOfficeHour.note')}
          value={note}
          maxLength={500}
          rows={3}
          error={getFieldError('note')}
          {...register('note')}
        />

        {/* OFFICE_HOUR_OVERLAP from the server: the list of existing slots that collide */}
        {conflicts.length > 0 && (
          <div role="alert" className={styles.conflicts}>
            <p className={styles.conflictsTitle}>{t('errors.OFFICE_HOUR_OVERLAP')}</p>
            <ul>
              {conflicts.map((conflict) => (
                <li key={conflict.startsAt}>{formatConflict(conflict)}</li>
              ))}
            </ul>
          </div>
        )}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={() => navigate('/lecturer/office-hours')}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" isLoading={isSubmitting}>
            {t('lecturer.newOfficeHour.submit')}
          </Button>
        </div>
      </form>
    </main>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { createBooking } from '../../api/bookings.js';
import { getErrorCode } from '../../api/errors.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import { formatDate, formatTime } from '../../lib/dates.js';
import Button from '../../components/Button/Button.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import Modal from '../../components/Modal/Modal.jsx';
import TextArea from '../../components/TextArea/TextArea.jsx';
import styles from './BookingModal.module.scss';

const TOPIC_MIN_LENGTH = 3;
const TOPIC_MAX_LENGTH = 300;

// slot is a StudentSlot from GET /lecturers/:id/slots; the parent renders this modal only while a slot is chosen
export default function BookingModal({ slot, lecturerName, onClose }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [topic, setTopic] = useState('');
  // VALIDATION_FAILED text shown under the topic field
  const [topicError, setTopicError] = useState('');
  // code of any other error (e.g. NETWORK_ERROR), shown inside the modal
  const [otherErrorCode, setOtherErrorCode] = useState(null);

  const bookingMutation = useMutation({
    mutationFn: createBooking,
    onSuccess: handleBookingSuccess,
    onError: handleBookingError,
  });

  function handleBookingSuccess() {
    queryClient.invalidateQueries({ queryKey: ['lecturer-slots'] });
    queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
  }

  // exactly two rules, no separate branch per error code
  function handleBookingError(error) {
    const code = getErrorCode(error);
    const status = error.response ? error.response.status : null;

    // rule 1: the slot or the student's limits changed (SLOT_FULL, ALREADY_BOOKED, MAX_ACTIVE_BOOKINGS_REACHED, …),
    // so this form cannot succeed: tell the user, close the modal and reload the board
    if (status === 409 || status === 422) {
      toast.error(t(`errors.${code}`));
      queryClient.invalidateQueries({ queryKey: ['lecturer-slots'] });
      onClose();
      return;
    }

    // rule 2: the server did not accept the topic
    if (code === 'VALIDATION_FAILED') {
      setTopicError(t('errors.VALIDATION_FAILED'));
      return;
    }

    // anything else (e.g. no network): keep the modal and the typed topic, so the student can try again
    setOtherErrorCode(code);
  }

  function handleTopicChange(event) {
    setTopic(event.target.value);
    setTopicError('');
  }

  function handleSubmit(event) {
    event.preventDefault();
    setOtherErrorCode(null);
    bookingMutation.mutate({ slotId: slot.id, topic: topic.trim() });
  }

  function goToMyBookings() {
    onClose();
    navigate('/student/bookings');
  }

  const date = formatDate(slot.startsAt, language);
  const time = `${formatTime(slot.startsAt, language)}–${formatTime(slot.endsAt, language)}`;
  // students never get the Teams link before booking — it comes in the confirmation e-mail
  const place = slot.mode === 'ONLINE' ? t('student.booking.teamsPlace') : slot.locationLabel;
  const isTopicTooShort = topic.trim().length < TOPIC_MIN_LENGTH;

  if (bookingMutation.isSuccess) {
    return (
      <Modal open onClose={onClose} title={t('student.booking.successTitle')}>
        <p role="status">{t('student.booking.successText')}</p>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button onClick={goToMyBookings}>{t('student.booking.goToMyBookings')}</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title={t('student.booking.title')}>
      <dl className={styles.summary}>
        <dt>{t('student.booking.lecturer')}</dt>
        <dd>{lecturerName}</dd>
        <dt>{t('student.booking.date')}</dt>
        <dd>{date}</dd>
        <dt>{t('student.booking.time')}</dt>
        <dd>
          {time} ({t('common.polishTime')})
        </dd>
        <dt>{t('student.booking.place')}</dt>
        <dd>{place}</dd>
      </dl>

      <form className={styles.form} onSubmit={handleSubmit}>
        <TextArea
          label={t('student.booking.topic')}
          placeholder={t('student.booking.topicPlaceholder')}
          value={topic}
          onChange={handleTopicChange}
          maxLength={TOPIC_MAX_LENGTH}
          error={topicError}
          required
        />

        {otherErrorCode && <ErrorState code={otherErrorCode} />}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {/* disabled while sending, so a double click cannot send two bookings */}
          <Button type="submit" isLoading={bookingMutation.isPending} disabled={isTopicTooShort}>
            {t('common.confirm')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

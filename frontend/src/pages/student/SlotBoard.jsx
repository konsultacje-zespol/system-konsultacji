import { useTranslation } from 'react-i18next';
import { formatInTimeZone } from 'date-fns-tz';
import { APP_TIMEZONE } from '../../lib/dates.js';
import { getWeekDays } from '../../lib/week.js';
import SlotTile from './SlotTile.jsx';
import styles from './SlotBoard.module.scss';

// '2026-11-23' → '23.11'
function formatShortDay(date) {
  const [, month, day] = date.split('-');
  return `${day}.${month}`;
}

// the slots that start on this day in POLISH time (startsAt from the API is UTC)
function getSlotsOfDay(slots, day) {
  return slots.filter((slot) => formatInTimeZone(slot.startsAt, APP_TIMEZONE, 'yyyy-MM-dd') === day);
}

// 7 columns, Monday to Sunday; the grid wraps to more rows by itself in a narrower window
export default function SlotBoard({ weekStart, slots, onSelectSlot }) {
  const { t } = useTranslation();
  const days = getWeekDays(weekStart);

  return (
    <div className={styles.board}>
      {days.map((day, index) => {
        const daySlots = getSlotsOfDay(slots, day);
        // weekdays.long uses numbers 1 (Monday) … 7 (Sunday)
        const dayName = t(`weekdays.long.${index + 1}`);

        return (
          <section key={day} className={styles.day} aria-label={`${dayName} ${formatShortDay(day)}`}>
            <h2 className={styles.dayTitle}>
              {dayName} <span className={styles.dayDate}>{formatShortDay(day)}</span>
            </h2>

            {daySlots.length === 0 && <p className={styles.noSlots}>{t('student.slotBoard.noSlots')}</p>}

            {daySlots.map((slot) => (
              <SlotTile key={slot.id} slot={slot} onSelect={onSelectSlot} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

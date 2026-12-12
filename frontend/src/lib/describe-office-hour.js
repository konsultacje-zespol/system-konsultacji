// One line describing an office hour, e.g.
// PL: "Co tydzień: pon, śr · 14:00–16:00 · sloty 15 min · 2 os."
// EN: "Weekly: Mon, Wed · 14:00–16:00 · 15-min slots · 2 people"
// `t` is the translation function from useTranslation(), so the text follows the chosen language.
export function describeOfficeHour(officeHour, t) {
  const hours = `${officeHour.startTime}–${officeHour.endTime}`;
  const slots = t('officeHourDescription.slots', { minutes: officeHour.slotDurationMin });
  const people = t('officeHourDescription.people', { count: officeHour.capacity });

  if (officeHour.recurrence === 'ONCE') {
    return `${t('officeHourDescription.once')} · ${hours} · ${slots} · ${people}`;
  }

  // weekdays are numbers 1 (Monday) … 7 (Sunday)
  const dayNames = officeHour.weekdays.map((day) => t(`weekdays.short.${day}`)).join(', ');
  const weekly = t('officeHourDescription.weekly', { days: dayNames });
  return `${weekly} · ${hours} · ${slots} · ${people}`;
}

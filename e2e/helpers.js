import { expect } from '@playwright/test';

const MAILPIT_SEARCH_URL = 'http://localhost:8025/api/v1/search';

export async function loginAsDemoStudent(page) {
  await page.goto('/login');
  await page.getByRole('button', { name: /Zaloguj jako testowy Student/ }).click();
  await expect(page).toHaveURL(/\/student\/dashboard$/);
}

// fullName exactly as in the "Zaloguj jako inny użytkownik" list, e.g. 'Szymon Mazur'
export async function loginAsUser(page, fullName) {
  await page.goto('/login');
  await page.getByLabel('Zaloguj jako inny użytkownik').selectOption({ label: fullName });
  await page.getByRole('button', { name: 'Zaloguj', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login$/);
}

// Asks Mailpit every second for an e-mail to `to` whose subject contains `subjectPart`.
// The outbox worker sends e-mails in the background, so they arrive a few seconds after the booking.
export async function waitForEmail(to, subjectPart, timeoutMs = 20000) {
  const url = `${MAILPIT_SEARCH_URL}?query=${encodeURIComponent(`to:${to}`)}`;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const response = await fetch(url);
    const body = await response.json();
    const message = body.messages.find((item) => item.Subject.includes(subjectPart));
    if (message) {
      return message;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(`Brak e-maila do ${to} z tematem zawierającym „${subjectPart}” po ${timeoutMs} ms`);
}

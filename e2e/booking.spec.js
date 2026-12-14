import { expect, test } from '@playwright/test';
import { loginAsDemoStudent, loginAsUser, waitForEmail } from './helpers.js';

// Main booking flow in a real browser. The data comes from the demo seed (global-setup.js):
// dr Jan Kowalski has weekly slots with capacity 1 this week and next week.

const DEMO_STUDENT_EMAIL = 'student@demo.konsultacje.local';
const SUCCESS_TEXT = 'Zarezerwowano. Potwierdzenie z zaproszeniem';
const SLOT_FULL_TOAST = 'Ten termin nie jest już dostępny';

// from the student dashboard to dr Kowalski's page, already switched to next week
async function openKowalskiNextWeek(page) {
  await page.getByRole('link', { name: /Jan Kowalski/ }).click();
  await expect(page.getByRole('heading', { name: 'dr Jan Kowalski' })).toBeVisible();

  const weekLabel = page.getByText(/^Tydzień /);
  const thisWeek = await weekLabel.textContent();
  await page.getByRole('button', { name: 'Następny tydzień' }).click();
  // wait until the board shows the new week, so we never click a tile of the old one
  await expect(weekLabel).not.toHaveText(thisWeek);
}

// a free tile is a button whose name contains e.g. "1/1 wolne"
function firstFreeTile(page) {
  return page.getByRole('button', { name: /wolne/ }).first();
}

async function typeTopic(page) {
  await page.getByLabel('Temat konsultacji').fill('Pytanie o projekt zaliczeniowy');
}

test('student books a slot in 3 steps', async ({ page }) => {
  await loginAsDemoStudent(page);

  const startedAt = Date.now();
  await openKowalskiNextWeek(page);
  await firstFreeTile(page).click();
  await typeTopic(page);
  await page.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(page.getByText(SUCCESS_TEXT)).toBeVisible();
  const bookingTimeMs = Date.now() - startedAt;

  // product goal: a booking takes less than 30 seconds
  expect(bookingTimeMs).toBeLessThan(30000);

  await waitForEmail(DEMO_STUDENT_EMAIL, 'Potwierdzenie');
});

test('two students race for the last place', async ({ browser }) => {
  // two separate contexts = two separate browsers, each with its own login cookie
  const firstContext = await browser.newContext();
  const secondContext = await browser.newContext();
  const firstPage = await firstContext.newPage();
  const secondPage = await secondContext.newPage();

  await loginAsUser(firstPage, 'Szymon Mazur');
  await loginAsUser(secondPage, 'Natalia Krawczyk');
  await openKowalskiNextWeek(firstPage);
  await openKowalskiNextWeek(secondPage);

  // both students open the SAME tile (capacity 1); its name holds the date and time, e.g. "…, 14:15–14:30 · 1/1 wolne · …"
  const tileName = await firstFreeTile(firstPage).getAttribute('aria-label');
  await firstFreeTile(firstPage).click();
  await secondPage.getByRole('button', { name: tileName, exact: true }).click();
  await typeTopic(firstPage);
  await typeTopic(secondPage);

  await firstPage.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(firstPage.getByText(SUCCESS_TEXT)).toBeVisible();

  await secondPage.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(secondPage.getByText(SLOT_FULL_TOAST)).toBeVisible();

  await firstContext.close();
  await secondContext.close();
});

test('student cannot open lecturer pages', async ({ page }) => {
  await loginAsDemoStudent(page);

  await page.goto('/lecturer/schedule');

  await expect(page).toHaveURL(/\/403$/);
});

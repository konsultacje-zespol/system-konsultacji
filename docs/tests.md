# Testy

Backend ma dwa rodzaje testów. Oba uruchamia [Vitest](https://vitest.dev/), a zapytania do API wysyła
[supertest](https://github.com/ladjs/supertest).

| Rodzaj | Pliki | Baza danych | Polecenie (w `backend/`) |
|---|---|---|---|
| Jednostkowe | `src/**/*.test.js` (obok testowanego kodu) | niepotrzebna | `npm run test` |
| Integracyjne | `test/**/*.int.test.js` | `konsultacje_test` w Dockerze | `npm run test:int` |

Frontend ma osobne testy komponentów — opis w sekcji [Testy frontendu](#testy-frontendu). Całą aplikację w prawdziwej
przeglądarce sprawdzają testy E2E w folderze `e2e/` — opis w sekcji [Testy E2E](#testy-e2e) na końcu pliku.
Testy backendu i frontendu uruchamia też CI przy każdym PR (opis w README, sekcja „CI”). Testów E2E CI nie uruchamia.

## Przed pierwszym uruchomieniem

1. Uruchom Dockera: `docker compose up -d` (w głównym folderze repozytorium).
2. Skopiuj plik ze zmiennymi do testów (tylko raz):

   ```powershell
   Copy-Item backend\.env.test.example backend\.env.test
   ```

3. `npm install` w `backend/`.

Vitest zawsze ustawia zmienną `VITEST`, dlatego w każdym teście `src/config.js` czyta `.env.test` zamiast `.env`.

## Uruchamianie

```powershell
cd backend
npm run test       # testy jednostkowe
npm run test:int   # testy integracyjne
npx vitest run --config vitest.int.config.js test/auth.int.test.js   # jeden plik integracyjny
```

Co robi `npm run test:int`:

1. Raz na początku uruchamia się `test/global-setup.js`. Najpierw sprawdza, czy nazwa bazy w `DATABASE_URL` kończy
   się na `_test` — jeśli nie, przerywa testy, więc nigdy nie wyczyści bazy deweloperskiej. Potem wykonuje
   `prisma migrate reset`, który buduje `konsultacje_test` od zera z migracji.
2. Pliki testów uruchamiają się **jeden po drugim** (`fileParallelism: false` w `vitest.int.config.js`), bo wszystkie
   korzystają z jednej bazy.

Błąd `database "konsultacje_test" does not exist` oznacza, że wolumen Dockera powstał, zanim dodano skrypt tworzący
bazę testową. Wykonaj `docker compose down -v` i `docker compose up -d` (to usuwa lokalne dane).

## Czym jest „agent” z supertesta

Zwykłe `request(app)` z supertesta wysyła **pojedyncze** zapytanie i od razu o nim zapomina — tak jakby za każdym
razem otwierać nowe okno przeglądarki w trybie incognito. Ciasteczko z sesją, które ustawi serwer, przepada.

`request.agent(app)` tworzy **agenta**, czyli obiekt, który zachowuje się jak jedna karta przeglądarki: zapamiętuje
ciasteczka z odpowiedzi serwera i sam dołącza je do kolejnych zapytań. Nasze logowanie demo ustawia ciasteczko
`access_token` (httpOnly), więc:

```js
const agent = createTestAgent();               // nowa „przeglądarka”, jeszcze niezalogowana
await loginAs(agent, student.id);              // serwer ustawia ciasteczko access_token, agent je zapamiętuje
const response = await agent.get('/api/v1/auth/me'); // agent sam wysyła ciasteczko → 200, zalogowany student
```

Bez agenta trzeba by po logowaniu ręcznie wyciągać nagłówek `Set-Cookie` i dopisywać go do każdego zapytania.

Zasady:

- jeden agent = jeden zalogowany użytkownik; do sprawdzenia dwóch osób (np. student i prowadzący) utwórz dwa agenty;
- do zapytań **bez logowania** (np. test, że trasa zwraca 401) użyj nowego agenta: `createTestAgent().get(...)`;
- `createTestAgent()` za każdym razem buduje świeżą aplikację przez `createApp()` — nie trzeba niczego uruchamiać
  ani zamykać (supertest sam startuje serwer na wolnym porcie na czas zapytania).

## Pomocniki (`backend/test/helpers/`)

| Pomocnik | Co robi |
|---|---|
| `createTestAgent()` | Agent supertesta (opis wyżej) na świeżej aplikacji z `createApp()` |
| `cleanDatabase()` | Czyści wszystkie tabele. Wywołuj w `beforeEach` |
| `loginAs(agent, userId)` | Loguje agenta przez `POST /api/v1/auth/mock-login`; gdy status nie jest 200, rzuca błąd. Zwraca użytkownika |
| `createUser({ role, firstName?, lastName? })` | Dodaje użytkownika z unikalnym e-mailem |
| `createOfficeHourWithSlot({ lecturerId, startsAt?, capacity? })` | Dodaje jeden dyżur `ONCE` z dokładnie jednym slotem `OPEN` (15 min, domyślnie jutro o 12:00 UTC, pojemność 1). Zwraca `{ officeHour, slot }` |
| `createBooking({ slotId, studentId, status? })` | Dodaje rezerwację (domyślnie `CONFIRMED`). Rezerwacja `CONFIRMED` zwiększa też `slots.booked_count` |

Fabryki zapisują dane prosto do bazy przez wspólnego klienta `prisma`. Używaj ich do przygotowania danych, a przez
API wywołuj tylko to, co test faktycznie sprawdza.

## Szablon pliku testu integracyjnego

Skopiuj do `backend/test/<funkcja>.int.test.js`:

```js
import { Role } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/db.js';
import { cleanDatabase } from './helpers/clean-database.js';
import { createOfficeHourWithSlot, createUser } from './helpers/factories.js';
import { loginAs } from './helpers/login-as.js';
import { createTestAgent } from './helpers/test-agent.js';

describe('POST /api/v1/bookings', () => {
  beforeEach(async () => {
    await cleanDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('books a free slot', async () => {
    // 1. Arrange: prepare the data with factories
    const lecturer = await createUser({ role: Role.LECTURER });
    const student = await createUser({ role: Role.STUDENT });
    const { slot } = await createOfficeHourWithSlot({ lecturerId: lecturer.id });
    const agent = createTestAgent();
    await loginAs(agent, student.id);

    // 2. Act: call the API
    const response = await agent.post('/api/v1/bookings').send({ slotId: slot.id, topic: 'Projekt' });

    // 3. Assert: check the response and, when it matters, the database
    expect(response.status).toBe(201);
    const savedSlot = await prisma.slot.findUnique({ where: { id: slot.id } });
    expect(savedSlot.bookedCount).toBe(1);
  });

  it('returns 401 without login', async () => {
    const response = await createTestAgent().post('/api/v1/bookings').send({});

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});
```

Nazwy testów i komentarze w kodzie piszemy po angielsku, tak jak resztę kodu.

Każdy nowy endpoint ma mieć co najmniej jeden test ścieżki sukcesu i jeden ścieżki błędu (Definition of Done).
Każdą nową trasę **niepubliczną** dopisz też do listy w `test/route-protection.int.test.js`.

## Podmiana modułu: udawana wysyłka e-maili

Testy nigdy nie wysyłają prawdziwych e-maili. Moduł podmieniamy przez `vi.mock` na górze pliku — Vitest przenosi to
wywołanie nad importy, więc każdy plik, który importuje `mail.js`, dostaje udawaną funkcję:

```js
import { beforeEach, expect, it, vi } from 'vitest';
import { sendMail } from '../src/notifications/mail.js';

vi.mock('../src/notifications/mail.js', () => ({ sendMail: vi.fn() }));

beforeEach(() => {
  vi.mocked(sendMail).mockReset();
  vi.mocked(sendMail).mockResolvedValue(undefined); // or .mockRejectedValue(new Error('SMTP is down'))
});

it('sends one e-mail', async () => {
  // ... call the code that sends the e-mail ...
  expect(sendMail).toHaveBeenCalledTimes(1);
});
```

Pełny przykład: `test/outbox-worker.int.test.js`.

## Zmiana wartości z konfiguracji na czas jednego testu

`config` z `src/config.js` to zwykły obiekt, więc test może zmienić wartość bezpośrednio. **Zawsze** przywróć ją
w `afterEach` — inaczej kolejne testy zobaczą zmienioną wartość:

```js
import { afterEach, expect, it } from 'vitest';
import { config } from '../src/config.js';

afterEach(() => {
  config.AUTH_MOCK_ENABLED = true; // the value from .env.test
});

it('demo login is off when the flag is false', async () => {
  config.AUTH_MOCK_ENABLED = false;
  // ... call the API and check the error ...
});
```

Pełny przykład: `test/auth.int.test.js`.

## Test wyścigu

`test/booking-race.int.test.js` sprawdza, że slotu nie da się przepełnić, nawet gdy wielu studentów zapisuje się
**w tej samej chwili**. Test wysyła prawdziwe zapytania HTTP równolegle (`Promise.all`), a każdy student ma własnego
agenta, czyli własne ciasteczko logowania. Scenariusze:

| Slot | Kto rezerwuje | Oczekiwany wynik |
|---|---|---|
| pojemność 1 | 20 różnych studentów | 1 × 201, 19 × 409 `SLOT_FULL` |
| pojemność 5 | 20 różnych studentów | 5 × 201, 15 × 409 `SLOT_FULL` |
| pojemność 5 | 1 student, 5 zapytań naraz | 1 × 201, 4 × 409 `ALREADY_BOOKED` |

Po każdym scenariuszu test sprawdza w bazie, że `bookedCount` równa się liczbie rezerwacji `CONFIRMED` i nie przekracza
pojemności, a każda udana rezerwacja ma dokładnie jeden wiersz `PENDING` w `outbox_events`.

Ostatni scenariusz używa pojemności 5 celowo: przy pojemności 1 pozostałe zapytania tego studenta dostałyby
`SLOT_FULL`, bo slot byłby już pełny, zanim przyszłaby ich kolej.

Wynik wyścigu może zależeć od przypadku, dlatego przed oddaniem zmian w rezerwacjach uruchom test 5 razy z rzędu
(w folderze `backend/`, PowerShell):

```powershell
1..5 | ForEach-Object { npm run test:int -- booking-race }
```

Każde z 5 uruchomień musi zakończyć się `3 passed`.

## Testy jednostkowe

Test jednostkowy sprawdza jedną funkcję bez bazy i bez Expressa (np. `src/office-hours/slot-generator.test.js`).
Plik umieść obok testowanego pliku i nazwij `<plik>.test.js`. Jeśli kod potrzebuje bazy — napisz test integracyjny.

## Testy frontendu

Testy komponentów leżą w `frontend/src/**/*.test.jsx` i uruchamia je `npm test` w folderze `frontend/`. Działają
w Vitest z „udawaną przeglądarką” jsdom, więc nie trzeba niczego uruchamiać — ani backendu, ani Dockera.
Przed każdym plikiem uruchamia się `src/test/setup.js`: włącza i18n (teksty są po polsku, jak w aplikacji) i dodaje
sprawdzenia typu `toBeInTheDocument()`.

Nowy test piszesz, kopiując `frontend/src/test/example.test.jsx`. Każdy krok jest tam opisany komentarzem:

1. `vi.mock` podmienia moduł z `src/api` na udawany, więc żadne zapytanie nie wychodzi do backendu;
   `mockResolvedValue` / `mockRejectedValue` ustala, co „odpowie” API.
2. `renderWithProviders(<Komponent />, { route: '/student/bookings' })` wyświetla komponent z TanStack Query
   i routerem — tak jak w `main.jsx`. Każdy test dostaje nowy, pusty cache.
3. `userEvent` klika i wpisuje tekst jak użytkownik, a `screen` szuka elementów po tym, co widać na ekranie
   (tekst, rola, etykieta). Gdy dane przychodzą z API, użyj `await screen.findBy…` — czeka, aż element się pojawi;
   `getBy…` sprawdza tylko raz.

Plik testu umieść obok testowanego komponentu, np. `src/pages/MyBookingsPage.test.jsx`. Ostrzeżenia
„React Router Future Flag Warning” w wyniku testów są niegroźne.

## Testy E2E

Testy E2E (end-to-end) klikają aplikację w prawdziwej przeglądarce, tak jak student. Używają
[Playwrighta](https://playwright.dev/) (tylko Chromium) i leżą w osobnym projekcie `e2e/` z własnym `package.json`.
Uruchamiamy je **tylko lokalnie** — przed końcem sprintu i przed demo. CI ich nie uruchamia.

| Plik | Co robi |
|---|---|
| `e2e/playwright.config.js` | Adres frontendu `http://localhost:5173`, jeden test naraz, `trace` przy błędzie |
| `e2e/global-setup.js` | Raz przed testami: sprawdza, czy działa Mailpit, backend i frontend, potem `prisma migrate deploy`, `prisma db seed` i czyści skrzynkę Mailpit |
| `e2e/helpers.js` | `loginAsDemoStudent(page)`, `loginAsUser(page, 'Imię Nazwisko')`, `waitForEmail(do, fragmentTematu)` |
| `e2e/booking.spec.js` | Scenariusze rezerwacji (tabela niżej) |

| Scenariusz | Co sprawdza |
|---|---|
| Rezerwacja w 3 krokach | Anna Nowak otwiera dr. Kowalskiego, przechodzi na następny tydzień, klika pierwszy wolny kafelek, wpisuje temat i „Potwierdź” → widzi „Zarezerwowano…” w mniej niż 30 s; potem e-mail „Potwierdzenie…” w Mailpicie |
| Wyścig o ostatnie miejsce | Dwóch studentów (Szymon Mazur, Natalia Krawczyk) w dwóch osobnych przeglądarkach otwiera ten sam slot (pojemność 1). Pierwszy potwierdza → sukces, drugi → toast „Ten termin nie jest już dostępny” |
| Brak dostępu | Student wchodzi na `/lecturer/schedule` → trafia na `/403` |

**Uwaga:** `global-setup.js` uruchamia seed, czyli **kasuje wszystkie dane w bazie `konsultacje`** i wczytuje dane demo.

### Pierwsze uruchomienie (tylko raz)

W folderze `e2e/`:

```powershell
npm install
npx playwright install chromium
```

Drugie polecenie pobiera przeglądarkę Chromium dla Playwrighta (ok. 150 MB).

### Uruchamianie

Muszą działać trzy rzeczy, każda w osobnym oknie PowerShell:

1. Baza i Mailpit — w głównym folderze `docker compose up -d`.
2. Backend — w `backend/` polecenie `npm run dev` (w `.env` musi być `OUTBOX_ENABLED=true`, inaczej e-maile nie wyjdą).
3. Frontend — w `frontend/` polecenie `npm run dev`.

Potem w `e2e/`:

```powershell
npm test
```

Wynik `3 passed` oznacza sukces. Jeśli coś nie działa, test kończy się komunikatem, co trzeba uruchomić.
Po nieudanym teście raport z nagraniem kroków (trace) otworzysz poleceniem:

```powershell
npm run report
```

Raport i zapisy błędów (`playwright-report/`, `test-results/`) są w `.gitignore`.

### Pisanie nowego testu E2E

- Elementy szukamy tak, jak widzi je użytkownik: `page.getByRole('button', { name: 'Potwierdź' })`,
  `page.getByLabel('Temat konsultacji')`, `page.getByText('…')`. Teksty są po polsku (domyślny język aplikacji).
  Selektorów CSS używamy tylko wtedy, gdy nie ma innej drogi.
- Nie dodajemy `waitForTimeout` — `expect(...).toBeVisible()` sam czeka, aż element się pojawi.
- Dane bierzemy z seeda (sekcja „Dane demo” w README). Zmiana seeda może popsuć E2E, więc po każdej zmianie
  w `backend/src/seed/seed-demo.js` uruchom też `npm test` w `e2e/`.

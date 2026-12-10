# Zaproszenia do kalendarza (.ics) — ręczne sprawdzenie

Po zapisie na konsultacje student dostaje e-mail z zaproszeniem w formacie iCalendar (`METHOD:REQUEST`).
Outlook pokazuje je jako zaproszenie na spotkanie i dodaje do kalendarza. Student może też pobrać termin
jako plik `konsultacje.ics` (`GET /api/v1/bookings/{id}/calendar.ics`).

## Zaproszenie w e-mailu

1. Uruchom Docker (`docker compose up -d`), a w `backend/` kolejno `npx prisma db seed` i `npm run dev`
   (`OUTBOX_ENABLED=true` w `.env`).
2. W aplikacji (http://localhost:5173) albo w Swaggerze (http://localhost:3000/api/docs) zaloguj się jako
   student i zarezerwuj wolny termin (`POST /bookings`).
3. Po ok. 10 sekundach otwórz Mailpit (http://localhost:8025) i wybierz mail „Potwierdzenie konsultacji”.
4. W zakładce z częściami wiadomości powinna być część `text/calendar; method=REQUEST` — pobierz ją
   (plik `invite.ics`).
5. Otwórz pobrany plik w Outlooku (dwuklik albo „Plik → Otwórz i eksportuj → Importuj/eksportuj”).
   Outlook pokazuje spotkanie z tytułem „Konsultacje / Consultation: …”, właściwą godziną, salą
   albo linkiem Teams i tematem w opisie.

## Plik do pobrania

6. W Swaggerze, nadal jako student, wywołaj `GET /bookings/{id}/calendar.ics` z id swojej rezerwacji
   (id jest w odpowiedzi `POST /bookings` albo `GET /bookings/mine`).
7. Pobierz plik z odpowiedzi i otwórz go w Outlooku, Google Calendar albo kalendarzu Apple —
   termin dodaje się do kalendarza.
8. Sprawdź, że id rezerwacji innego studenta albo odwołanej rezerwacji daje `404`.

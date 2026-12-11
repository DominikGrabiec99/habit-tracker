# Habit Tracker — plan projektu

Status: zakres i stack zatwierdzone, makiety gotowe (8 ekranów). Jedna osoba, darmowy plan Cloudflare, bez AI i bez automatycznych backupów.

- Plan (dokument): https://claude.ai/artifact/5EhQBm97ybzw52sE9LFLqd
- Makiety (canvas): https://claude.ai/artifact/GpgT549g18GBGdMjUpmHBG

---

## 1. Zakres

| Moduł | Co robi |
| --- | --- |
| Nawyki | Typ tak/nie lub ilościowy (cel + jednostka), harmonogram (codziennie / wybrane dni / X razy w tygodniu), seria, „dzień wolny” nieprzerywający serii, heatmapa |
| Zadania | Data, opcjonalnie godzina i czas trwania, priorytet, tagi, podzadania, powtarzanie, przenoszenie niezrobionych na jutro |
| Cele | Hierarchia miesiąc → tydzień → dzień, postęp % liczony automatycznie, cele liczbowe |
| Plan dnia | Rano „Top 3”, wieczorem podsumowanie, „przenieś resztę na jutro” |
| Przegląd tygodnia | Niedziela: liczby tygodnia, „co poszło / co poprawić”, cele na kolejny tydzień |
| Kalendarz | Dzień / tydzień / miesiąc, bloki czasu, przeciąganie, link .ics do subskrypcji |
| Powiadomienia | Web Push: przypomnienia nawyków, poranny plan, wieczorne podsumowanie, przegląd tygodnia |
| Statystyki | % realizacji, dni tygodnia, porównanie miesięcy, najdłuższe serie, nastrój na tle realizacji |
| Dziennik | Notatka dnia + nastrój i energia 1–5 |
| Projekty | Kamienie milowe z datami, przypięte zadania, pasek postępu |

Poza zakresem: AI, automatyczne backupy (jest ręczny eksport JSON), wielu użytkowników.

---

## 2. Architektura

```
Telefon (PWA, React SPA) ──► Worker (jeden)
                              ├─ statyczne pliki SPA (nie liczą się do limitów)
                              ├─ Hono /api/*  ──► D1 (Drizzle)
                              └─ scheduled (cron) ──► Web Push ──► Telefon
Kalendarz telefonu ──► GET /api/calendar.ics?token=… (bez sesji)
```

Logowanie: konfiguracja raz (SETUP_CODE → hasło → passkey), potem ciasteczko sesji na 1 rok z przedłużaniem.

---

## 3. Model danych (D1 / Drizzle)

Daty jako `YYYY-MM-DD` w Europe/Warsaw, znaczniki czasu ISO w UTC.

| Tabela | Najważniejsze kolumny | Uwagi |
| --- | --- | --- |
| habits | id, name, icon, color, category?, type (bool / quantity), target, unit, step, schedule_type (daily / weekdays / per_week), schedule_days (maska bitowa: bit0 = pn ... bit6 = nd, daily = 127, per_week = NULL), per_week (1–6), reminder_time ('HH:MM', Warszawa), sort, start_date, created_at, updated_at, archived_at | Archiwizacja zamiast usuwania. `start_date` = dzień utworzenia (obniżany przez wpis z przeszłości); nie wlicza się do % dni sprzed niego |
| habit_logs | habit_id, date, value, status (done / partial / skipped / freeze), updated_at | PK (habit_id, date). `partial` = nawyk ilościowy z 0 < value < target; status liczony przy zapisie (bez przeliczania wstecz po zmianie celu); wartość 0 bez statusu skipped/freeze usuwa wiersz |
| tasks | id, title, notes, date, start_time, duration_min, priority, status, parent_id, goal_id, project_id, recurrence, completed_at, sort | parent_id = podzadania |
| tags, task_tags | id, name, color; task_id, tag_id | |
| goals | id, title, period (month / week / day), period_start, parent_id, target_value, current_source, unit, status | Hierarchia przez parent_id |
| daily_plan_items | date, position (1–3), task_id lub goal_id | Top 3 |
| journal | date, note, mood, energy, evening_summary | Jeden wiersz na dzień |
| weekly_reviews | week_start, went_well, to_improve, created_at | |
| projects, milestones | id, name, description, due_date, status; id, project_id, title, due_date, done_at | |
| sessions | id (hash tokenu), device_name, created_at, last_seen_at, expires_at | |
| passkeys | credential_id, public_key, counter, transports, device_name, created_at, last_used_at | |
| auth_challenges | id, challenge, purpose (register / login), expires_at | Jednorazowe wyzwania WebAuthn, 5 min |
| push_subscriptions | endpoint, p256dh, auth, created_at | |
| settings | key, value, updated_at | hash hasła, webauthn_user_id, token .ics, godziny powiadomień |
| throttle | key (login/setup), failures, window_start, locked_until (ms) | atomowy licznik nieudanych prób logowania hasłem i kodu konfiguracji (5 błędów w 15 min → blokada 15 min) |

Indeksy: `habits(archived_at, sort)`, `habit_logs(date)`, `tasks(date, status)`, `goals(period, period_start)`, `sessions(expires_at)`, `auth_challenges(expires_at)`.

Kategorie nawyków: opcjonalne pole `category` (tekst do 30 znaków, podpowiedzi z istniejących kategorii przez `<datalist>`) — decyzja zamknięta w §7.

Serie i % realizacji (etap 2): seria dzienna = kolejne NALEŻNE dni z `done` (dni nienależne nie przerywają, `freeze` mostkuje bez wydłużania, `skipped` i brak wpisu przerywają, dziś bez wpisu nie przerywa); seria tygodniowa (`per_week`, tydzień pn–nd) liczona w tygodniach, tydzień neutralny gdy done + freeze ≥ cel lub zawiera `start_date`. % realizacji w oknie 12 tygodni obciętym do `start_date`, dni `freeze` poza mianownikiem. Dzisiejszy wpis `skipped` na dniu należnym zeruje obecną serię dzienną (najdłuższa zostaje); `skipped` na dniu nienależnym jest ignorowany; w serii tygodniowej `skipped` nie ma wpływu (liczy się tylko `done`/`freeze`). Seria na liście i ekranie Dziś liczona w oknie 120 dni (`STREAK_WINDOW_DAYS`, zapytanie po PK `(habit_id, date)`, czyta tylko `done`/`freeze` + dzisiejszy `skipped`); gdy obecna seria sięga początku okna, DTO ma `currentStreakCapped`/`streakCapped: true` i UI pokazuje „120+ dni”; szczegół nawyku liczy bez okna (dokładnie). Zmiana harmonogramu przelicza całą historię wg nowego harmonogramu (bez wersjonowania harmonogramów). Wpisy można zmieniać tylko dla dni dziś − 7 … dziś.

---

## 4. API

| Endpoint / zadanie | Rola |
| --- | --- |
| `GET /api/setup/status` | Czy konto istnieje |
| `POST /api/setup` | Jednorazowo: SETUP_CODE, hash hasła, pierwszy passkey, sesja; potem 403 |
| `POST /api/auth/login` | Hasło lub passkey → sesja na 1 rok |
| `POST /api/auth/login/options` | Wyzwanie WebAuthn do logowania (publiczne) |
| `POST /api/auth/passkeys/register/{options,verify}`, `GET /api/auth/me` | Dodanie passkeya (sesja), dane bieżącej sesji |
| `POST /api/auth/devices` | Kod / QR do dodania passkey na nowym urządzeniu |
| `POST /api/auth/logout`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id` | Sesje |
| `GET /api/today` | Ekran Dziś jednym żądaniem (`db.batch()`) |
| `/api/habits`, `/api/habits/:id/logs` | CRUD nawyków, odhaczanie |
| `/api/tasks`, `POST /api/tasks/move-to-tomorrow` | CRUD zadań, przenoszenie |
| `/api/goals`, `/api/plan/:date`, `/api/journal/:date`, `/api/reviews` | Cele, Top 3, dziennik, przeglądy |
| `/api/projects`, `/api/projects/:id/milestones` | Projekty |
| `GET /api/stats?range=` | Agregaty liczone w SQL |
| `GET /api/calendar.ics?token=…` | Subskrypcja kalendarza (bez sesji) |
| `POST /api/push/subscribe` | Zapis subskrypcji |
| `GET /api/export` | Eksport wszystkich danych do JSON |
| Cron co 15 min | Przypomnienia nawyków |
| Cron 07:30 / 21:00 (Warszawa) | „Zaplanuj dzień” / „Zrób podsumowanie” |
| Cron niedziela 19:00 | „Przegląd tygodnia” |

---

## 5. Ekrany (zgodnie z makietami)

Konfiguracja (raz), Logowanie, Dziś, Podsumowanie dnia, Kalendarz, Nawyki, Cele, Statystyki + Więcej (Przegląd tygodnia, Dziennik, Projekty, Ustawienia). Dolna nawigacja: Dziś, Kalendarz, Nawyki, Cele, Więcej.

---

## 6. Etapy realizacji

### Etap 1 — Fundament i logowanie
- [x] Vite + React + TS, TanStack Router/Query, Tailwind z tokenami, Hono w jednym Workerze (`wrangler.toml`, static assets)
- [x] D1 + Drizzle, pierwsza migracja (settings, sessions, passkeys)
- [x] Ekran Konfiguracja + `/api/setup*` (SETUP_CODE, PBKDF2, passkey)
- [x] Ekran Logowanie + sesja na 1 rok z przedłużaniem, middleware sesji
- [x] Szkielet nawigacji i pustych ekranów
- [x] Vitest + Playwright skonfigurowane, README z krokami deployu

### Etap 2 — Nawyki
- [x] CRUD nawyków (typ, harmonogram, przypomnienie, archiwizacja)
- [x] Odhaczanie na ekranie Dziś (bool i ilościowe), optimistic update
- [x] Serie i „dzień wolny” liczone w SQL
- [x] Ekran Nawyki: tydzień z kropkami, heatmapa 12 tygodni

### Etap 3 — Zadania
- [ ] CRUD zadań, podzadania, tagi, priorytet
- [ ] Powtarzanie zadań
- [ ] Przenoszenie niezrobionych na jutro
- [ ] Sekcja Zadania na ekranie Dziś + szybkie dodawanie

### Etap 4 — Cele, plan dnia, dziennik
- [ ] Cele miesiąc → tydzień → dzień, postęp automatyczny (z zadań i nawyków)
- [ ] Top 3 na dziś
- [ ] Podsumowanie dnia: niezrobione → jutro, nastrój, energia, notatka

### Etap 5 — Kalendarz
- [ ] Widoki dzień / tydzień / miesiąc, bloki czasu
- [ ] Przeciąganie zadań między dniami i godzinami
- [ ] Endpoint `.ics` z tokenem

### Etap 6 — PWA i powiadomienia
- [ ] Manifest, ikony, service worker, tryb offline (odczyt)
- [ ] Web Push (VAPID), subskrypcja w Ustawieniach
- [ ] Handler `scheduled`: przypomnienia, poranny plan, wieczorne podsumowanie, niedzielny przegląd

### Etap 7 — Statystyki i przegląd tygodnia
- [ ] `/api/stats` (agregaty w SQL), wykresy
- [ ] Ekran Przegląd tygodnia

### Etap 8 — Projekty i dopracowanie
- [ ] Projekty i kamienie milowe
- [ ] Ustawienia: urządzenia, zmiana hasła, link .ics, motyw ciemny, eksport JSON
- [ ] Stany puste, testy e2e kluczowych ścieżek, przegląd dostępności

---

## 7. Otwarte decyzje

- [x] Kategorie nawyków: opcjonalne, wolny tekst do 30 znaków z podpowiedziami istniejących (zamknięte w etapie 2)

## 8. Ryzyka

- Limit 10 ms CPU na darmowym planie — agregaty tylko w SQL.
- Web Push na iPhonie działa tylko w PWA dodanej do ekranu początkowego.
- Zmiana czasu (marzec / październik) przy cronach i seriach — testy na te daty.

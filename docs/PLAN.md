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
| tasks | id, title, notes, date, start_time, duration_min, priority (normal / high), status (todo / done), parent_id, recurrence_type (daily / weekly / weekdays / monthly), recurrence_days (maska bitowa), recurrence_month_day, next_task_id, completed_at, goal_id (etap 4, ALTER ADD COLUMN, FK → goals ON DELETE SET NULL), sort, created_at, updated_at (project_id dojdzie w późniejszym etapie jako ALTER ADD COLUMN) | parent_id = podzadania (jeden poziom, kaskadowe usuwanie) |
| tags, task_tags | id, name, color, created_at; task_id, tag_id | Nazwa tagu unikalna bez względu na wielkość liter (indeks po `lower(name)`), kolory jak u nawyków |
| goals | id, title, period (month / week / day), period_start, parent_id (→ goals, SET NULL), target_value, unit, current_value, source (manual / habit / tasks), habit_id (→ habits, SET NULL), status (todo / done), created_at, updated_at | Hierarchia przez parent_id; postęp liczony w SQL (patrz „Cele i plan dnia”) |
| daily_plan_items | date, position (1–3), task_id lub goal_id | Top 3; PK (date, position), CHECK: dokładnie jedno z task_id / goal_id, kasowane kaskadowo z zadaniem / celem |
| journal | date (PK), note, mood (1–5), energy (1–5), updated_at | Jeden wiersz na dzień; wpis bez notatki, nastroju i energii jest usuwany |
| weekly_reviews | week_start, went_well, to_improve, created_at | |
| projects, milestones | id, name, description, due_date, status; id, project_id, title, due_date, done_at | |
| sessions | id (hash tokenu), device_name, created_at, last_seen_at, expires_at | |
| passkeys | credential_id, public_key, counter, transports, device_name, created_at, last_used_at | |
| auth_challenges | id, challenge, purpose (register / login), expires_at | Jednorazowe wyzwania WebAuthn, 5 min |
| push_subscriptions | endpoint (PK), p256dh, auth, device_name, created_at, last_success_at, failure_count | |
| push_log | type, date, habit_id (PK razem), sent_at | idempotencja crona |
| settings | key, value, updated_at | hash hasła, webauthn_user_id, token .ics, godziny powiadomień |
| throttle | key (login/setup), failures, window_start, locked_until (ms) | atomowy licznik nieudanych prób logowania hasłem i kodu konfiguracji (5 błędów w 15 min → blokada 15 min) |

Indeksy: `habits(archived_at, sort)`, `habit_logs(date)`, `tasks(status, date)`, `tasks(status, completed_at)`, `tasks(parent_id)`, `task_tags(tag_id)`, `goals(period, period_start)`, `goals(parent_id)`, `goals(status, period_start)`, `tasks(goal_id)`, `sessions(expires_at)`, `auth_challenges(expires_at)`.

Kategorie nawyków: opcjonalne pole `category` (tekst do 30 znaków, podpowiedzi z istniejących kategorii przez `<datalist>`) — decyzja zamknięta w §7.

Serie i % realizacji (etap 2): seria dzienna = kolejne NALEŻNE dni z `done` (dni nienależne nie przerywają, `freeze` mostkuje bez wydłużania, `skipped` i brak wpisu przerywają, dziś bez wpisu nie przerywa); seria tygodniowa (`per_week`, tydzień pn–nd) liczona w tygodniach, tydzień neutralny gdy done + freeze ≥ cel lub zawiera `start_date`. % realizacji w oknie 12 tygodni obciętym do `start_date`, dni `freeze` poza mianownikiem. Dzisiejszy wpis `skipped` na dniu należnym zeruje obecną serię dzienną (najdłuższa zostaje); `skipped` na dniu nienależnym jest ignorowany; w serii tygodniowej `skipped` nie ma wpływu (liczy się tylko `done`/`freeze`). Seria na liście i ekranie Dziś liczona w oknie 120 dni (`STREAK_WINDOW_DAYS`, zapytanie po PK `(habit_id, date)`, czyta tylko `done`/`freeze` + dzisiejszy `skipped`); gdy obecna seria sięga początku okna, DTO ma `currentStreakCapped`/`streakCapped: true` i UI pokazuje „120+ dni”; szczegół nawyku liczy bez okna (dokładnie). Zmiana harmonogramu przelicza całą historię wg nowego harmonogramu (bez wersjonowania harmonogramów). Wpisy można zmieniać tylko dla dni dziś − 7 … dziś.

Zadania (etap 3):
- **Powtarzanie = „następne wystąpienie przy odhaczeniu”**: seria ma zawsze jeden otwarty `todo`. Odhaczenie zadania z regułą tworzy JEDEN nowy wiersz z datą pierwszego dnia reguły ściśle po późniejszej z dat (zadania, dziś); kopiowane są tytuł, notatki, godzina, czas trwania, priorytet, reguła, tagi i podzadania (jako `todo`). Id następnika w `next_task_id` — ponowne „zrobione” nie tworzy drugiego. Cofnięcie odhaczenia usuwa następnika, jeśli jest nadal `todo` (razem z jego zmianami, podzadaniami i tagami); następnik już zrobiony zostaje. Usunięcie zadania kończy serię. **Przeniesienie otwartego zadania powtarzalnego (zmiana terminu w kalendarzu, „na jutro”) zmienia tylko to wystąpienie**: reguła zostaje, nie powstają nowe wiersze, a następnik po odhaczeniu liczony jest od późniejszej z dat (nowy termin, dziś). Powtarzanie wymaga daty i dotyczy tylko zadań głównych. Reguły: codziennie; co tydzień (dzień); wybrane dni (maska); co miesiąc (dzień 1–31, przycinany do ostatniego dnia miesiąca bez dryfu: 31 sty → 28 lut → 31 mar).
- **Podzadania**: jeden poziom, tylko tytuł/status; nie są wierszami na Dziś i nie liczą się do paska; odhaczenie rodzica nie odhacza podzadań.
- **Dziś**: `items` = zadania główne z datą dzisiejszą (dowolny status); `overdue` = otwarte z datą < dziś + zrobione z datą < dziś i `completed_at` od początku doby warszawskiej (zostają widoczne do końca dnia). Kolejność: godzina (puste na końcu), pilne, `sort`, `id`.
- **Pasek dnia** = nawyki (bez „dnia wolnego”) + zadania z `items` i `overdue`.
- Limity: tytuł 200, notatki 2000, tag 20 znaków, ≤ 50 tagów, ≤ 10 tagów na zadanie, ≤ 30 podzadań; lista otwartych do 500 (`truncated`), zaległe na Dziś do 100, zrobione stronicowane kursorem po 30.
- „Przenieś na jutro” przesuwa tylko otwarte zadania główne (pojedynczo albo zbiorczo: tylko zaległe / dziś + zaległe), godzina zostaje.

Cele i plan dnia (etap 4):
- **Okresy**: `month` (`period_start` = 1. dzień miesiąca), `week` (poniedziałek), `day`. Tydzień należy do miesiąca, w którym wypada jego poniedziałek. `parent_id` wskazuje cel z okresu bezpośrednio wyżej (dzień → tydzień → miesiąc), obejmujący okres celu; okresu i daty startu nie da się zmienić po utworzeniu.
- **Źródło postępu** (`source`): `manual` — wartość `current_value` zmieniana Stepperem (krok 1; 10 przy celu ≥ 100; 100 przy ≥ 1000); `habit` — liczba wpisów `done` nawyku w [początek, koniec okresu] (zakres po PK `habit_logs`), wymaga `target_value`; `tasks` — zadania z `tasks.goal_id` (pole „Cel” w formularzu zadania): zrobione / `target_value`, a bez celu liczbowego zrobione / wszystkie podpięte (0 przy braku zadań). Następnik powtarzanego zadania nie dziedziczy celu.
- **Postęp 0–100 liczony w SQL** (zagnieżdżone podzapytania do głębokości 2 = miesiąc → tydzień → dzień): cel mierzalny (`target_value` albo źródło „zadania”) = min(1, wartość / mianownik); cel bez własnego źródła = średnia postępów celów podrzędnych (0 bez nich); status `done` = 100% (ręczne „zrobione”, np. checkbox prostego celu). W DTO `done` = status `done` albo cel mierzalny na 100%. Cel mierzalny nie ma checkboxa (postęp zmienia Stepper / źródło), prosty ma checkbox.
- **Top 3**: `PUT /api/plan/:date` zastępuje całość (dziś lub jutro, ≤ 3 pozycje, bez duplikatów); zadania główne dowolnego dnia, cele tylko dnia tej daty. Wybór w UI: otwarte zadania na dziś i zaległe oraz proste cele dnia. Odhaczenie w Top 3 zmienia zadanie albo cel (optimistic, te same mutacje co na listach). Kasowanie zadania/celu usuwa pozycję z planu.
- **Pasek dnia** = nawyki + zadania + cele dnia (każdy cel dnia to jedna pozycja; Top 3 to tylko widok i nie liczy się drugi raz).
- **Dziennik**: wpisy dziś − 7 … dziś edytowalne (`PUT /api/journal/:date`), starsze tylko do odczytu; lista stronicowana kursorem (data, 30 na stronę).
- **Podsumowanie dnia** to Sheet na ekranie Dziś (przycisk „Podsumuj dzień”): kafle „wszystko / Top 3 / nawyki”, niezrobione zadania z „Jutro” i „Wszystko na jutro” (to samo przenoszenie co w etapie 3), nastrój i energia 1–5 (radiogroup), notatka, „Zapisz i zamknij dzień” (zapis wpisu dziennika za dziś).
- `GET /api/today` zwraca dodatkowo `plan.items`, `goals.items` (cele dnia z postępem) i `journal` (wpis za dziś lub `null`); klient używa `.default`, więc stare odpowiedzi nie łamią kontraktu.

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
| `/api/goals` (`?period&start`, `/options`, `/:id`, `PATCH /:id/progress`, `PATCH /:id/status`) | Cele: lista okresu z celami nadrzędnymi, CRUD, ręczny postęp, status |
| `/api/plan/:date` | Top 3 na dziś / jutro |
| `GET /api/calendar?from&to` | Kalendarz: zadania główne z datą w zakresie (≤ 42 dni, todo i done) + tagi, a dla zakresu ≤ 7 dni nawyki należne; jeden `db.batch()` |
| `PATCH /api/tasks/:id/schedule` | Zmiana terminu (data + godzina; bez godziny czyści czas trwania) — przeciąganie w kalendarzu |
| `GET/POST /api/settings/ics` | Link subskrypcji .ics: odczyt / utworzenie lub wymiana tokenu (z sesją) |
| `/api/journal` (kursor), `/api/journal/:date` | Dziennik: lista, odczyt i zapis wpisu |
| `/api/reviews` | Przeglądy tygodnia (etap 7) |
| `/api/projects`, `/api/projects/:id/milestones` | Projekty |
| `GET /api/stats?range=` | Agregaty liczone w SQL |
| `GET /api/calendar.ics?token=…` | Subskrypcja kalendarza (bez sesji) |
| `POST /api/push/subscribe` | Zapis subskrypcji |
| `GET /api/export` | Eksport wszystkich danych do JSON |
| Cron co 15 min | Przypomnienia nawyków |
| Cron 07:30 / 21:00 (Warszawa) | „Zaplanuj dzień” / „Zrób podsumowanie” |
| Cron niedziela 19:00 | „Przegląd tygodnia” |

Kalendarz (etap 5):
- **Dane**: `GET /api/calendar` zwraca zadania główne z datą w zakresie (`tasks(status, date)` z `status IN` i `+parent_id`, limit 600 + `truncated`), wszystkie tagi i — tylko gdy zakres ≤ 7 dni — nawyki o harmonogramie dziennym / wybranych dni (bez „X razy w tygodniu”, bo nie mają dnia; bez archiwalnych; maska dni + `start_date`, bez serii). Brak migracji: istniejące indeksy wystarczają.
- **Stan widoku** w adresie: `/calendar?view=day|week|month&date=YYYY-MM-DD` (domyślnie tydzień i dziś; nawigacja `replace`, tap w dzień w miesiącu/tygodniu `push`). Miesiąc = siatka 6 × 7 od poniedziałku, tydzień pn–nd.
- **Siatka godzin** 06:00–23:00 (56 px/h), blok = `start_time` + `duration_min` (domyślnie 30 min; minimalna wysokość 25 min; nakładające się dzielą szerokość kolumny — klastry z kolumnami zachłannie). Zadania bez godziny w wierszu „Bez godziny:”. Kolor bloku = pierwszy tag (jasne tło + ciemny tekst, kontrast ≥ 4.5:1 w teście), zrobione szare i przekreślone. Zadania sprzed 06:00 są przycięte do góry siatki (bez osobnego wiersza).
- **Przeciąganie**: pointer events, własna implementacja (bez bibliotek); mysz po 5 px, dotyk po przytrzymaniu 300 ms (wcześniejszy ruch = przewijanie); krok 15 min; Escape anuluje. Zapis przez `PATCH /tasks/:id/schedule` z optimistic update (wszystkie zbuforowane zakresy kalendarza), rollbackiem i toastem. Alternatywa bez przeciągania: pola daty i godziny w TaskSheet. Tap w puste miejsce → szybkie dodanie z datą i godziną zaokrągloną w dół do 30 min; przycisk „+” w nagłówku dodaje zadanie na dziś (lub dzień widoku).
- **Subskrypcja .ics** (`GET /api/calendar.ics?token=…`, publiczna): token = 32 losowe bajty base64url w `settings.ics_token`, porównanie przez SHA-256 + stały czas; brak / zły token / brak linku → 404. Zawartość: zadania główne z datą od dziś − 30 do dziś + 180 dni (todo i done; zrobione z prefiksem „✓”), limit 1000 zdarzeń. Zadania z godziną: `DTSTART/DTEND;TZID=Europe/Warsaw` (czas lokalny + `VTIMEZONE` z regułami DST; domyślnie 30 min), bez godziny: całodniowe `VALUE=DATE`. `UID` = `task-<id>@habit-tracker`. Escapowanie `\ ; ,` i nowych linii, zawijanie linii do 75 oktetów UTF-8 (bez dzielenia znaków). **Zadania powtarzane: tylko istniejące wystąpienia (bez RRULE)** — zawsze jest jedno otwarte, następne pojawi się po odhaczeniu. Klient kalendarza odświeża subskrypcję sam, z opóźnieniem. Wymiana linku w Ustawieniach (AlertDialog) unieważnia stary; token nie jest ograniczany throttlingiem (256 bitów entropii).

---

## 5. Ekrany (zgodnie z makietami)

Konfiguracja (raz), Logowanie, Dziś (z kartą „Top 3 na dziś” i celami dnia), Zadania, Podsumowanie dnia (Sheet na Dziś), Kalendarz, Nawyki, Cele, Statystyki + Więcej (Cele, Przegląd tygodnia, Statystyki, Dziennik, Projekty, Ustawienia). Dolna nawigacja: Dziś, Zadania, Kalendarz, Nawyki, Więcej.

**Zmiana względem makiet (etap 3, zatwierdzona przez właściciela):** ekran Zadania (`/tasks`) dostał własną zakładkę w dolnej nawigacji (druga pozycja), a „Cele” przeniesiono do listy „Więcej” jako pierwszą pozycję (trasa `/goals` bez zmian, „Więcej” jest aktywne także na `/goals`). Powód: zadania są używane codziennie (skrzynka, planowanie na jutro), cele tygodniowo/miesięcznie, a cele dnia i tak pojawią się na ekranie Dziś w etapie 4. Ekran Zadania (sekcje Zaległe / Dziś / Jutro / Później / Bez daty, filtr tagów, zwinięte „Zrobione”) nie występuje w makietach — do zatwierdzenia przez właściciela. Na Dziś sekcja „Zadania” (link „Wszystkie” → `/tasks`).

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
- [x] CRUD zadań, podzadania, tagi, priorytet
- [x] Powtarzanie zadań
- [x] Przenoszenie niezrobionych na jutro
- [x] Sekcja Zadania na ekranie Dziś + szybkie dodawanie

### Etap 4 — Cele, plan dnia, dziennik
- [x] Cele miesiąc → tydzień → dzień, postęp automatyczny (z zadań i nawyków)
- [x] Top 3 na dziś
- [x] Podsumowanie dnia: niezrobione → jutro, nastrój, energia, notatka
- [x] Dziennik (`/journal`): lista dni z paginacją, edycja wpisu z ostatnich 7 dni

### Etap 5 — Kalendarz
- [x] Widoki dzień / tydzień / miesiąc, bloki czasu
- [x] Przeciąganie zadań między dniami i godzinami
- [x] Endpoint `.ics` z tokenem
- [x] Ustawienia: sekcja „Kalendarz w telefonie” (utwórz / kopiuj / wygeneruj nowy link, instrukcje iPhone i Google) — link .ics zrobiony tu, nie w etapie 8

### Etap 6 — PWA i powiadomienia
- [x] Manifest, ikony (PNG 192/512/maskable + apple-touch-icon 180, skrypt `scripts/generate-icons.mjs`), service worker, tryb offline (odczyt)
- [x] Web Push (VAPID), subskrypcja w Ustawieniach (`Ustawienia → Powiadomienia`: zgoda po kliknięciu, 4 przełączniki z godzinami, test, lista urządzeń)
- [x] Handler `scheduled`: przypomnienia, poranny plan, wieczorne podsumowanie, niedzielny przegląd

Decyzje:
- **PWA**: `vite-plugin-pwa` 2.x w trybie `injectManifest` (własny SW `src/sw/sw.ts`, osobny `tsconfig.sw.json`), `registerType: 'prompt'` + toast „Dostępna nowa wersja” → „Odśwież”. SW tylko precache app shell + `NavigationRoute` do `/index.html` z wykluczeniem `/api/*`; **żadnego cache `/api/*`**. W `vite dev` SW jest wyłączony, rejestracja tylko w buildzie produkcyjnym (e2e na `vite preview`, projekt `pwa`).
- **Offline (odczyt)**: cache TanStack Query w IndexedDB (`idb-keyval`), `maxAge` 7 dni, `buster` = znacznik czasu builda (`__APP_VERSION__`), `gcTime` = 7 dni, bez mutacji, czyszczone przy wylogowaniu i wygaśnięciu sesji. Router startuje po odtworzeniu cache (guard `_app` używa zapisanego `me`).
- **Push**: `@block65/webcrypto-web-push` (RFC 8291 `aes128gcm` + VAPID ES256 na Web Crypto, działa w Workers) zamiast własnej implementacji — kryptografia jest łatwa do zepsucia; poprawność sprawdza test round-trip z niezależnym odbiornikiem w `tests/api/push-crypto.test.ts`.
- **Dane**: migracja `0005_push` — `push_subscriptions` (endpoint PK, `failure_count`, `last_success_at`) i `push_log` (typ + dzień + nawyk, idempotencja). Ustawienia powiadomień: jeden klucz `notifications` w `settings` (JSON; domyślnie 07:30 / 21:00 / 19:00, wszystko włączone).
- **Cron** `*/15 * * * *` (UTC): okno 15 min liczone z czasu Warszawy (`Intl`, DST — testy 29.03 i 25.10.2026). Wiersz w `push_log` rezerwowany **przed** wysyłką (at-most-once): ponowne uruchomienie w tym samym oknie nie wyśle drugi raz, ale nieudana wysyłka nie jest ponawiana. 404/410 od usługi push usuwa subskrypcję. Bez VAPID lub bez subskrypcji cron kończy się po 2 zapytaniach.
- **API**: `GET /api/push` (klucz publiczny + urządzenia), `POST/DELETE /api/push/subscribe`, `POST /api/push/test`, `GET/PUT /api/settings/notifications`.
- **Wejście z powiadomienia**: `/today?summary=1` otwiera arkusz podsumowania dnia; `/review` (ekran w etapie 7, na razie „Dostępne wkrótce”).

Kroki dla właściciela przed wdrożeniem — README, sekcja „Powiadomienia”.

### Etap 7 — Statystyki i przegląd tygodnia
- [x] `/api/stats` (agregaty w SQL), wykresy
- [x] Ekran Przegląd tygodnia

Decyzje (etap 7):
- **`GET /api/stats?range=week|month|year&date=`**: jeden `db.batch()` (10 zapytań, po indeksach `habit_logs(date)`, PK, `tasks(status, date|completed_at)`). Okres: tydzień pn–nd, miesiąc i rok kalendarzowy (Warszawa); okres bieżący obcięty do dziś, przyszły daje puste dane (nie błąd). SQL sumuje wpisy `done`/`freeze` per dzień (maska dni należnych w SQL), a mianowniki (dni należne − `freeze`, od `start_date`) to arytmetyka maski w JS jak w etapie 2 (`src/server/lib/stats.ts`, czysta funkcja `buildStats`). Dziś bez wpisu nie wlicza się do mianownika.
- **Nawyki „X razy w tygodniu”** liczone w „slotach”: tydzień należy do okresu, w którym wypada jego poniedziałek; sloty = cel − `freeze`, zaliczone = min(done, sloty); tydzień w toku lub tydzień `start_date` liczy tylko zaliczone (nie karze za niedokończony tydzień). Nie mają dnia, więc nie wchodzą do wykresu dni tygodnia ani serii dziennej (tylko do % ogólnego i serii rocznej tygodniowej).
- **Seria w czasie**: dziennie dla tygodnia i miesiąca, tygodniowo (klucz = poniedziałek) dla roku. **Delta** = pp względem pełnego poprzedniego okresu (porównanie okresu w toku z pełnym poprzednim).
- **Zadania**: zrobione = zadania główne z `completed_at` w dobie warszawskiej okresu (granice przez `warsawDayStartUtc`); „na czas” = dzień wykonania (offset +1/+2 h wybierany w SQL oknami DST z `warsawDstWindow`) ≤ termin, „po terminie” = późniejszy; zadania bez terminu liczą się tylko w sumie. `open` = niezrobione z terminem w okresie (dla przeglądu tygodnia).
- **Najdłuższe serie**: top 3 z `dailyStreaksQuery`/`weeklyStreaksQuery` w oknie 365 dni (ogranicza odczyty wierszy); serie tygodniowe porównywane jako tygodnie × 7 dni.
- **Nastrój a realizacja**: dla dni z nastrojem 1–5 średnia dziennej realizacji (nawyki dzienne i wybranych dni).
- **Wykresy**: własne SVG (`organisms/BarChart`, `LineChart`), bez biblioteki; `role="img"` + `aria-label` z danymi + `<table class="sr-only">`. Tytuł-wniosek generuje `weekdayConclusion` (≥ 3 dni z danymi; „weekend” gdy sb i nd są ≥ 5 pp poniżej średniej pn–pt). Słupki poniżej średniej: kolor `warning` #B54708 + kreskowanie zamiast #E0864A z makiety (kontrast ~2,6:1 < 3:1 na białym) — odstępstwo od makiety zaakceptowane przez właściciela 12.12.2026.
- **Przegląd tygodnia**: migracja `0006_reviews` (`weekly_reviews`). `GET /api/reviews` (ostatnie 4 tygodnie), `GET/PUT /api/reviews/:weekStart` — poniedziałek, nie przyszły tydzień; zapis tylko dla 4 ostatnich tygodni; pusty przegląd usuwa wiersz. Liczby tygodnia z `/api/stats?range=week`, cele z `/api/goals`; „Cele na przyszły tydzień” używa `POST /api/goals` (`useCreateGoal`).
- Skill `dataviz` nie istniał w środowisku — zasady (kontrast ≥ 3:1, kolor nie jedynym nośnikiem, oś od zera, tytuł-wniosek, tabela danych) zastosowano z ogólnej wiedzy.

### Etap 8 — Projekty i dopracowanie
- [x] Projekty i kamienie milowe
- [x] Ustawienia: urządzenia, zmiana hasła, motyw ciemny, eksport JSON
- [x] Stany puste, testy e2e kluczowych ścieżek, przegląd dostępności
- [x] Wszystkie nieblokujące sugestie z review etapów 1–7 (lista niżej)

Decyzje (etap 8, część A):
- **Projekty**: migracja `0007` — `projects` (status `active` / `done` / `archived`), `milestones` (kaskadowo z projektem, `done_at`) i `tasks.project_id` (ON DELETE SET NULL, indeks). Bez koloru/emoji (nie ma ich w modelu). Postęp = zrobione / wszystkie zadania projektu, liczony w SQL; kamienie milowe mają osobny licznik. Limity: 100 projektów, 50 kamieni na projekt, 200 zadań na szczegół (`truncated`). `GET /api/projects/:id` zwraca projekt, kamienie, zadania i tagi jednym `db.batch()`; usunięcie projektu zachowuje zadania. Zadanie należy do jednego projektu (pole „Projekt” w formularzu zadania), następnik powtarzanego zadania nie dziedziczy projektu (jak cel).
- **Urządzenia i hasło**: `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id` (nie bieżącą), `POST /api/auth/sessions/revoke-others`, `GET/DELETE /api/auth/passkeys`, `POST /api/auth/password` (ten sam throttle `login` co logowanie, PBKDF2, unieważnia inne sesje, bieżąca zostaje).
- **Motyw**: `localStorage['ht-theme']` (`light` / `dark` / `system`), klasa `dark` na `<html>` ustawiana skryptem inline w `index.html` przed renderem, ciemne tokeny w `tokens.css` (kolor marki jaśniejszy, ciemny tekst na przyciskach — kontrast ≥ 4.5:1), `theme-color` aktualizowany.
- **Eksport**: `GET /api/export` — 11 tabel domenowych + ustawienia powiadomień w jednym `db.batch()`; bez sesji, passkeys, subskrypcji push, throttle, hasła, `webauthn_user_id` i tokenu .ics. Plik `habit-tracker-YYYY-MM-DD.json`.

#### Sugestie z review do wykonania w etapie 8

Lista omówiona i zatwierdzona przez właściciela. Każdą pozycję z checkboxem wykonaj; jeśli w trakcie okaże się niewykonalna, opisz powód w PR.

**Etap 1 — fundament i logowanie (PR #3)**
- [x] Throttle: brak zapisu do tabeli `throttle` w trakcie trwającej blokady (warunek w `DO UPDATE`, pusty `RETURNING` = 429). — `reserveAttemptQuery`: `DO UPDATE … WHERE locked_until <= now`; pusty RETURNING = blokada (jeden SELECT po `locked_until` na `Retry-After`).
- [x] Limity per IP (`CF-Connecting-IP`) dla throttle logowania i dla limitu aktywnych wyzwań passkey, zamiast blokady globalnej. — klucz `login:<ip>` (logowanie i zmiana hasła); limit 20 wyzwań liczony po nowej kolumnie `auth_challenges.ip` (migracja `0008`, indeks `(ip, expires_at)`). Kod konfiguracji (`setup`) zostaje globalny: to jednorazowy sekret, a limit per IP osłabiłby go przy rozproszonym ataku. Wpisy `throttle` wygasłych IP są sprzątane przy udanym logowaniu.
- [x] Test limitu body (`bodyLimit`) dla żądania bez `Content-Length` (chunked) — oczekiwane 413. — `tests/api/hardening.test.ts` (strumień 4×8 KB bez `Content-Length`).
- [x] Karta „Krok 2: Face ID” w Konfiguracji: złagodzić tekst albo ukryć, gdy `!isPasskeySupported()`. — karta ukryta bez WebAuthn, tekst: „Krok 2: klucz dostępu (opcjonalnie)”.
- [x] `rpID` i origin WebAuthn przypięte do zmiennej w `wrangler.toml` (`vars`), z fallbackiem na URL tylko lokalnie. — zmienna `PUBLIC_ORIGIN` w `[vars]`; `rpID` = jej hostname; fallback na URL żądania tylko dla `localhost`/`127.0.0.1`/`[::1]`, na innym hoście bez zmiennej API zwraca 500 (README, „Pierwsze wdrożenie”, krok 4).
- [x] Prefiks `__Host-` dla ciasteczka sesji na produkcji — **zatwierdzone 12.12.2026** (jednorazowo wyloguje wszystkie urządzenia; lokalnie `localhost` jest traktowany jako bezpieczny). — ciasteczko `__Host-ht_session` (`Secure; Path=/`, bez `Domain`) na https **i na `http://localhost`** (Chromium przyjmuje je na localhost — potwierdzone w e2e); po zwykłym http na innym hoście zwykłe `ht_session` bez `Secure`. Stare `ht_session` jest ignorowane (jednorazowe wylogowanie) i kasowane przy wylogowaniu.
- [x] `.npmrc` z `legacy-peer-deps=true`: sprawdzić, czy nowsze npm/wersje pakietów pozwalają go usunąć. — npm 10.9.9 instaluje bez flagi; `.npmrc` usunięty, `package-lock.json` przeliczony (zmiana: umiejscowienie `ajv` 6/8 w drzewie, brak zmian wersji bezpośrednich zależności).
- [x] Wspólny `Close` i `Overlay` dla Dialog i Sheet (wyciągnąć zdublowany kod). — `organisms/ModalParts.tsx` (`ModalOverlay`, `ModalClose`, `overlayClassName` także dla AlertDialog).
- [x] Przycisk zamknięcia toasta (sonner) min. 44 px albo bez `closeButton`. — zostaje `closeButton`, powiększony do 44 px (e2e `expectTouchTarget`).
- [x] Reguła ESLint: `features/` nie importuje `routes/`; warstwy nie importują `server/` ani `db/`. — `eslint.config.js`: `features/` nie importuje `routes/`; klient i `shared` nie importują `server/` ani `db/`.
- [x] Zdublowana klasa linku w `ComingSoon.tsx` i `__root.tsx` → `<Button asChild variant="ghost">`. — `ComingSoon.tsx` już nie istnieje; ta sama klasa była w 9 miejscach (m.in. `__root.tsx`) → `<Button asChild variant="ghost">`.
- [x] Token `--primary` w `tokens.css` przez zmienną `--color-*`, a nie wartość wpisaną na sztywno. — `--color-brand` w `@theme`, `--primary: var(--color-brand)`.
- [x] `DialogContent`/`SheetContent`: pilnować `Title` i `Description` (ostrzeżenia Radix). — usunięto `aria-describedby={undefined}` przy arkuszach, które mają `SheetDescription` (wyłączało powiązanie opisu); e2e (fixture `radixA11yGuard`) failuje test przy ostrzeżeniu Radix o brakującym Title/Description.
- [x] `LogoutSection`: fokus przy wyłączonym „Anuluj” w trakcie wylogowania (`aria-disabled` albo fokus na „Wyloguj”). — „Anuluj” z `aria-disabled` zamiast `disabled` (test e2e w `settings.spec.ts`).

**Etap 2 — nawyki (PR #4)**
- [x] `reorderHabits`: poprawić komentarz o „jednym batchu” albo przenieść SELECT i UPDATE do `db.batch()`. — jedno atomowe `UPDATE … WHERE` (liczniki aktywnych i ids) `RETURNING`.
- [x] Wspólny helper `scheduleToMask` w `src/shared/habits.ts` (zamiast trzech kopii; `ALL_DAYS_MASK` zamiast 127). — `scheduleToMask` + `ALL_DAYS_MASK` we wszystkich miejscach (klient: heatmapa, kropki tygodnia, karta Dziś; serwer: trasy).
- [x] Optimistic update po zmianie „pominięte” → „zrobione”: nie pokazywać mylącej „Serii: 1” do czasu odświeżenia danych. — flaga `streakStale` (tylko klient) ukrywa „Seria” do odświeżenia danych (`withOptimisticLog`, `progressText`).

**Etap 3 — zadania (PR #5)**
- [x] Stan „Ponawianie…” po kliknięciu „Spróbuj ponownie” offline w arkuszu zadania. — e2e w `tasks.spec.ts`.
- [x] Arkusz zadania offline: tytuł z cache pod nagłówkiem — usunąć albo oznaczyć jako nieaktualny. — tytuł z cache usunięty spod nagłówka.
- [x] `useDeleteTask` używa `removeQueries`, a update/move `invalidateQueries` — dopisać komentarz z powodem. — komentarz w `hooks.ts`.

**Etap 4 — cele, plan dnia, dziennik (PR #6)**
- [x] `PUT /api/plan/:date`: komunikat „nie istnieje lub jest podzadaniem” zamiast „nie istnieje”.
- [x] `PUT /api/plan/:date`: sprawdzenie istnienia i zapis atomowo (bez 500 z FK, gdy zadanie zniknie w międzyczasie). — `replacePlan`: DELETE i `INSERT … SELECT` w jednym batchu, oba warunkowane tym samym sprawdzeniem istnienia.
- [x] Lista celów: `EXPLAIN QUERY PLAN` i pomiar CPU przy ok. 50 celach z celami podrzędnymi (`fractionSql` rozwijane wielokrotnie). — 50 celów miesiąca × 4 tygodnie × 3 dni (800 wierszy): wszystkie podzapytania po indeksach/PK (brak `SCAN`), ~1350 odczytanych wierszy, ~2 ms (test `goals-plan.test.ts` pilnuje planu i limitu odczytów). Bez zmian w SQL.
- [x] E2E: stan offline i „Spróbuj ponownie” na ekranie Cele. — `goals.spec.ts`.
- [x] Test potwierdzający, że cel nie może mieć cyklu w `parentId` (zamiast jawnego sprawdzenia w kodzie). — cykl niemożliwy z konstrukcji (rodzic z okresu wyżej, zmiana okresu zabroniona); test w `goals.test.ts`.

**Etap 5 — kalendarz (PR #8)**
- [x] Zmienna `PUBLIC_ORIGIN` (`vars` w `wrangler.toml`) do budowania linku `.ics` zamiast origin z żądania. — patrz wyżej; używana też do linku `.ics` (`settings.ts`).
- [x] Przeniesienie zadania powtarzalnego zmienia tylko to wystąpienie — test i opis w dokumentacji. — test w `calendar.test.ts`; opis w sekcji „Powtarzanie” poniżej.
- [x] Zmiana harmonogramu (`PATCH`) jednym `UPDATE…RETURNING`. — `UPDATE … WHERE parent_id IS NULL RETURNING` + odczyt DTO w jednym batchu; odczyt `findTask` tylko na ścieżce błędu (404 vs podzadanie).
- [x] Przycinanie długich notatek w `.ics`. — 500 znaków, z „…” (`truncateNotes`).

**Etap 6 — PWA, offline, push (PR #9)**
- [x] `removeClient` od razu po blokujących zapisach. — `clearPersistedCache` czyści od razu, potem po oknie throttlingu jeszcze raz (e2e w `pwa.spec.ts`).
- [x] `APP_VERSION` z hasha commita. — `scripts/app-version.ts` (hash commita; przy zmianach niezacommitowanych + znacznik czasu; `APP_VERSION` z env ma pierwszeństwo).
- [x] Więcej przypadków obejścia allowlisty endpointów push w testach. — `src/shared/schemas/push.test.ts` (ok. 40 wariantów).

**Etap 7 — statystyki i przegląd (PR #10)**
- [x] Statystyki roczne: zmierzyć CPU pętli mianownika (730 dni × nawyki); w razie potrzeby liczyć tygodniami. — pomiar `buildStats` (rok, 50 nawyków): ~7,9 ms → ~2,3 ms po zmianach (mianownik: wyszukiwanie binarne dat startu per dzień tygodnia zamiast pętli po nawykach; tydzień startu nawyków tygodniowych liczony raz). Test w `lib/stats.test.ts`. Liczenie tygodniami nie było potrzebne.
- [x] Usunąć martwy warunek zakresu przy `perDayLogsQuery` w `routes/stats.ts`. — `perDayLogsQuery(db, prev.from, end)`.
- [x] Komentarz przy `LIMIT 100` w `statsHabitsQuery`.
- [x] Komentarz przy `maxLength={REVIEW_TEXT_MAX + 200}` w `ReviewForm`.
- [x] `COALESCE(schedule_days, 127)` w wyrażeniach `schedule_days >> x`. — `streaks.ts` (2 miejsca) i `stats.ts`.
- [x] Najdłuższa seria zostaje liczona w oknie 365 dni — w UI dopisać „w ostatnim roku”. — „· w ostatnim roku” na kafelku i w tytule karty „Najdłuższe serie (w ostatnim roku)”.

**Odrzucone po omówieniu z właścicielem (12.12.2026)**
- `streaks.ts`: CTE `sk` przez jeden `LEFT JOIN` zamiast trzech `IN (SELECT …)`. — **odrzucone:** znikomy zysk przy 50 nawykach, ryzyko błędu w działającym SQL serii.
- `capped` („120+”): fałszywie dodatnie, gdy seria zaczyna się dokładnie na początku okna — ocenić i ewentualnie poprawić. — **odrzucone:** dotyczy tylko serii równej dokładnie 120 dni i tylko listy.
- Odczyt po atomowym zapisie powtarzania (`taskByIdQuery` + `successorOfQuery`) dołączyć do tego samego batcha. — **odrzucone:** oszczędza jedno zapytanie kosztem przepisania działającego kodu na surowy SQL.
- `NEXT_SORT` czyta wszystkie otwarte zadania przy każdym dodaniu — ocenić koszt (limit 500) albo zastąpić tańszym rozwiązaniem. — **odrzucone:** przy limicie 500 otwartych zadań koszt pomijalny.
- `PUT /goals/:id`: jawne sprawdzenie cyklu `parentId` (dziś wykluczone przez okresy, ale bez testu). — **odrzucone:** cykl wykluczają reguły okresów; zamiast tego wystarczy test potwierdzający.
- `PUT /api/reviews`: opisać, że pusty przegląd usuwa wiersz. — **odrzucone:** zachowanie oczywiste i pokryte testem.

Sugestie z etapów 1–7 omówione z właścicielem 12.12.2026; decyzja o `__Host-` podjęta.

Decyzje (etap 8, część B — szczegóły przy pozycjach listy wyżej):
- **Nowe zmienne `[vars]`**: `PUBLIC_ORIGIN` (patrz README, „Pierwsze wdrożenie”, krok 4). Nowa migracja `0008` (`auth_challenges.ip` + indeks).
- **Throttle**: logowanie i zmiana hasła per IP (`login:<ip>`), `setup` globalny.
- **Pomiary CPU / planów**: lista celów (EXPLAIN, ~2 ms przy 800 celach) i statystyki roczne (7,9 → 2,3 ms) — patrz pozycje.

### Etap 9a — Poprawki z review etapu 8 i drobne sprzątanie (zrobione)

- [x] Usunięto nieużywane zależności (`zustand`, `workbox-window`, `workbox-build`) i pliki (`molecules/Tabs`, `organisms/Dialog`).
- [x] Fonty tylko w podzbiorach `latin` + `latin-ext` (mniejszy precache SW).
- [x] Eksport JSON: pomiar CPU — zmierzone: 3 lata × 30 nawyków = 32 850 wpisów, 3,3 MB, ok. 98 ms czasu ściany lokalnie (ryzyko dla 10 ms CPU) → eksport porcjami `?part=core` / `?part=habitLogs&after=`, plik składa klient (`GET /api/export?part=core|habitLogs`).
- [x] Throttle IPv6: klucz per prefiks /64 zamiast pełnego adresu.
- [x] Na produkcji (`PUBLIC_ORIGIN` na https) odrzucać żądania auth bez `CF-Connecting-IP` zamiast wspólnego klucza `local`.
- [x] Eksport JSON: paginacja/strumieniowanie przy dużej historii (łącznie z pomiarem CPU wyżej).
- [x] Sprzątanie wygasłych wpisów tabeli `throttle` w cronie `daily`.
- [x] Osobny klucz throttle `password:<ip>` dla zmiany hasła (bez zerowania licznika logowania).
- [x] `GET /api/projects/:id`: `LIMIT limit+1` w SQL zamiast obcinania zadań w JS.

### Etap 9b (po odnowieniu limitu) — Sprzątanie i wydajność

Na podstawie audytu kodu z 12.12.2026 (na prośbę właściciela: bez powtórzeń w kodzie, lepsza wydajność).

**Duplikacja**
- [x] Wspólne `daySchema` / `timeSchema` w `src/shared/schemas/common.ts` (zamiast 6 i 3 kopii regexów). Pozostał jeden osobny regex kursora eksportu (`export.ts`, inny format).
- [x] `ALL_DAYS_MASK` + helper maski harmonogramu zamiast literału `127` (`routes/habits.ts`, `routes/calendar.ts`, `heatmap.ts`, `weekDots.ts`). — zrobione w etapie 8B (`scheduleToMask`).
- [x] Jedno `pluralPl()` w `src/shared` (zamiast kopii w stats, tasks, notifications).
- [x] `client/lib/format.ts`: wspólne formattery pl-PL (`Intl.DateTimeFormat`, `formatNumber`) i jeden zestaw skrótów dni (spójne „czw”/„cz”). — jeden zestaw dwuliterowy: pn wt śr cz pt sb nd (`WEEKDAY_SHORT` w `client/lib/format.ts`).
- [x] Jeden `PeriodNav` w `components/molecules` zamiast `goals/PeriodNav` i `stats/RangeNav`.
- [x] Helper `optimisticMutation` w `client/lib` dla wzorca cancel → snapshot → rollback → invalidate (tasks, calendar, habits, goals, projects, ustawienia). Poza helperem zostało odhaczanie podzadań (własna logika liczników rodzica).
- [x] E2E: `tests/e2e/helpers/{date,locators,seed}.ts` z importem dat z `src/shared/date` (zamiast lokalnych `weekStart`, `addWeeks`, `dayProgress`).

**Martwy kod**
- [x] Nieużywane eksporty (razem z knip).
- [x] Dodać `knip` (skrypt `npm run knip`) i wyczyścić zgłoszenia.

**Wydajność**
- [x] Loadery tras z `queryClient.prefetchQuery` (today, tasks, habits, goals, calendar, stats, projects). Bez `await` — nie blokuje nawigacji offline.
- [x] Persystencja cache: whitelista zapytań (`shouldDehydrateQuery`) albo krótszy `gcTime` dla stats/calendar/detali. — whitelista w `client/lib/persistWhitelist.ts` (me, today, nawyki, otwarte zadania, tagi, cele bieżących okresów, ustawienia powiadomień, lista projektów, lista dziennika, zakres kalendarza z dzisiejszym dniem).
- [x] `invalidateTaskData`: bez `tags` przy zmianie statusu.
- [x] Mutacje celów i nawyków: odczyty walidujące w jednym `db.batch()`, update + odczyt razem. Poza zakresem: PUT/DELETE wpisu nawyku (walidacja zależy od odczytu nawyku przed zapisem).

Pominięte świadomie (duży koszt, mały zysk): `zod/mini` na kliencie, React Compiler.

### Etap 10 — Nawyki żywieniowe z postępem (zrobione)

Rozbudowa istniejących nawyków ilościowych (`type='quantity'`), bez migracji i bez nowych zależności.

- [x] Szablony „Szybki start: żywienie” w formularzu nowego nawyku (Woda, Białko, Warzywa, Owoce, Błonnik; kategoria „Żywienie”) — stała w `features/habits/templates.ts`, bez API.
- [x] `HabitLogSheet`: chipy „+krok”, „+2×krok”, „+4×krok” i „Do celu”; karta Dziś bez zmian.
- [x] `GET /api/habits/:id/values?range=30d|12w` — punkty, średnia dzienna, % dni z celem, zmiana vs poprzedni okres; agregaty w SQL, jeden `db.batch()`.
- [x] Szczegóły nawyku: wykres liniowy z linią celu (`LineChart`), przełącznik 30 dni / 12 tygodni, stany loading / „Za mało danych” / error / offline.
- [x] Progresja celu: propozycja „podnieść do cel + krok” po 7 należnych dniach z rzędu na poziomie celu (`progression` w szczegółach nawyku i w `/api/today`), zamykana na karcie Dziś (localStorage, 14 dni).
- [x] `/api/stats` + ekran Statystyki: sekcja „Nawyki ilościowe” (średnia dzienna vs cel w okresie).
- [x] Testy Vitest (API, shared, klient) i e2e (`tests/e2e/habits-nutrition.spec.ts`).

Decyzje:
- **Mianownik średniej**: dni należne od `start_date` wg harmonogramu; dzień bez wpisu = 0; `freeze`/`skipped` wypadają; dzisiaj bez wpisu jeszcze się nie liczy (jak w statystykach).
- **„Cel osiągnięty”** w % dni = status `done` (bez przeliczania historii po zmianie celu). Progresja porównuje wartość z **obecnym** celem, więc po podniesieniu celu propozycja wraca dopiero po kolejnych 7 dniach na nowym poziomie.
- **Okno progresji**: 7 ostatnich należnych dni przed dziś; `freeze`/`skipped` (wartość 0) przerywają serię; nie dotyczy „X razy w tygodniu”. Liczone jednym zapytaniem SQL (też dla wielu nawyków na Dziś — jedno dodatkowe zapytanie tylko przy nawykach ilościowych).
- **Akceptacja** = zwykłe `PUT /api/habits/:id` (nowy cel dla kolejnych dni, wpisy historyczne bez zmian).
- **Statystyki ilościowe** pomijają nawyki „X razy w tygodniu” (brak sensownej średniej dziennej). Zapytanie dochodzi do istniejącego `db.batch()` (11 zapytań).
- Poza zakresem: nawyki z limitem „maksymalnie”, dziennik posiłków/kcal.

---

## 7. Otwarte decyzje

- [x] Kategorie nawyków: opcjonalne, wolny tekst do 30 znaków z podpowiedziami istniejących (zamknięte w etapie 2)

## 8. Ryzyka

- Limit 10 ms CPU na darmowym planie — agregaty tylko w SQL.
- Web Push na iPhonie działa tylko w PWA dodanej do ekranu początkowego.
- Zmiana czasu (marzec / październik) przy cronach i seriach — testy na te daty.

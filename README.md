# Habit Tracker

Osobista aplikacja PWA (nawyki, zadania, cele, plan dnia, dziennik, statystyki) dla jednej osoby. Jeden Cloudflare Worker (Hono) serwuje SPA (React + Vite), API pod `/api/*` i crony; dane w D1 (Drizzle). Działa na darmowym planie Cloudflare.

Plan i etapy: [`docs/PLAN.md`](docs/PLAN.md). Zasady pracy: [`CLAUDE.md`](CLAUDE.md).

## Wymagania

- Node 22 i npm
- Do testów e2e: Chrome/Chromium (np. `/usr/bin/google-chrome`)

## Uruchomienie lokalne

```bash
npm install
cp .dev.vars.example .dev.vars     # lokalny SETUP_CODE (plik jest w .gitignore)
npm run db:migrate:local           # migracje na lokalną D1 (.wrangler/state)
npm run dev                        # vite + workerd w jednym procesie
```

Otwórz adres z terminala (zwykle http://localhost:5173) — świeża baza przekieruje na `/setup`. Wpisz `SETUP_CODE` z `.dev.vars`, ustaw hasło (min. 12 znaków) i opcjonalnie dodaj klucz dostępu (passkey). Po założeniu konta `/api/setup` zawsze zwraca 403. Aby zacząć od zera, usuń katalog `.wrangler/state`.

## Komendy

| Komenda                    | Opis                                                 |
| -------------------------- | ---------------------------------------------------- |
| `npm run dev`              | serwer deweloperski (Vite + Worker + lokalna D1)     |
| `npm run build`            | build klienta i Workera do `dist/`                   |
| `npm run lint`             | ESLint                                               |
| `npm run typecheck`        | `tsc` dla klienta, Workera i konfiguracji            |
| `npm run test`             | Vitest (testy API w runtime Workers + logika)        |
| `npm run test:e2e`         | Playwright (świeża baza e2e, widok telefonu 390×844) |
| `npm run db:generate`      | nowa migracja Drizzle ze zmian w `src/db/schema.ts`  |
| `npm run db:migrate:local` | migracje na lokalnej D1                              |

Nigdy nie edytuj istniejących migracji w `drizzle/` — zmiana schematu to zawsze nowa migracja.

### Testy e2e

Przeglądarki Playwrighta nie są pobierane (`npx playwright install` nie jest potrzebne). Wskaż systemowy Chrome:

```bash
PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome npm run test:e2e
```

Bez zmiennej Playwright użyje kanału `chrome`. `npm run test:e2e` najpierw czyści i migruje osobną bazę (`.wrangler/e2e-state`), a serwer e2e startuje na porcie 5174 z testowym `SETUP_CODE` (patrz `playwright.config.ts`). Lokalny stan deweloperski nie jest ruszany.

## Wdrożenie (robi właściciel)

1. `npx wrangler login`
2. `npx wrangler d1 create habit-tracker` i wpisz zwrócone `database_id` do `wrangler.toml`.
3. `npx wrangler d1 migrations apply habit-tracker --remote`
4. Wygeneruj kod konfiguracji i zapisz go jako secret:
   ```bash
   openssl rand -base64 32
   npx wrangler secret put SETUP_CODE
   ```
5. `npm run deploy`
6. Wejdź na adres Workera, `/setup`: podaj `SETUP_CODE`, ustaw hasło i dodaj passkey.
7. Opcjonalnie po konfiguracji: `npx wrangler secret delete SETUP_CODE` (`/api/setup` i tak zwraca 403).

Uwagi:

- Passkey jest związany z domeną (rpID = hostname). Po zmianie domeny (np. z `*.workers.dev` na własną) trzeba dodać klucz od nowa; hasło zadziała zawsze.
- Każda kolejna migracja musi być zastosowana zdalnie (`migrations apply ... --remote`) **przed** wdrożeniem kodu, który jej używa.
- Sekrety tylko przez `wrangler secret` (produkcja) i `.dev.vars` (lokalnie) — nigdy w repo ani `wrangler.toml`.

## Powiadomienia (Web Push)

Wymaga jednorazowej konfiguracji (robi właściciel):

1. Wygeneruj klucze VAPID: `node scripts/generate-vapid.mjs`.
2. Klucz publiczny wpisz do `wrangler.toml` w `[vars]` → `VAPID_PUBLIC_KEY` (nie jest tajny).
3. Klucz prywatny i kontakt zapisz jako sekrety:
   ```bash
   npx wrangler secret put VAPID_PRIVATE_KEY
   npx wrangler secret put VAPID_SUBJECT   # np. mailto:ty@example.com
   ```
   Lokalnie te same wartości w `.dev.vars` (wzór: `.dev.vars.example`).
4. Zastosuj migrację `0005_push` zdalnie **przed** wdrożeniem: `npx wrangler d1 migrations apply habit-tracker --remote`.
5. `npm run deploy` (cron `*/15 * * * *` z `wrangler.toml` zostanie zarejestrowany).
6. Na telefonie: iPhone — dodaj aplikację do ekranu początkowego (Safari → Udostępnij) i otwórz ją stamtąd; następnie Ustawienia → Powiadomienia → „Włącz powiadomienia” → „Wyślij testowe powiadomienie”.

Uwagi: zmiana klucza VAPID unieważnia istniejące subskrypcje (trzeba włączyć powiadomienia ponownie). Godziny powiadomień są w czasie Warszawy; przypomnienia nawyków używają `reminder_time` nawyku. Cron odpala się co 15 minut, więc powiadomienie może przyjść do 15 minut po wybranej godzinie. Ikony PWA odtworzysz poleceniem `node scripts/generate-icons.mjs`.

## Bezpieczeństwo (skrót)

- Hasło: PBKDF2-SHA256, 50 000 iteracji (kompromis względem limitu 10 ms CPU; OWASP zaleca 600 000 — rekompensują min. 12 znaków, blokada po 5 błędach / 15 min i passkey).
- Logowanie hasłem: blokada po 5 złych próbach w 15 minut trwa 15 minut i jest **globalna** (jedno konto, jeden licznik) — ktoś obcy może więc na 15 minut zablokować logowanie hasłem. Logowanie kluczem dostępu (passkey) nie podlega blokadzie i działa wtedy dalej. Licznik jest liczony atomowo w SQL (tabela `throttle`), więc równoległe żądania go nie obejdą.
- Limity żądań: body do 16 KB (413), maks. 20 aktywnych wyzwań logowania (429).
- Sesja: losowy token w ciasteczku `ht_session` (`HttpOnly; SameSite=Lax; Secure` na https), w D1 tylko sha256 tokenu; ważność 1 rok, przedłużana najwyżej raz na dobę.
- Wszystkie endpointy poza `/api/setup`, `/api/setup/status`, `/api/auth/login`, `/api/auth/login/options` i `/api/calendar.ics` wymagają sesji.

## Znane ograniczenia

- `.npmrc` ustawia `legacy-peer-deps=true`. Bez tego `npm install` / `npm ci` (npm 10.9) kończy się błędem wewnętrznym Arborista przy rozwiązywaniu peer dependencies (vitest / vite / @types/node). Nie udało się wskazać konkretnego konfliktu do nadpisania przez `overrides`; do ponownej próby po aktualizacji npm lub zależności.

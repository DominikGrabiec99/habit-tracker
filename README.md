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

## Pierwsze wdrożenie

Robi właściciel, jednorazowo, z własnego komputera (agenci niczego nie wdrażają). Kolejność ma znaczenie — migracje i sekrety muszą istnieć **przed** pierwszym `deploy`.

1. `npx wrangler login`
2. `npx wrangler d1 create habit-tracker` i wpisz zwrócone `database_id` do `wrangler.toml` (sekcja `[[d1_databases]]`).
3. Wygeneruj klucze VAPID lokalnie: `node scripts/generate-vapid.mjs` (klucz prywatny zachowaj tylko do kroku 5; nie zapisuj go w repo).
4. Do `wrangler.toml` w `[vars]` wpisz (to nie są sekrety):
   - `VAPID_PUBLIC_KEY` — klucz **publiczny** z kroku 3,
   - `PUBLIC_ORIGIN` — adres, pod którym aplikacja będzie dostępna, z `https://` i bez końcowego `/` (np. `https://habit-tracker.<twoja-subdomena>.workers.dev` albo własna domena). Z niego powstaje `rpID`/origin WebAuthn (passkey) i link `.ics`. Puste = fallback na adres żądania tylko dla `localhost`; na produkcji bez tej zmiennej logowanie kluczem i link `.ics` zwrócą 500 (logowanie hasłem działa).
5. `npx wrangler d1 migrations apply habit-tracker --remote`
6. Ustaw sekrety (każde polecenie zapyta o wartość):
   ```bash
   node -e "console.log(require('crypto').randomBytes(12).toString('hex'))"   # wartość dla SETUP_CODE (działa też w PowerShellu) — zapisz ją, wpiszesz ją w kroku 9
   npx wrangler secret put SETUP_CODE
   npx wrangler secret put VAPID_PRIVATE_KEY
   npx wrangler secret put VAPID_SUBJECT   # np. mailto:ty@example.com
   ```
7. `npm run deploy` (rejestruje też cron `*/15 * * * *` z `wrangler.toml`).
8. Na iPhonie otwórz adres Workera w Safari → Udostępnij → „Dodaj do ekranu początkowego” i od teraz uruchamiaj aplikację z ikony (powiadomienia push na iPhonie działają tylko w zainstalowanej PWA).
9. W aplikacji z ikony zrobi się `/setup`: podaj `SETUP_CODE`, ustaw hasło (min. 12 znaków) i zgódź się na Face ID (klucz dostępu).
10. Ustawienia → Powiadomienia → „Włącz powiadomienia” (zgoda systemowa) → „Wyślij testowe powiadomienie”.
11. Opcjonalnie: `npx wrangler secret delete SETUP_CODE` (`/api/setup` i tak zwraca 403). Kopię zapasową pobierzesz w Ustawieniach → „Eksport danych”.

Uwagi:

- Passkey jest związany z domeną (rpID = hostname z `PUBLIC_ORIGIN`, nie z nagłówka `Host`). Po zmianie domeny (zmień też `PUBLIC_ORIGIN` i wdróż ponownie; np. z `*.workers.dev` na własną) trzeba dodać klucz od nowa; hasło zadziała zawsze.
- Każda kolejna migracja musi być zastosowana zdalnie (`migrations apply ... --remote`) **przed** wdrożeniem kodu, który jej używa.
- Sekrety tylko przez `wrangler secret` (produkcja) i `.dev.vars` (lokalnie) — nigdy w repo ani `wrangler.toml`.

## Automatyczne wdrożenie (GitHub Actions)

Po pierwszym wdrożeniu każde wgranie do `main` (merge PR) samo wdraża aplikację: `.github/workflows/deploy.yml` uruchamia lint, typecheck i testy, potem migracje D1 (`--remote`) i `npm run deploy`. Gdy testy nie przejdą, nic nie jest wdrażane. Ręcznie: GitHub → Actions → Deploy → „Run workflow”.

Konfiguracja jednorazowa:

1. **Token Cloudflare:** dash.cloudflare.com → My Profile → API Tokens → Create Token → szablon „Edit Cloudflare Workers” → dodaj uprawnienie **Account → D1 → Edit** → Create. Skopiuj token (pokazuje się raz).
2. **Account ID:** dash.cloudflare.com → Workers & Pages → prawa kolumna „Account ID”.
3. GitHub → repo → Settings → Secrets and variables → Actions:
   - zakładka **Secrets** → New repository secret: `CLOUDFLARE_API_TOKEN` (z kroku 1), `CLOUDFLARE_ACCOUNT_ID` (z kroku 2),
   - zakładka **Variables** → New repository variable: `D1_DATABASE_ID` (to samo co lokalnie w `wrangler.toml`), `PUBLIC_ORIGIN` (np. `https://habit-tracker.<subdomena>.workers.dev`), `VAPID_PUBLIC_KEY` (klucz publiczny).

W repo `wrangler.toml` zostaje z placeholderami — workflow podmienia je (`scripts/ci-wrangler-config.mjs`) tylko na czas wdrożenia. Sekrety Workera (`SETUP_CODE`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) zostają w Cloudflare i nie trafiają do GitHuba.

## Powiadomienia (Web Push)

Konfiguracja kluczy VAPID jest częścią „Pierwszego wdrożenia” (kroki 3–4, 6, 10).

Uwagi: zmiana klucza VAPID unieważnia istniejące subskrypcje (trzeba włączyć powiadomienia ponownie). Godziny powiadomień są w czasie Warszawy; przypomnienia nawyków używają `reminder_time` nawyku. Cron odpala się co 15 minut, więc powiadomienie może przyjść do 15 minut po wybranej godzinie. Ikony PWA odtworzysz poleceniem `node scripts/generate-icons.mjs`.

## Bezpieczeństwo (skrót)

- Hasło: PBKDF2-SHA256, 50 000 iteracji (kompromis względem limitu 10 ms CPU; OWASP zaleca 600 000 — rekompensują min. 12 znaków, blokada po 5 błędach / 15 min i passkey).
- Logowanie hasłem i zmiana hasła: blokada po 5 złych próbach w 15 minut trwa 15 minut i jest liczona **per adres IP** (`CF-Connecting-IP`; lokalnie jeden wspólny klucz `local`) — obcy z innego adresu nie zablokuje właściciela. W trakcie blokady nic nie jest zapisywane do tabeli `throttle`. Kod konfiguracji (`/api/setup`) ma jeden licznik globalny. Logowanie kluczem dostępu (passkey) nie podlega blokadzie. Licznik jest liczony atomowo w SQL (tabela `throttle`), więc równoległe żądania go nie obejdą.
- Limity żądań: body do 16 KB (413, także dla żądań bez `Content-Length`), maks. 20 aktywnych wyzwań logowania **na adres IP** (429).
- Sesja: losowy token w ciasteczku `__Host-ht_session` (`HttpOnly; SameSite=Lax; Secure; Path=/`, bez `Domain`) na https i na `http://localhost` (Chromium traktuje localhost jako bezpieczny kontekst — sprawdzone w e2e); po zwykłym http na innym hoście (np. IP w sieci lokalnej) zwykłe `ht_session` bez `Secure`. Wprowadzenie prefiksu wylogowało wszystkie urządzenia jednorazowo (stare ciasteczko `ht_session` jest ignorowane i czyszczone przy wylogowaniu), w D1 tylko sha256 tokenu; ważność 1 rok, przedłużana najwyżej raz na dobę.
- Wszystkie endpointy poza `/api/setup`, `/api/setup/status`, `/api/auth/login`, `/api/auth/login/options` i `/api/calendar.ics` wymagają sesji.

## Znane ograniczenia

- Brak. (Dawniej `.npmrc` z `legacy-peer-deps=true` obchodził błąd Arborista; na npm 10.9.9 `npm install` i `npm ci` działają bez niego — plik usunięto w etapie 8. Gdyby błąd wrócił na innej wersji npm, przywróć `legacy-peer-deps=true` w `.npmrc`.)

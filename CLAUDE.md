# Habit Tracker — CLAUDE.md

Osobista aplikacja PWA dla jednej osoby: nawyki, zadania z kalendarzem, cele (miesiąc → tydzień → dzień), plan dnia, przegląd tygodnia, dziennik, projekty, statystyki, powiadomienia push. Całość działa na **darmowym planie Cloudflare**.

Szczegółowy plan, model danych, API i etapy: `docs/PLAN.md`. Czytaj go przed każdą nową funkcjonalnością. Makiety ekranów: canvas „Habit Tracker — makiety” (link w `docs/PLAN.md`). Przy rozbieżności między kodem a makietą pytaj, zanim zmienisz UI.

## Stack

- React + Vite + TypeScript (strict), TanStack Router (file-based), TanStack Query, Zustand (tylko stan UI), Tailwind
- UI: shadcn/ui na Radix (pakiet `radix-ui`), `class-variance-authority` + `clsx` + `tailwind-merge` (helper `cn()` w `src/client/lib/utils.ts`), `tw-animate-css`, ikony `lucide-react`, toasty `sonner`
- PWA: `vite-plugin-pwa` (manifest, service worker, offline)
- API: Hono na Cloudflare Workers, wszystkie ścieżki pod `/api/*`
- Baza: Cloudflare D1 (SQLite) + Drizzle ORM, migracje w `drizzle/`
- Walidacja: Zod (współdzielone schematy klient/serwer w `src/shared`)
- Auth: własne — hasło (hash w D1) + passkey (WebAuthn), ciasteczko sesji `httpOnly` na 1 rok z przedłużaniem
- Push: Web Push (VAPID), wysyłany z handlera `scheduled` tego samego Workera
- Testy: Vitest (unit, API), Playwright (e2e, widok telefonu 390×844)

Jeden Worker robi wszystko: serwuje statyczne pliki SPA, obsługuje `/api/*` i crony. Nie dodawaj drugiego Workera, SSR ani Next.js.

## Komendy

```bash
npm run dev               # vite + wrangler dev (lokalna D1)
npm run lint              # eslint
npm run typecheck         # tsc --noEmit
npm run test              # vitest
npm run test:e2e          # playwright (uruchamia dev server)
npm run build
npm run db:generate       # drizzle-kit generate (nowa migracja ze schema.ts)
npm run db:migrate:local  # migracje na lokalną D1
```

Zadanie jest skończone dopiero, gdy `lint`, `typecheck` i `test` przechodzą (a przy zmianach UI także `test:e2e`).

## Struktura

```
src/
  client/
    routes/                # TanStack Router: setup, login, today, calendar, habits, goals, review, stats, journal, projects, settings
    features/
      auth/                # setup, login, passkey, sesje
      habits/              # lista, odhaczanie, serie, heatmapa
      tasks/               # zadania, podzadania, powtarzanie, przenoszenie
      goals/               # hierarchia celów, postęp
      today/               # ekran Dziś, Top 3, podsumowanie dnia
      calendar/            # widoki dzień/tydzień/miesiąc
      journal/ review/ stats/ projects/ settings/
    components/
      atoms/               # Button, Input, Label, Checkbox, Badge, Skeleton, Progress, Icon
      molecules/           # FormField, PasswordInput, Card, Tabs
      organisms/           # BottomNav, ScreenHeader, EmptyState, ErrorState, FullScreenLoader, Dialog, AlertDialog, Sheet, Toaster
    lib/                   # api client, query keys, date.ts
    styles/tokens.css
  server/
    index.ts               # entry: fetch + scheduled
    routes/                # jeden plik na moduł (auth.ts, habits.ts, tasks.ts, ...)
    middleware/            # session, errors
    cron/                  # reminders.ts, daily.ts, weekly.ts
    push/                  # web push + VAPID
  db/
    schema.ts              # Drizzle schema — jedyne źródło prawdy o tabelach
    queries/
  shared/                  # schematy Zod i typy wspólne dla client i server
drizzle/                   # migracje SQL
tests/e2e/                 # Playwright
wrangler.toml
```

## Zasady kodu

- Zanim napiszesz nowy helper, hook albo komponent, przeszukaj `src/client/lib`, `src/client/features/*`, `src/client/components/{atoms,molecules,organisms}`, `src/server` i `src/shared`. Reużywaj, nie duplikuj.
- Logika domenowa w `features/<obszar>` (klient) i `server/routes` + `db/queries` (serwer); `routes/` klienta tylko składa widoki.
- Dane z serwera wyłącznie przez TanStack Query (bez kopiowania do Zustand). Odhaczanie nawyków i zadań: optimistic update z wycofaniem przy błędzie.
- Każde wejście API walidowane schematem Zod z `src/shared`; te same schematy na kliencie.
- Odpowiedzi błędów API: `{ error: { code: string, message: string, field?: string } }`; `message` po polsku.
- Daty: dzień jako tekst `YYYY-MM-DD` w strefie **Europe/Warsaw**, znaczniki czasu jako ISO w UTC. Wszystkie przeliczenia w `lib/date.ts` (i jego odpowiedniku na serwerze).
- Bez `any`. Typy z Drizzle (`InferSelectModel`) i z Zod (`z.infer`).
- Teksty UI po polsku, kod i nazwy po angielsku.
- Bez nowych zależności bez uzasadnienia; każda biblioteka serwerowa musi działać w runtime Workers.

## Komponenty UI i ikony

- **Ikony tylko z `lucide-react`** (przez atom `Icon`: `aria-hidden` dla dekoracyjnych, `strokeWidth` 2). Bez ręcznych SVG, chyba że lucide nie ma potrzebnej ikony.
- **Komponenty bazowe w stylu shadcn/ui na Radix**, stylowane przez tokeny (zmienne shadcn zmapowane w `tokens.css`) i `cn()`. Kolor marki to `primary`; `accent` w shadcn to subtelne tło.
- **Przed napisaniem komponentu** sprawdź, czy shadcn ma odpowiednik i czy nie istnieje już w `src/client/components/` (Grep/Glob). Reużywaj.
- CLI `shadcn` (`components.json` jest skonfigurowany) może nie działać w środowisku bez dostępu do `ui.shadcn.com` — wtedy przenieś komponent ręcznie (kod z dokumentacji/GitHub), dopasuj importy do aliasów i umieść w odpowiedniej warstwie. CLI zapisuje do `atoms/`; molecules i organisms przenoś ręcznie.
- **Warstwy i kierunek zależności** (egzekwowane regułą ESLint `no-restricted-imports` w `eslint.config.js`):
  - `components/atoms` — importują tylko `lib/` i inne atoms,
  - `components/molecules` — mogą atoms,
  - `components/organisms` — mogą atoms i molecules,
  - `features/<obszar>` — mogą wszystko z `components/`; `components/` nigdy nie importuje `features/` ani `routes/`,
  - `routes/` — tylko składają widoki z `features/` i `components/`.
- **Gdzie trafia komponent:** atom = pojedynczy element bez zależności od innych komponentów (Button, Input, Badge); molecule = kilka atomów w jednej małej całości, bez wiedzy o domenie (FormField = Label + Input + błąd, PasswordInput, Card); organism = większy, samodzielny blok UI bez logiki domenowej (BottomNav, EmptyState, AlertDialog, Sheet); feature = wszystko, co zna domenę lub dane (np. `features/navigation/AppBottomNav` łączy organizm BottomNav z listą pozycji, `features/auth/LogoutSection` składa AlertDialog z mutacją wylogowania).
- Toasty: `import { toast } from 'sonner'`; `<Toaster />` (organizm) jest zamontowany w `routes/__root.tsx`.

## Limity Cloudflare (darmowy plan) — pilnuj ich

- **10 ms CPU na wywołanie Workera.** Agregaty, serie i statystyki licz w SQL, nie w pętlach JS.
- **D1: dzienne limity odczytów i zapisów wierszy.** Zawsze `WHERE` na kolumnach z indeksem, nigdy `SELECT *` na całej tabeli, paginacja list.
- **Do 50 zapytań do D1 na wywołanie.** Ekran „Dziś” pobieraj jednym endpointem `/api/today`, używaj `db.batch()`.
- Crony działają w UTC — przeliczaj na Europe/Warsaw (zmiana czasu).

## Auth — zasady bezpieczeństwa

- Konto zakładane raz: ekran „Konfiguracja” działa tylko, gdy w bazie nie ma hasła, i wymaga `SETUP_CODE` (secret). Potem `/api/setup` zawsze zwraca 403.
- Hasło hashowane PBKDF2 (Web Crypto), nigdy w logach ani odpowiedziach.
- Sesja: losowy token w ciasteczku `httpOnly; Secure; SameSite=Lax`, w D1 tylko hash tokenu. `expires_at` przedłużany o rok, najwyżej raz na dobę (oszczędność zapisów).
- Każdy endpoint poza `/api/setup*`, `/api/auth/login` i `/api/calendar.ics` wymaga sesji (middleware).
- Link `.ics` chroniony długim losowym tokenem z tabeli `settings`.
- Sekrety tylko przez `wrangler secret` / `.dev.vars`, nigdy w repo ani w `wrangler.toml`.

## UX — obowiązkowe

Każdy widok i każda akcja asynchroniczna ma stany loading, empty, error (z „Spróbuj ponownie”) i success. Checklist: skill `ux-states`.

- Mobile first: 390 px, potem desktop. Cele dotyku min. 44 px.
- Prawdziwe `<button>`, `<a>`, `<label>`; `aria-label` na przyciskach z samą ikoną; kontrast tekstu min. 4.5:1.
- Odhaczenie nawyku = jedno dotknięcie, natychmiastowa reakcja (optimistic update).
- Aplikacja musi działać offline w trybie odczytu (dane z cache TanStack Query + service worker).

## Design tokens (z makiet)

- Tło `#F6F5F1`, powierzchnia `#FFFFFF`, ramki `#D9D6CE`, linie `#EEECE6`, tekst `#17181A`, tekst drugorzędny `#5C5F63`
- Akcent `#2F6B4F` (ciemny `#1F4A36`, jasny `#E6EFE9`), niebieski pomocniczy `#3B7FB5`, ostrzeżenie `#B54708` na `#FDEBD9`
- Fonty: Inter (UI), Space Grotesk (nagłówki ekranów)
- Promienie: 12 / 14 / 16 px; główne przyciski 52 px wysokości

## Testy

- Każdy endpoint: test Vitest (szczęśliwa ścieżka + błąd walidacji + brak sesji).
- Każdy etap: Playwright na 390×844 dla ścieżek z tego etapu + zrzuty ekranu do porównania z makietami.
- Passkey w e2e: wirtualny autentykator WebAuthn w Chromium.
- Push: podstawiona usługa push; sprawdzamy subskrypcję i to, że cron wysyła żądanie.
- Testy tylko lokalnie na `wrangler dev` z lokalną D1.

## Workflow agentów

1. Nowa funkcjonalność lub etap z `docs/PLAN.md`: skill `new-feature` → `planner` → `implementer` → `test-writer` → `code-reviewer`.
2. Jeśli `code-reviewer` zwróci `CHANGES_REQUESTED` albo testy nie przechodzą, przekaż uwagi do `implementer` i powtórz. Maksymalnie 3 iteracje, potem zatrzymaj się i opisz problem użytkownikowi.
3. Drobne poprawki (literówka, jeden plik, bez logiki) rób bez agentów.
4. Każdy etap na gałęzi `stage-N-nazwa`. Po zakończeniu zaznacz checkboxy w `docs/PLAN.md`.

## Czego nie robić

- Nie uruchamiaj `wrangler deploy`, migracji na zdalnej bazie (`--remote`) ani nie zmieniaj secretów bez wyraźnej prośby.
- `git push` tylko na gałęzie `stage-*` i `feat/*`, potem PR. Nigdy push do `main` ani `--force` — merge robi właściciel.
- Nie czytaj ani nie commituj `.dev.vars` / `.env*`.
- Nie edytuj starych migracji — zmiana schematu to zawsze nowa migracja.
- Nie dodawaj rejestracji ani wielu użytkowników: aplikacja ma jedno konto.

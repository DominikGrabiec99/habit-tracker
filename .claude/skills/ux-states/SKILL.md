---
name: ux-states
description: Checklist stanów UX dla każdego widoku i akcji w Habit Trackerze. Używaj przy implementacji i review każdego ekranu, formularza lub akcji asynchronicznej.
---

# UX states — checklist

## Każdy widok z danymi
- [ ] **Loading**: skeleton w kształcie docelowej treści (karty nawyków, wiersze zadań, siatka kalendarza), nie sam spinner.
- [ ] **Empty**: tekst, co tu będzie, + główna akcja (np. „Nie masz jeszcze nawyków” + „Dodaj pierwszy nawyk”).
- [ ] **Error**: zrozumiały komunikat po polsku + „Spróbuj ponownie”. Bez kodów technicznych.
- [ ] **Offline**: dane z cache z informacją „Jesteś offline — pokazuję ostatnio zapisane dane”.
- [ ] **Success / dane**: odświeżenie po powrocie do aplikacji (refetch on focus).

## Odhaczanie (nawyki, zadania, Top 3)
- [ ] Jedno dotknięcie, natychmiastowa zmiana w UI (optimistic update).
- [ ] Przy błędzie: cofnięcie stanu + toast „Nie udało się zapisać, spróbuj ponownie”.
- [ ] Nawyk ilościowy: przycisk „+” z wartością kroku, licznik i pasek postępu aktualizowane od razu.
- [ ] Możliwość cofnięcia odhaczenia tym samym dotknięciem.

## Każda akcja asynchroniczna (przycisk, formularz)
- [ ] Przycisk zablokowany i z informacją podczas wykonywania („Zapisywanie…”).
- [ ] Brak możliwości podwójnego wysłania.
- [ ] Błąd przy polu (walidacja per pole z `field` z API) lub ogólny pod formularzem.
- [ ] Potwierdzenie sukcesu (zmiana stanu w UI, krótki toast).
- [ ] Akcje nieodwracalne (usuń nawyk z historią, wyloguj urządzenie, nowy link .ics) z potwierdzeniem i opisem skutków. Nawyki domyślnie archiwizujemy, nie usuwamy.

## Logowanie i konfiguracja
- [ ] Konfiguracja: walidacja kodu, siły i zgodności haseł przy polach.
- [ ] Passkey: obsługa anulowania przez użytkownika i braku wsparcia w przeglądarce (fallback na hasło).
- [ ] Wygasła sesja: przekierowanie na logowanie z powrotem na ten sam ekran po zalogowaniu.

## Dostępność i dotyk
- [ ] Cele dotyku ≥ 44 px, główne przyciski 52 px.
- [ ] `<button>` / `<a href>` / `<label>`; `aria-label` na przyciskach z samą ikoną; checkboxy jako prawdziwe `<input type="checkbox">` lub `role="checkbox"` z `aria-checked`.
- [ ] Kontrast tekstu ≥ 4.5:1 (także szare podpisy na `#F6F5F1`).
- [ ] Kolor nie jest jedyną informacją (np. kropki na heatmapie i w tygodniu mają też legendę / opis dla czytnika).
- [ ] Fokus widoczny, obsługa klawiatury na desktopie.
- [ ] Działa przy szerokości 360 px i przy powiększonej czcionce systemowej.

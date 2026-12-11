---
name: new-feature
description: Pełny pipeline nowej funkcjonalności lub etapu z docs/PLAN.md (planner → implementer → test-writer → code-reviewer z pętlą poprawek). Użyj, gdy użytkownik wpisze /new-feature <opis lub numer etapu>.
---

# New feature pipeline

Wejście: opis funkcjonalności albo numer etapu z `docs/PLAN.md` (np. „Etap 2”).

0. **Gałąź**: utwórz gałąź `stage-N-nazwa` (albo `feat/<nazwa>` dla zmian spoza etapów), jeśli jeszcze nie istnieje.
1. **Plan**: wywołaj agenta `planner` z opisem i odpowiednim fragmentem `docs/PLAN.md`. Pokaż plan użytkownikowi w skrócie. Jeśli planner zgłosił pytania, zadaj je i poczekaj na odpowiedź.
2. **Implementacja**: wywołaj `implementer` z pełnym planem.
3. **Testy**: wywołaj `test-writer` z listą zmienionych plików. Jeśli zgłosi błędy aplikacji, przekaż je do `implementer` i wróć do kroku 3.
4. **Review**: wywołaj `code-reviewer`.
   - `APPROVED` → krok 5.
   - `CHANGES_REQUESTED` → przekaż sekcję CRITICAL do `implementer`, potem ponownie krok 3 i 4.
   - Maksymalnie 3 iteracje kroków 3–4. Po trzeciej zatrzymaj się i opisz użytkownikowi, co zostało nierozwiązane.
5. **Zamknięcie**: uruchom `npm run lint && npm run typecheck && npm run test && npm run test:e2e`, zaznacz zrobione checkboxy w `docs/PLAN.md`, podsumuj zmiany w 3–5 punktach, wypisz, co użytkownik musi sprawdzić na telefonie lub zrobić przed deployem (secrety, migracja `--remote`), i zaproponuj treść commita (nie commituj bez prośby).

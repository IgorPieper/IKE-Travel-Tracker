# Wygląd dostępności — przygotowanie wersji 1.5

W Ustawienia → Użytkownik → Wygląd, pod trybem ciemnym, dodano dwa niezależne przełączniki, domyślnie wyłączone:

- **Wysoki kontrast:** mocniejsze obrysy, czytelne pola i przyciski, wyraźny fokus oraz kontrastowe kolory map. Współpracuje z jasnym i ciemnym motywem.
- **Tryb dla osób z zaburzeniami widzenia barw:** wybór deuteranopii, protanopii, tritanopii lub skali szarości. Dopasowuje kolory odwiedzin, planowania, wyróżnień osobistych i wybranych kategorii wyzwań. To alternatywne palety, nie symulacja zaburzeń widzenia.

Wybór jest zapisywany w ustawieniach CSV na urządzeniu. Własne kolory użytkownika pozostają zapisane; wyłączenie trybów przywraca je na mapach. Zmiany dotyczą wyświetlania, nie postępu, zdjęć ani treści importowanych map.

## Weryfikacja

- 185 testów JavaScript i 192 testy Pythona zakończyły się powodzeniem.
- Testy regresji sprawdzają wielokrotne przełączanie palet, przywracanie oryginalnych kolorów warstw, nowe warstwy, zachowanie własnych kolorów i zapis CSV.
- W przeglądarce sprawdzono kolejność kontrolek, każdy wariant palety, zapis po przeładowaniu, rzeczywisty kolor warstwy zaznaczonego kraju oraz brak poziomego przewijania strony przy szerokości 390 px.
- Lokalny axe-core nie wykazał automatycznie potwierdzonych naruszeń w 12 stanach ustawień: oba motywy × cztery profile z wysokim kontrastem oraz osobne próby wysokiego kontrastu i palety bez niego.
- Zrzuty ustawień i mapy sprawdzono wizualnie. Próby wykonano na odrębnych danych testowych.

Skan automatyczny nie potwierdza pełnej zgodności WCAG ani skuteczności palet dla każdej osoby. Nadal obowiązują ręczne testy opisane w [raporcie audytu](audit-2026-12-07.md), w tym próby z Narratorem. Przydatne będą także opinie użytkowników poszczególnych palet.

Przyjęte zasady: [W3C — kontrast](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum) oraz [W3C — użycie koloru](https://www.w3.org/WAI/WCAG20/Understanding/use-of-color.html).

Zmiany pozostają w kodzie roboczym do wersji 1.5. Nie aktualizowano paczek Windows ani GitHuba.

## Poprawki palety interfejsu

Profile widzenia barw obejmują również akcenty interfejsu: przyciski, aktywne zakładki, linki, zaznaczenia checkboxów i fokus. Tritanopia korzysta z różowego akcentu także w wysokim kontraście. Wyłączenie profilu przywraca zwykłe akcenty aktualnego motywu.

W przeglądarce sprawdzono 16 kombinacji czterech profili, dwóch motywów i przełącznika kontrastu. Kontrast tekstu aktywnego przycisku w trybie wysokiego kontrastu wynosi co najmniej 7:1 w tych próbach. Sprawdzono także przywracanie domyślnego akcentu oraz brak prostokątnego tła i ramki własnych pinezek.

# Przygotowany strzał

Wdrożone 2026-10-25. Źródło: Neuroshima 1.5, drukowana s. 180
(strona 181 PDF), reguła dodatkowa „Przygotowany strzał” i „Wypatrywanie”.
Porównanie: Edycja Rok Molocha, drukowana s. 168 (strona 170 PDF).
Użytkownik zatwierdził sektory 45° i 90°.

## Obsługa

1. Broń musi być w dłoni, sprawna, odbezpieczona i załadowana. Token musi
   znajdować się na oglądanej mapie.
2. MG wybiera **Główne → Przygotowany strzał → Przygotuj strzał (MG)**.
   Potwierdza, że postać miała czas się przygotować, wybiera broń i sektor:
   **45° = 2 zamrożone segmenty**, **90° = 1 segment**.
3. Kierunek można wpisać lub wskazać kliknięciem na mapie. Okno zwija się
   na czas wskazywania; Escape anuluje wskazywanie. Podgląd jest lokalny,
   znika po zamknięciu i nie zdradza zasadzki innym graczom. Nie określa
   zasięgu broni. Na karcie pozostaje stan czuwania i przycisk podglądu.
4. Po pojawieniu się celu MG uruchamia reakcję. Postać musi być w rozpoczętej
   walce, ale nie musi mieć swojej kolejki. MG wybiera cel z sektora i ocenia
   widoczność, przeszkody oraz wysokość. Sprawdzany jest środek tokenu.
5. Gdy wcześniej widziany przeciwnik wychyla się z tego samego miejsca,
   MG zaznacza pominięcie ponownego Wypatrywania. W przeciwnym razie wykonuje
   test Wypatrywania z trudnością ustaloną przez MG. Nieudana próba również
   zużywa segment; anulowane okno nie zużywa segmentu.
6. Po wypatrzeniu celu można wybrać strzał zwykły (1 segment, 1k20) albo
   celowany (2 segmenty, 2k20), jeśli pozostał odpowiedni zapas. Możliwe są
   dwa zwykłe strzały z zapasu 2 segmentów, o ile broń nadal jest gotowa.
   Obsługiwany jest również śrut, wraz z istniejącym stożkiem i rozliczeniem
   celów w nim. Samo czuwanie nie daje dodatkowych kości ani premii do PT.
7. **Zakończ reakcję — wróć do walki** zwalnia zwykłą kolejność. Tracker
   podczas reakcji pokazuje komunikat i skrót do karty reagującej postaci.
   Zakończenie jest potrzebne także po wyczerpaniu segmentów.

Ruch lub obrót strzelca, zmiana chwytu, utrata przytomności oraz inna
zadeklarowana akcja przerywają czuwanie. „Pas” pozwala dalej czekać.
W aktywnej reakcji takie zmiany uniemożliwiają kolejne strzały; należy ją
zakończyć. Oddany śrut nadal można dokończyć rozliczać, nawet gdy strzelec
straci przytomność. Nie można porzucić już rozpoczętego rozliczenia obrażeń
śrutu i odzyskać naboju. Anulowanie warunków przed rzutem pozwala wznowić
ten sam strzał bez dodatkowego kosztu.

## Powiadomienia o wejściu do sektora

Od 2026-10-25 przygotowanie ma domyślnie włączone powiadomienia. MG może
je wyłączyć, określić opcjonalny limit odległości w metrach oraz włączyć
uwzględnianie sojuszników. Puste pole odległości oznacza sam sektor kątowy,
bez sztucznego limitu widoczności. Ten limit dotyczy tylko powiadomień,
nie zmienia zasięgu broni ani zasad reakcji.

- Wejście tokenu w sektor powoduje prywatny wpis na czacie oraz komunikat
  ekranowy dla MG i właścicieli czuwającej postaci. Obserwatorzy i inni
  gracze nie są adresatami. Nieobecny właściciel może później odczytać wpis.
- Pomijana jest tylko para tokenów o nastawieniu Przyjaznym, chyba że MG
  zaznaczy powiadamianie również między nimi. Dwa Wrogie tokeny nie są
  automatycznie sojusznikami: nastawienie Foundry nie określa ich frakcji.
  Własne tokeny tego samego aktora są pomijane.
- Powiadomienie nie jest sukcesem Wypatrywania: nie zużywa segmentu ani
  naboju, nie zmienia celu, nie rozpoczyna reakcji i nie wykonuje rzutu.
  Gracz dostaje ogólny sygnał bez nazwy przeciwnika. MG podejmuje decyzję.
- Ukryty token, tajne nastawienie i ściana blokująca widok nie generują
  sygnału dla gracza. MG nadal dostaje informację o wejściu w sektor.
  Ciemność, maskowanie, szczególne zmysły i pozostałe warunki ocenia MG.
- Ruch wewnątrz sektora nie powtarza alarmu. Wyjście i ponowne wejście
  umożliwiają kolejny. Liczy się końcowe położenie środka tokenu, a nie
  cała przeciągnięta trasa ruchu. Ujawnienie ukrytego celu wewnątrz sektora
  może wysłać pierwszy sygnał dla gracza.
- Nowe czuwanie zgłasza także postacie już obecne w sektorze. Samo
  odświeżenie mapy nie powtarza alarmów o obecnych w nim postaciach.
  Obsługiwane są zdarzenia aktualizacji tokenu i ruchu Foundry 14;
  podwójne zdarzenie tego samego ruchu nie dubluje powiadomień.
  Pozycja pochodzi z zapisanego celu ruchu, ponieważ w Foundry 14 pola
  wyświetlanego tokenu podczas tych zdarzeń nadal mogą wskazywać początek
  animacji. Powiadomienie nie czeka na zakończenie animacji.
- Wymagany jest zalogowany MG z otwartą obserwowaną mapą. Przy kilku MG
  wysyła je jeden, wybrany według identyfikatora użytkownika, aby uniknąć
  duplikatów. Starsze zapisane czuwanie bez ustawień ma alerty włączone.

Diagnostyka zapisuje czuwanie, ustawienia alertów, stan reakcji i prawidłowy
powód blokady `preparedReaction`, zamiast mylącego `otherTurn`. Szczegóły
celu reakcji są eksportowane tylko przez MG.
Od 2026-10-27 raport MG zawiera również nastawienie i pozycje tokenów,
przyczynę pominięcia celu lub nieaktywnego czuwania oraz identyfikator MG
odpowiedzialnego za publikację alertów. Raport gracza pomija te dane.

## Decyzje wdrożeniowe i granice

- Podręcznik nie podaje liczbowo czasu przygotowania. MG potwierdza ten czas;
  w trwającej walce wcześniej rozlicza go jako zwykłą akcję z ustalonym
  kosztem. System nie dodaje automatycznej, darmowej akcji przygotowania
  w każdej kolejce gracza.
- Jedna próba Wypatrywania jest rozliczana jako otwarty test za 1 zamrożony
  segment. To przyjęty sposób rozliczania prób, nie dodatkowa tabela PT
  z podręcznika. Przy 90° nowy test może zużyć cały zapas — wtedy strzał
  następuje już w zwykłej kolejności. Wynik testu trafia do czatu MG.
- Reakcja ma osobny zapis i nie przestawia zegara ani nie nadpisuje zwykłej
  akcji postaci. W trwającej rundzie wraca do punktu jej przerwania.
  Punkty strzeleckiej Umiejętności korzystają z puli aktualnej rundy.
- Przygotowanie i rozliczenie obsługuje MG. Kilka czuwających postaci można
  przygotować niezależnie; MG uruchamia ich reakcje kolejno, po jednej.
  Nie ma automatycznego strzelania przy każdym ruchu tokenu.
- Obecnie reakcja obejmuje Wypatrywanie oraz pojedyncze strzały zwykłe lub
  celowane. Nie uruchamia serii, ognia ciągłego, dobywania ani przeładowania
  ze specjalnego budżetu reakcji.
- Wzajemne zaskoczenie i przeciwstawne testy Wypatrywania/Ukrywania MG
  rozstrzyga osobno. Mechanik alternatywnych z dodatku „Ołów” nie włączamy
  automatycznie do zasad 1.5.

## Weryfikacja

Testy obejmują sektory i granice kątowe, budżet, Wypatrywanie, brak darmowego
strzału przy wyczerpaniu segmentów, inną kolejkę, blokady Trackera, anulowanie,
podwójne kliknięcie, uprawnienia, zacięcie, śrut i wznowienie ran bez ponownego
zużycia amunicji. Podgląd przeglądarkowy z lokalnymi bibliotekami Foundry
sprawdza rysunek sektora, wskazywanie kierunku, sprzątanie podglądu, dostęp
do czatu i układ małego okna. Nie zastępuje próby w aktywnym świecie Foundry.

2026-10-27: odtworzono brak alertu w aktywnym Foundry 14. Zdarzenia ruchu
dochodziły do monitora, lecz animowane współrzędne wskazywały starą pozycję.
Po przejściu na zapisane współrzędne docelowe sprawdzono wyjście Urlicha
z sektora i ponowne wejście: pojawił się komunikat ekranowy i prywatny
wpis dla MG. Test automatyczny odtwarza różnicę między pozycją zapisaną
a animowaną; raport zawiera też stan monitora i ostatnie zdarzenie.

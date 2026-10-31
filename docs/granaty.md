# Granaty — podstawka 1.5

Wdrożenie: 2026-10-29. Źródło: podręcznik podstawowy 1.5, drukowane strony
177–178 (czynności), 183 (testowanie akcji), 186–187 (granaty). Nie włączamy
zmienionej mechaniki z dodatku „Ołów”.

## Obsługa

Po aktualizacji uruchom ponownie Foundry/świat, aby wczytał nowy typ Itemu
`grenade` z manifestu. Na karcie postaci: Ekwipunek → Dodaj granat. Wybierz
zaczepny lub obronny, liczbę sztuk i parametry. Dopiero „Dodaj do postaci”
zapisuje przedmiot. Granaty wliczają się do masy ekwipunku.

Na zakładce Główne panel „Granaty — co dalej?” pojawia się po dodaniu granatu
do ekwipunku, a znika po usunięciu ostatniej pozycji granatu. Rozpoznaje też
wcześniej dodane „Granat zaczepny” i „Granat obronny” z kompendium amunicji
(kody AMMO_GR_ZACZEPNY i AMMO_GR_OBRONNY), bez ponownego dodawania i bez
zmiany ich ilości. Własne pozycje amunicji/ekwipunku bez kodu źródłowego są
rozpoznawane po tych dwóch dokładnych nazwach. Granaty dymne, gazowe i naboje
do granatników nie korzystają z tej mechaniki. Panel prowadzi przez:

1. Dobądź do wolnej dłoni: 2 segmenty.
2. Wyciągnij zawleczkę: 1 segment.
3. Wskaż punkt na mapie i rzuć: 2 segmenty, test Rzucania 1k20 na końcu.

Przygotowanie działa także poza walką, ale test rzutu wymaga rozpoczętej
walki i tokenu. Akcji nie można skrócić; przerwanie nie wykonuje jej skutku.
Wyjęta zawleczka pozostaje wyjęta po przerwaniu rzutu. Osoba nieprzytomna
nie rozpoczyna akcji. Dobyty granat jest częścią podanej liczby sztuk.
Rzut zabiera dokładnie jedną sztukę i zwalnia dłoń; porażka również zużywa
granat. Naturalna 20 oznacza chybienie, nigdy zacięcie.

Rzucanie współdzieli pulę Umiejętności walki. Trudność uwzględnia odległość,
Budowę, rany, pancerz, efekty i dodatkowy modyfikator. Do 10 m odległość
daje 0%; powyżej 10 m cała odległość ×3%. Budowa 12–14/15–16/>16 zmniejsza
karę o 10/20/30%. Każde PP daje 1/2/3/... metrów chybienia przy odległości
do 10/20/30/... m. Kierunek i punkt po uwzględnieniu przeszkód wskazuje MG.

## Wybuch

Rzucone granaty pozostają na karcie do rozliczenia, także po odświeżeniu
i zakończeniu walki. MG wybiera „Wybuch / dokończ obrażenia”. Może też
rozliczyć nierzucony, odbezpieczony granat, również u nieprzytomnej postaci.

Podstawka podaje „przeważnie po 6 sekundach”, bez dokładnej reguły
odliczania w segmentach. Dlatego chwilę wybuchu potwierdza MG. System nie
importuje zasady 3 segmentów po rzucie z dodatku. Przed wybuchem MG może
rozliczyć opcjonalny uskok: Trudny test Percepcji, potem test Zręczności
o trudności ustalonej przez MG; używa zwykłych testów na karcie.

Podgląd ma kołowe strefy z podpisami. Okna są niemodalne, zwijane i
przewijane; wskazanie punktu chwilowo zwija dialog. Podgląd jest lokalny
i znika po zamknięciu okna. Dane punktu pozostają zapisane do wznowienia.

- Zaczepny: do 1/2/3/4 m — Krytyczna/Ciężka/Lekka/oszołomienie.
- Obronny: do 5/10/15/20 m — te same strefy; dodatkowo do
  5/10/15/20/25/30 m odpowiednio 6/5/4/3/2/1 odłamków.
- Rany stref kumulują się; liczby odłamków nie sumujemy.
- Każda rana otrzymuje osobną lokację i zwykłe rozliczenie bólu,
  pancerza i przytomności. Nieprzytomne postacie otrzymują rany normalnie.
- Oszołomienie daje jeden modyfikator +30% do testów. Przeciętny test
  Budowy na początku tury usuwa je przy sukcesie; postać nadal leży.

MG zatwierdza listę według środków tokenów: obejmuje również rzucającego,
sojuszników i ukrytych. Wiele połączonych tokenów tego samego Actora
liczymy raz, według najbliższego. Ściany i wysokości nie wykluczają
automatycznie postaci. MG może wykluczyć cel, wyłączyć rany stref,
zmniejszyć liczbę odłamków, uwzględnić leżenie i wybrać ochronę pancerza.
Testy i podsumowania ukrytych celów trafiają tylko do MG.

Formularz od razu wypełnia liczbę ran krytycznych, ciężkich i lekkich oraz
odłamków dla każdej postaci. MG może poprawić te wartości przed kliknięciem
„Zastosuj wyliczone skutki”. Następują rzuty siły odłamków i lokacji,
rozliczenie założonego pancerza, testy bólu i zapis ran na kartach.
Domyślnie wybrana jest zwykła redukcja pancerza i przebicie 0.
Końcowy komunikat podaje liczbę poszkodowanych, nałożonych ran, trafień
zatrzymanych przez pancerz i oszołomień. Zamknięcie okna testu bólu przerywa
rozliczanie z informacją, że trzeba je dokończyć na karcie rzucającego.

## Niejednoznaczności pozostawione MG

- Wynik 5 odłamka jest w dwóch przedziałach tabeli. Osobne okno prosi
  o wybór Ciężkiej albo Lekkiej rany; nie stosujemy niezatwierdzonej erraty.
- Dla leżącego tabela podaje połowę odłamków, opis proponuje o 3 mniej.
  Domyślnie stosowana jest połowa zaokrąglona w górę. Formularz jawnie
  opisuje to jako umowną propozycję (podstawka nie podaje zaokrąglania).
  MG może wpisać inny wynik, także wariant opisowy/ochronę osłony.
- Rzut lokacji 20 nie znajduje się w tabeli 1–19. MG wybiera lokację,
  bez domyślnego trafienia w głowę.
- Naturalna 20 może dać porażkę mimo braku dodatnich PP. Miejsce chybienia
  rozstrzyga wtedy MG na mapie.
- W rozdziale nie podano szczególnego PP ani kategorii redukcji dla
  granatu. Formularz jawnie oddaje je MG (startowo zwykła redukcja, PP 0).

Wyniki kości, zużycie, rany, ból i pancerz zapisujemy etapami. Wznowienie
po zamknięciu okna lub przerwanym zapisie nie powiela zużycia ani ran.
Pełny stan oczekującego wybuchu jest na Actorze rzucającego; nie należy
usuwać tej postaci przed zakończeniem rozliczenia.

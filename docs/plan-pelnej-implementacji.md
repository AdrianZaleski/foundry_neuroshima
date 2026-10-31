# Plan pełnej implementacji systemu Neuroshima

Stan bazowego audytu: 2026-09-06. Aktualizacja priorytetów: 2026-09-10.

Aktualizacja 2026-10-04: podłączono dobycie, przygotowanie, odbezpieczenie,
przeładowanie i dłonie do akcji segmentowych oraz warunków oddania strzału.
Czas przeładowania z katalogu oznacza segmenty, również ponad jedną rundę.
Zakres i ograniczenia: [obsługa broni](obsluga-broni.md).

## Aktualne priorytety — 2026-09-10

Dalsza automatyzacja pojedynczych cech została odłożona decyzją użytkownika.
Aktualny stan i lista pozostałych prac są w
[cechy-stan-i-pozostale-prace.md](cechy-stan-i-pozostale-prace.md).
Ten zapis uaktualnia starsze opisy braków dotyczących cech poniżej.

Zatwierdzony następny etap: rozwój postaci za PD — koszt zakupu,
Specjalizacja, odjęcie punktów i historia zmian. Przed wdrożeniem ustalić
jednoznaczne źródło tabel kosztów. Przygotowano niezależny mechanizm wyceny
i wspólnego zapisu poziomu, salda oraz historii, z testami na cenach
testowych. Nie podłączono go jeszcze do karty ani modelu danych; czeka na
potwierdzoną tabelę kosztów i zasady wyznaczania kupowanego poziomu.
Kolejne kandydatury: pierwsza pomoc i leczenie ran, następnie
podstawowy przebieg walki wręcz. Pełne strzelanie i przygotowanie wydania
pozostają w planie.

## Cel

Celem jest doprowadzenie systemu Foundry do stanu, w którym karta postaci,
przedmioty i Combat Tracker obsługują zasady Neuroshimy 1.5 bez konieczności
ręcznego przepisywania wyników między kartami. Referencyjna karta Roll20 służy
do porównania zakresu karty, a arkusz Google Sheets `Bronie prototyp` jest
źródłem danych katalogowych. Zasady podręcznika i zatwierdzone ustalenia
projektowe mają pierwszeństwo przed niepełnym albo sprzecznym wpisem w arkuszu.

Rozszerzenia pochodzące z dodatków, na przykład Szczęście z `Ołowiu` oraz
umiejętności z `Piratów`, nie powinny być automatycznie dodawane do bazowej
karty Neuroshimy 1.5. Należy przygotować je jako opcjonalną zawartość.

## Stan obecny

### Karta i testy

- Dostępnych jest pięć podstawowych Współczynników oraz komplet 54 stałych
  Umiejętności Neuroshimy 1.5.
- Postać posiada sześć własnych dziedzin Wiedzy ogólnej i trzy własne
  Umiejętności z wybieranym Współczynnikiem.
- Działają testy zamknięte i otwarte 3k20, Suwak, naturalne `1` i `20`, kary
  procentowe oraz wybór uwzględniania ran i pancerza.
- Wybrana Specjalizacja oznacza należące do niej Umiejętności na karcie.
- Pochodzenia, profesje, specjalizacje, sztuczki i cechy są dostępne w
  Compendiach i mogą należeć do Aktora.

### Zdrowie

- Rany są osobnymi Itemami z rodzajem, lokacją, karą i wartością obrażeń.
- Działa test Odporności na ból oraz utworzenie rany na podstawie wyniku.
- Choroby posiadają etapy, a leki liczbę dawek i powiązanie z chorobą.
- Użycie dawki zmniejsza jej liczbę, ale efekt leku pozostaje opisowy.

### Walka i wyposażenie

- Działa Inicjatywa, trzy segmenty rundy oraz deklarowanie akcji trwających
  od jednego do trzech segmentów.
- Działa strzał pojedynczy, celowanie, wybór celu, lokacja trafienia,
  obrażenia, PP, pancerz, zużycie amunicji i zacięcia.
- Działa usuwanie lekkich, poważnych i krytycznych zacięć w zakresie już
  zatwierdzonych zasad.
- Pancerze chronią osobne lokacje, mają Redukcję, Wytrzymałość, wyjątki dla
  rodzaju obrażeń i automatycznie naliczane kary.

### Dane katalogowe

Aktualne katalogi zawierają:

- 232 bronie dystansowe,
- 48 rodzajów amunicji,
- 17 kompletnych broni ręcznych,
- 7 przykładowych pancerzy,
- 329 sztuczek i 143 cechy,
- 13 pochodzeń, 30 profesji i 4 specjalizacje,
- 21 chorób i 39 leków.

Liczba rekordów zgadza się z aktualnym arkuszem dla dotychczas importowanych
zakładek. Arkusz został jednak zmodyfikowany 2026-09-02, już po raportach
importu z 2026-08-31, dlatego przed wydaniem należy ponownie porównać zawartość
rekordów, a nie tylko ich liczbę.

## Brakujące elementy

### 1. Wspólny mechanizm efektów i modyfikatorów

To jest fundament dla dalszej automatyzacji. System przechowuje wiele kodów
efektów jako tekst, lecz ich jeszcze nie wykonuje.

Zrealizowany fundament:

- Actor przechowuje listę efektów z nazwą źródła, zakresem, wartością,
  stanem włączenia i opcjonalnym terminem wygaśnięcia,
- efekt może zmieniać wartość Współczynnika, poziom Umiejętności albo
  procentową trudność wszystkich testów,
- karta pozwala dodawać, edytować, wyłączać i usuwać efekty,
- każdy Współczynnik posiada zapisany modyfikator ręczny,
- zwykłe testy, Inicjatywa, Odporność na ból i strzał uwzględniają aktywne
  efekty oraz pokazują ich źródła,
- efekty procentowe można pominąć w oknie konkretnego rzutu; premie do
  wartości wyłącza się na karcie postaci,
- wygasły efekt pozostaje w historii, ale przestaje działać mechanicznie.

Do dodania:

- automatyczne tworzenie modyfikatorów z ran, pancerza, chorób, leków,
  sztuczek, cech, amunicji i dodatków do broni,
- interpretacja kolejnych kodów z zakładki `EFFECT` dotyczących broni,
  amunicji, zacięć i stanów specjalnych,
- bezpieczne pozostawienie nieznanego kodu jako opisu zamiast zgadywania jego
  działania.

Arkusz zawiera 86 wpisów `EFFECT`, między innymi modyfikatory Współczynników,
Umiejętności, zasięgu, PP, celności, niezawodności, efekty czasowe, śmierć,
gaz łzawiący i ignorowanie części kar z ran.

Pełne 86 definicji jest już importowane do Kompendium `Neuroshima: Efekty`.
Automatyzacja obejmuje 59 jednoznacznych definicji: pięć Współczynników i 54
konkretne Umiejętności. Pozostałych 27 wpisów zachowuje opis źródłowy i status
opisowy do czasu wdrożenia wymaganej mechaniki.

### 2. Pełna mechanika strzelania

Do dodania:

- automatyczna kara za dystans według klasy broni z zakładki `WEAPON` —
  zrealizowane dla standardowego strzału pojedynczego,
- modyfikatory za ruch strzelca i celu, postawę, widoczność, rozmiar celu
  oraz osłonę — formularz warunków wdrożony; widoczność i nietypowy rozmiar
  ustala MG, pozostałe wartości z tabeli podręcznika; wybór lokacji działa
  także przy pancerzu i zapisie rany (`warunki-strzalu.md`),
- kontrola, czy broń rzeczywiście obsługuje wybrany rodzaj ataku,
- przypisanie właściwej Umiejętności do klasy broni,
- wymagana Budowa i konsekwencje niespełnienia wymagania,
- szybkostrzelność, czas przeładowania, dobywanie i przygotowanie broni,
- seria krótka, seria długa i ogień ciągły — wdrożone dla jednego celu
  (2026-10-06); koszt, amunicja, jeden rzut, trafienia i rany segmentami:
  [opis obsługi](serie-i-ogien-ciagly.md),
- korygowanie i przenoszenie ognia — wdrożone 2026-10-10 jako reguła
  dodatkowa długiej serii i ognia ciągłego; plan kilku celów w segmencie,
  3 pociski za 1 PP, limit korekty, warunki nowego celu i podgląd przed
  zatwierdzeniem ([obsługa i interpretacje](serie-i-ogien-ciagly.md)),
- seria trzystrzałowa — wdrożona 2026-10-10 dla oznaczenia B: 1 segment,
  do 3 pocisków, wspólne rozliczenie trafień i obrażeń serii,
- strzał śrutem — wdrożony 2026-10-11: progi 2/5/10/20 m, draśnięcia
  według PS, osobne lokacje i pancerz, PP 0, wznowienie rozliczenia bez
  ponownego zużycia naboju; stożek na mapie 60° (regulowany), strefy
  2/5/10/20 m, kierunek i lista postaci w obszarze; od 2026-10-12
  rozliczenie wszystkich postaci w stożku (wspólny test i PS, osobne
  dystanse, pancerze i rany), wykluczenia MG i zwijane okna
  ([obsługa i granice](strzal-srutem.md)),
- strzał wieloma spustami — odłożony do potwierdzenia zasad w podręczniku,
- strzał z biodra — wdrożony 2026-10-16: dobycie i strzał w 2 segmentach,
  +60%, 1k20, tylko schowany pistolet lub rewolwer i wolna dłoń,
- strzał snajperski — wdrożony 2026-10-16: uzgodnione 3 segmenty mierzenia
  + strzał 3k20, także spokojny strzał poza walką; jawna luneta −40%
  ([obsługa i interpretacje](strzaly-specjalne.md)),
- przygotowany strzał — wdrożony 2026-10-25: sektory 45°/2 segmenty
  i 90°/1 segment, kierunek na mapie, czuwanie, Wypatrywanie i reakcja MG
  poza zwykłą kolejką; strzał pojedynczy/celowany, także śrut
  ([obsługa i granice](przygotowany-strzal.md)),
- granaty zaczepne i obronne — wdrożone 2026-10-29 według podstawki:
  czynności 2+1+2 segmenty, test Rzucania, obszar wybuchu, odłamki,
  rany wszystkich zatwierdzonych przez MG postaci i oszołomienie;
  punkt chybienia, osłony i moment wybuchu zatwierdza MG
  ([obsługa i niejednoznaczności](granaty.md)),
- granatniki i pozostała broń miotana,
- inne materiały wybuchowe i ich obszary działania.

Obecnie pole dodatkowego modyfikatora pozwala MG ręcznie uwzględnić część tych
warunków, ale nie zastępuje właściwej mechaniki.

### 3. Broń, amunicja i dodatki

#### Powiązania broń ↔ amunicja — zrealizowane

Dwukierunkowa nawigacja między wpisami w Compendiach została dodana:

- karta broni pokazuje rodzinę amunicji oraz listę wszystkich kompatybilnych
  wariantów amunicji,
- karta amunicji pokazuje listę wszystkich broni używających jej rodziny,
- nazwa na liście jest odnośnikiem otwierającym właściwy Item,
- kilka odmian amunicji może korzystać z tego samego symbolu kompatybilności,
- na karcie broni warto dodatkowo pokazać kompatybilną amunicję posiadaną
  przez Aktora i jej łączną liczbę,
- brak załadowanego Compendium ma dawać czytelną informację, a nie błąd.

Relację wyznaczamy na bieżąco przez porównanie:

`weapon.system.ammunitionCode === ammunition.system.ammunitionSymbol`

Nie zapisujemy list odnośników na stałe w katalogowych plikach JSON. Byłyby
one dublowaniem danych i mogłyby się zdezaktualizować. Listy należy budować z
indeksów Compendiów podczas przygotowania karty Itemu. Dzięki temu relacje
pozostaną prawidłowe także po synchronizacji katalogu albo przeniesieniu danych
z Compendiów świata do docelowych paczek systemowych.

#### Efekty amunicji

- zastosowanie `effectCode` załadowanego wariantu,
- modyfikacje obrażeń, PP, zasięgu, celności i niezawodności,
- czytelna informacja w wyniku strzału, który wariant amunicji został użyty,
- kontrola mieszania różnych wariantów w magazynku,
- późniejsze wsparcie jakości amunicji; zakładka `AMMOQUALITY` jest obecnie
  niekompletna i wymaga uporządkowania przed importem.

#### Dodatki do broni

- osobny typ Itemu lub osadzane dodatki przypisane do konkretnej broni,
- 20 wpisów z zakładki `ADDON`,
- kontrola zgodności dodatku z klasą broni i miejscem montażu,
- działanie celowników, tłumików, dwójnogów, trójnogów, chwytów, bagnetów
  i podwieszanych granatników,
- zasilanie dodatków wymagających baterii,
- działania przygotowawcze, na przykład rozstawienie dwójnogu.

### 4. Walka wręcz

Do dodania:

- wybór przeciwnika i używanej broni,
- przeciwstawienie ataku i obrony,
- wydawanie punktów Umiejętności na własne kości oraz psucie kości
  przeciwnika,
- przejmowanie Inicjatywy,
- koszt akcji zależny od liczby sukcesów,
- bonus ataku, obrony, Inicjatywy i walki z wieloma przeciwnikami,
- sprawdzanie wymaganej Budowy,
- normalizacja profili obrażeń broni ręcznej,
- określenie lokacji, PP, pancerz i rany po trafieniu,
- obrażenia tnące i właściwe wyjątki pancerzy,
- walka bez broni,
- manewry Zwiększone Tempo, Szarża, Furia i Pełna Obrona,
- działania specjalne pochodzące ze sztuczek i cech.

### 5. Pancerze i osłony

Fundament pancerzy działa. Do pełnej obsługi pozostają:

- tarcze oraz ich bonusy do obrony,
- szybkie tworzenie własnego pancerza według tabeli kosztów,
- pancerze wykonywane z nietypowych materiałów,
- obsługa wszystkich wyjątków wykraczających poza obrażenia balistyczne
  i tnące,
- wykorzystanie pancerza również przez walkę wręcz, eksplozje i śrut,
- wygodna naprawa albo wymiana zniszczonego elementu.

### 6. Rany, leczenie, choroby i śmierć

Działa dodatkowa reguła zachowania przytomności: wywołanie po nowej ranie,
licznik lekkich ran w rundzie, test Budowy i status nieprzytomności.
Szczegóły: [zachowanie-przytomnosci.md](zachowanie-przytomnosci.md).

Do dodania:

- osobne podsumowanie obrażeń każdej lokacji,
- mechaniczne skutki ran głowy, tułowia i kończyn,
- ograniczenia ruchu i czynności wynikające z ran,
- zasada śmierci po ranie krytycznej bez pierwszej pomocy,
- pierwsza pomoc, Leczenie ran i naturalne zdrowienie,
- wyłączenie, zaleczenie albo usunięcie rany bez kasowania historii,
- wykonywanie kodów efektów kolejnych etapów chorób,
- działanie leków, ich czas trwania i skutki uboczne,
- leki ogólne, takie jak środki przeciwbólowe i morfina.

### 7. Pochodzenie, profesja, specjalizacja, cechy i sztuczki

Do dodania:

- automatyczne albo proponowane bonusy pochodzenia,
- filtrowanie i proponowanie cech oraz sztuczek dla wybranej profesji,
- sprawdzanie wymagań przed dodaniem zdolności,
- wykonywanie mechanicznych efektów zdolności,
- zachowanie możliwości dodania własnego wpisu lub świadomego zignorowania
  wymagania przez MG.

### 8. Rozwój postaci i Punkty Doświadczenia

Do dodania po przygotowaniu docelowego układu karty:

- tabela kosztów poziomów Umiejętności i Współczynników,
- niższy koszt Umiejętności należących do Specjalizacji,
- podgląd kosztu następnego poziomu,
- kupowanie poziomu po potwierdzeniu,
- odjęcie PD i zapis historii rozwoju,
- możliwość ręcznej korekty przez MG.

### 9. Dane z arkusza, które nie są jeszcze używane

- `EFFECT`: 86 definicji efektów,
- `ADDON`: 20 dodatków do broni,
- `WEAPON`: 12 klas broni i tabele dystansu,
- `SKILL`: 64 Umiejętności Neuroshimy 1.5 oraz 4 z dodatków,
- `ATTRIBUTE`: pięć Współczynników podstawowych i opcjonalne Szczęście,
- `MISC_CAT`: 7 kategorii zwykłego wyposażenia,
- `AMMOQUALITY`: rozpoczęta, ale niekompletna tabela jakości amunicji,
- `DIFFICULTY`: tabela częściowo sprzeczna z przyjętą pełną tabelą PT.

Zakładka `MISC` pozostaje świadomie pominięta jako luźny i nieuporządkowany
zbiór. Jeśli w przyszłości ma zasilać Compendium wyposażenia, najpierw trzeba
wydzielić z niej jednoznaczne rekordy i powiązać je z `MISC_CAT`.

### 10. Interfejs i jakość wydania

- docelowy układ oraz styl karty,
- sylwetka postaci z ranami i pancerzem według lokacji,
- czytelniejsze, krótsze wiadomości rzutów,
- podpowiedzi zasad i źródeł modyfikatorów,
- szybkie przeciąganie i otwieranie powiązanych Itemów,
- migracje danych dla istniejących światów,
- testy jednostkowe obliczeń oraz testy integracyjne głównych przebiegów,
- docelowe systemowe Compendia zamiast prototypowej synchronizacji
  Compendiów świata.

## Kolejność realizacji

### Etap A — fundament efektów

1. Uporządkować model trwałych i czasowych modyfikatorów — zrealizowane.
2. Dodać ręczne modyfikatory Współczynników — zrealizowane.
3. Zaimportować `EFFECT` i zinterpretować premie oraz kary Współczynników i
   Umiejętności — zrealizowane; pozostałe grupy będą podłączane etapami.
4. Pokazywać źródła modyfikatorów w oknach testów — zrealizowane.

### Etap B — broń i pełne strzelanie

1. Dwukierunkowe odnośniki broń ↔ amunicja — zrealizowane.
2. Podłączyć klasy broni i automatyczne kary dystansu.
3. Podłączyć efekty specjalnej amunicji.
4. Dodać dodatki do broni.
5. Zaimplementować serie, śrut i wiele spustów.
6. Dodać strzały specjalne, granaty i eksplozje.

### Etap C — walka wręcz

1. Zbudować przeciwstawny przebieg atak–obrona.
2. Podłączyć parametry broni i obrażenia.
3. Dodać przejmowanie Inicjatywy, wielu przeciwników i manewry.

### Etap D — zdrowie

Aktualizacja 2026-09-11: podstawowe opatrywanie pojedynczej rany, test medyka,
limity poprawy, warunki i historia zabiegów są wdrożone; test manualny
pozostaje do potwierdzenia. Szczegóły i pozostały zakres:
[pierwsza-pomoc-i-leczenie.md](pierwsza-pomoc-i-leczenie.md).

1. Dodać mechaniczne skutki ran i pierwszą pomoc.
2. Dodać leczenie oraz czasowe działanie leków.
3. Podłączyć efekty chorób i śmierć.

### Etap E — rozwój i karta docelowa

1. Dodać tabelę i wydawanie PD.
2. Podłączyć wymagania oraz bonusy historii postaci i zdolności.
3. Wykonać docelowy wygląd karty i wiadomości czatu.
4. Przygotować migracje, testy i systemowe paczki Compendiów.

## Najbliższy krok

Wybrać kolejny większy etap zgodnie z aktualnymi priorytetami powyżej.
Warunki strzału (ruch, widoczność, postawa, osłona i wybrana lokacja)
oraz serie, ogień ciągły, korygowanie i przenoszenie ognia zostały wdrożone.
Osobna seria trzystrzałowa `B` została również wdrożona.
Strzał śrutem został wdrożony 2026-10-11 ([opis](strzal-srutem.md)).
Strzał z biodra i snajperski zostały wdrożone 2026-10-16
([opis](strzaly-specjalne.md)).
W zakresie strzelania pozostają m.in. wiele spustów i pozostałe
warianty wymienione wyżej.
Nie rozwijamy obecnie skutków ran poszczególnych lokacji —
użytkownik wskazał niepełny opis tych zasad w podręczniku.

# Plan prac nad Neuroshimą w Foundry

Przenosimy zasady Neuroshimy 1.5 tak, żeby gracze mogli skupić się na grze.
Foundry ma liczyć modyfikatory, pilnować stanu i zapisywać wyniki na kartach.
Gracze podejmują decyzje taktyczne, a MG rozstrzyga sytuacje, których
podręcznik nie opisuje jednoznacznie.

Podręcznik 1.5 i zatwierdzone [ustalenia projektowe](ustalenia-projektowe.md)
mają pierwszeństwo. Arkusz `Bronie prototyp` jest źródłem danych katalogowych,
a karta Roll20 punktem odniesienia dla zakresu karty. Zasady z dodatków, np.
Szczęście z `Ołowiu` i umiejętności z `Piratów`, mają pozostać opcjonalne.

## Następny etap — dwie paczki systemowe w świeżym świecie

Zacząć od broni dystansowej i amunicji. Zbudować paczki z lokalnych
katalogów i zadeklarować je w manifeście systemu. Gdy paczki są dostępne,
import katalogów świata ma pomijać te dwie kategorie, a wyszukiwarka
i odnośniki mają prowadzić do jednego zestawu wpisów. W istniejącym
świecie zachować dotychczasowe paczki i przedmioty na kartach.

Warunek zamknięcia w Foundry: w świeżym świecie gracz i MG widzą oba
kompendia i po jednym wyniku dla tego samego wpisu. Gracz wyszukuje łuk,
dodaje go po podglądzie, a z karty łuku widzi zwykłą i sportową strzałę.
W istniejącym świecie sprawdzić, czy wyszukiwanie i odnośniki nadal
działają i czy system nie tworzy nowych kopii wpisów. Porównanie całej
zawartości z aktualnym arkuszem pozostaje osobnym zadaniem.

## Wdrożone i sprawdzone

- **Wymagana Budowa przy zwykłym strzale — etap zamknięty.** Podstawka
  1.5 (s. 144) przewiduje 10 punktów procentowych utrudnienia za każdy
  brakujący punkt Budowy. Na tym samym testowym karabinie i wpisanym
  dystansie 20 m wymaganie 13 dało 0% przy Budowie 13 i +20% przy
  Budowie 11. Gracz i MG widzieli identyczny zapis na czacie.

- **Wyszukiwanie w kompendiach z karty postaci — etap zamknięty.**
  Gracz i MG znaleźli łuk i sztuczkę, obejrzeli podgląd i zapisali wpisy.
  Dodawanie amunicji z karty łuku pokazało tylko zwykłą i sportową strzałę,
  a wyszukiwanie bełtu zwróciło pustą listę.
  Potwierdzono też, że `Łuk` i `luk` znajdują ten sam wpis, a wpisanie
  `ż` nie dopasowuje nazwy CZ-52. Pole wyszukiwania i lista wyników mają
  osobne etykiety.

- **Celownik optyczny jako wyposażenie — etap zamknięty.** Gracz może
  zamontować i zdjąć lunetę na karabinie lub karabinku. W Foundry gracz
  i MG widzieli identyczny stan montażu i podsumowania. Próba zwykłego
  strzału dała kolejno 0%, 0%, −40% i 0% przed montażem, bez użycia,
  z użyciem i po zdjęciu. Strzał snajperski także doliczył −40% raz.
  [Strzały specjalne](strzaly-specjalne.md).

- **Podgląd amunicji na karcie broni — etap zamknięty.** Otwarta karta
  pokazuje nazwę załadowanego wariantu, aktualny maksymalny zasięg,
  celność i Punkty Przebicia. U gracza i MG sprawdzono załadowanie
  strzały sportowej oraz metalowego bełtu. Po strzale premie znikały
  z obu kart i wracały wartości bazowe. [Obsługa broni](obsluga-broni.md).

- **Bełt metalowy — etap zamknięty.** Łącznie +20 m do zasięgu i +1 PP.
  Na tej samej kuszy i dystansie 20 m zwykły bełt zatrzymał pancerz
  o Redukcji 3, a metalowy zadał draśnięcie. Na obu klientach sprawdzono
  podsumowania i zużycie amunicji. [Obsługa broni](obsluga-broni.md#bełt-metalowy).

- **Strzała sportowa — etap zamknięty.** Na tym samym łuku, z dystansu
  20 m, zwykła strzała dała utrudnienie +40% i maksymalny zasięg 100 m,
  a sportowa +30% i 120 m. W dwóch sesjach Chrome potwierdzono zgodne
  podsumowania u gracza i MG oraz zużycie jednej strzały na strzał.
  [Obsługa broni](obsluga-broni.md#strzała-sportowa).

- **Leczenie jednej rany — etap zamknięty.** W Chrome jako MG w świecie
  „Neuroshima Dev” rozliczono ciężką ranę tułowia: Pierwsza pomoc 30% → 25%,
  Leczenie ran 25% → 15%, dzień odpoczynku 15% → 10%. Rzut Sprytu zapisał
  karę za rany i sumę kar po 10%. Po odświeżeniu karta zachowała karę,
  oba zabiegi i jeden wpis gojenia. Anulowanie kolejnego podglądu gojenia
  zachowało ten stan. [Leczenie ran](pierwsza-pomoc-i-leczenie.md).
- **Rozwój za PD — etap zamknięty.** Zakup poziomów Umiejętności i
  Współczynników, koszt ze Specjalizacją, sztuczki, PR według miejsc, nagrody
  MG, limity i historia. W Chrome jako MG w świecie „Neuroshima Dev”
  potwierdzono koszt sztuczki (200 PD), limit jednej po sesji, wspólny limit
  5 PR z zakupów i nagród, zakup PR (25 PD za punkt) oraz ponowne zakupy
  po otwarciu drugiej sesji. Saldo, sztuczki, PR i pięć wpisów historii
  zachowały się po odświeżeniu. [Rozwój za PD](rozwoj-za-pd.md).
- **Walka wręcz — podstawowy pojedynek sprawdzony przez MG.** Działają
  atak i obrona, wybór i modyfikowanie kości, lokalna Inicjatywa,
  ciosy łączone, manewry, tryb Berserka, obrażenia i powiązanie z Trackerem,
  w tym rozpoczęcie zwarcia w środku rundy. Potwierdzono też zapis obrażeń
  w walce mieszanej. Próba w dwóch sesjach Chrome potwierdziła, że gracz
  widzi kości, wybiera własne i wydaje punkty, a MG widzi zmiany po
  odświeżeniu decyzji i rozstrzyga wymianę. [Walka wręcz](walka-wrecz-zrodla.md).
- **Granaty zaczepne i obronne — obsługa i rozliczenie obszaru.** Karta
  prowadzi przez akcje segmentowe, rzut i wybuch. MG zatwierdza punkt
  chybienia, moment wybuchu, osłony oraz skutki dla postaci. System
  rozlicza rany, odłamki, pancerz i oszołomienie. Próba w Foundry objęła
  m.in. strefę oszołomienia bez ran dla granatu zaczepnego.
  [Granaty](granaty.md).

## Pozostałe wdrożone mechaniki

- **Karta i rzuty.** Pięć Współczynników, 54 stałe Umiejętności, sześć
  własnych dziedzin Wiedzy ogólnej i trzy własne Umiejętności. Działają
  testy otwarte i zamknięte, Suwak, naturalne 1 i 20 oraz kary procentowe.
  Karta ma osobne zakładki, pokazuje źródła modyfikatorów oraz przedstawia
  rany według lokacji. Pochodzenie, profesja i Specjalizacja są dostępne
  jako wpisy katalogowe.
- **Efekty, cechy i sztuczki.** Działają modyfikatory ręczne i czasowe,
  premie pochodzeń oraz wybrane efekty zdolności. Karta pokazuje opisy,
  wymagania i wyjątki, zapobiega duplikatom i pozwala dodać własny wpis.
  Katalog zawiera 86 definicji `EFFECT`: 59 dla Współczynników i
  Umiejętności jest interpretowanych, 27 zachowuje działanie opisowe.
  [Zakres cech i sztuczek](cechy-stan-i-pozostale-prace.md).
- **Kolejka i obsługa broni.** Inicjatywa i trzy segmenty rundy w Trackerze.
  Działają dobycie, dłonie, dodatkowe przygotowanie, odbezpieczenie,
  ręczny cykl mechanizmu i przeładowanie według czasu broni, także przez
  kilka rund. Karta rozróżnia magazyn i zapas, pokazuje zgodną amunicję,
  zapobiega mieszaniu wariantów przy przeładowaniu i prowadzi do następnej
  czynności. Karty broni i amunicji mają wzajemne odnośniki. Działają
  zacięcia i ich usuwanie w opisanym zakresie. Na klientach gracza i MG
  potwierdzono dobycie, przeładowanie przez dziewięć segmentów, strzał oraz
  zgodne wartości amunicji i segmentów. [Obsługa broni](obsluga-broni.md).
- **Strzelanie.** Strzał pojedynczy i celowany uwzględniają klasę broni,
  odległość, postawę, ruch, osłonę i wybór lokacji. Widoczność oraz nietypowy
  rozmiar celu ustala MG. Działają krótka i długa seria, ogień ciągły,
  seria trzystrzałowa B i dodatkowa reguła korygowania i przenoszenia
  ognia. Działa śrut w obszarze, strzał z biodra i snajperski oraz
  przygotowany strzał z sektorem i reakcją.
  [Warunki](warunki-strzalu.md) · [Serie](serie-i-ogien-ciagly.md) ·
  [Śrut](strzal-srutem.md) · [Strzały specjalne](strzaly-specjalne.md) ·
  [Przygotowany strzał](przygotowany-strzal.md).
- **Rany, pancerz i leczenie.** Trafienia rozliczają lokację, ochronę,
  Redukcję, Wytrzymałość i zapis rany. Pancerz jest podłączony do strzałów,
  walki wręcz, śrutu i granatów. Działają test bólu i dodatkowa reguła
  przytomności, a nieprzytomność blokuje akcje bojowe. Pierwsza pomoc
  i Leczenie ran zapisują wynik i zmianę kary. Gojenie po upływie dni
  obejmuje odpoczynek, brak odpoczynku, zaniedbanie i siniaki. MG może
  rozliczać również grupę. Rany z karą 0% są widoczne w historii
  obrażeń na karcie. [Opatrywanie ran](pierwsza-pomoc-i-leczenie.md) ·
  [Zachowanie przytomności](zachowanie-przytomnosci.md).
- **Choroby i leki.** Choroby mają etapy, a skonfigurowane lub rozpoznane
  modyfikatory bieżącego etapu wpływają na postać. Leki są powiązane z
  chorobami i pozwalają zużyć dawkę. Działanie dawki rozlicza MG.

## Otwarte prace

| Obszar | Zakres |
| --- | --- |
| Broń i amunicja | Strzała sportowa i metalowy bełt wyczerpują obecne wpisy zwykłych pocisków z kodami efektów. Do ustalenia pozostają zasady granatów gazowych i dymnych, jakość amunicji, wyjątki katalogowe i dodatki inne niż luneta. Dalej wiele spustów po potwierdzeniu reguł, granatniki, pozostała broń miotana, materiały wybuchowe i wymogi Budowy dla broni dystansowej. |
| Walka wręcz i pancerze | Wielu przeciwników, strzał w zwarciu, pozostałe sytuacje specjalne, tarcze, naprawa pancerza oraz tworzenie własnego pancerza według tabeli kosztów i z nietypowych materiałów. |
| Zdrowie | Czasowe działanie leków, dodatkowe skutki chorób, radiacja oraz zasady kumulacji obrażeń i śmierci. Skutki ran konkretnych części ciała pozostają odłożone z powodu niepełnego opisu zasad. |
| Efekty i zdolności | Uzupełniać wspólne mechanizmy i jednoznaczne kody w miarę podłączania ich do używanych akcji. Pozostaje filtrowanie i proponowanie zdolności dla profesji. Dalsza automatyzacja pojedynczych cech jest odłożona. |
| Reputacja poza rozwojem | Rozpoznawanie postaci i premie PR z wyposażenia należą do wykorzystania Reputacji w grze. |
| Przygotowanie wydania | Uproszczenia karty i okien na podstawie prób w grze, migracje istniejących światów, ponowne porównanie danych źródłowych oraz docelowe paczki kompendiów systemu. |

## Dane do sprawdzenia przed wydaniem

Przy odbiorze paczek sprawdzić także, czy dane katalogowe trafiają do
obliczeń. Na kopiach łuku i strzały sportowej z kompendium, dostępnych
graczowi i MG, potwierdzono zasięg bazowy 100 m, czas ładowania 3 segmenty,
pojemność 1 i PP 1. Podgląd obliczeń na 20 m dał 100 m i +40% dla pustego
łuku oraz 120 m i +30% po uwzględnieniu sportowego wariantu. Warianty
sportowej strzały i metalowego bełtu są rozpoznawane po kodzie wpisu.
Pole `effectCode` amunicji nie jest ogólnym mechanizmem efektów.

W dalszym audycie odróżniać pola używane automatycznie, dane podpowiadane
w oknie z możliwością korekty oraz pola opisowe. W pierwszej kolejności
sprawdzić działanie dawek leków. Użycie leku zmniejsza zapas bez naliczania
efektu lub odmierzania jego czasu. Wymaganą Budowę sprawdzono przy zwykłym
strzale. Pozostałe tryby wymagają odrębnej weryfikacji.

Katalogi obejmują broń dystansową i ręczną, amunicję, pancerze, cechy,
sztuczki, pochodzenia, profesje, Specjalizacje, efekty, choroby i leki.
Raporty importu są w katalogu dokumentacji. Przed wydaniem porównać
treść rekordów z arkuszem, którego zmiany były późniejsze od raportów
importu z sierpnia 2026. Przy zamykaniu kolejnych etapów sprawdzać obliczenia
testami automatycznymi, a pełny przebieg — w interfejsie Foundry.

Tabele dystansu z `WEAPON` i część `EFFECT` już zasilają mechaniki.
Do uporządkowania zostają m.in. dodatki `ADDON`, niepełne
`AMMOQUALITY` oraz pozycje z dodatków. Tabela `DIFFICULTY` wymaga
porównania z przyjętą tabelą PT. Zakładkę `MISC` pomijamy do czasu
wydzielenia jednoznacznych rekordów powiązanych z `MISC_CAT`.

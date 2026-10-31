# Ustalenia projektowe

## Czytelność kodu

- Komentarze w kodzie piszemy w języku polskim.
- Komentarze wyjaśniają przede wszystkim odpowiedzialność fragmentu, działanie mechanizmu Foundry oraz powód ważnej decyzji projektowej.
- Własnym zmiennym i funkcjom nadajemy pełne, opisowe nazwy zamiast skrótów.
- Nazwy wymagane lub przyjęte przez API Foundry zachowujemy bez zmian, aby kod był zgodny z dokumentacją systemu.
- Nie komentujemy każdej oczywistej instrukcji, ponieważ nadmiar komentarzy utrudnia czytanie kodu tak samo jak ich brak.

## Arkusz danych Neuroshimy

- Udostępniony arkusz Google Sheets traktujemy jako źródło danych przygotowanych na podstawie podręczników Neuroshimy.
- Korzystamy z niego przy projektowaniu modeli danych oraz późniejszym przygotowaniu zawartości Compendium.
- Zakładkę `MISC` pomijamy, ponieważ zawiera luźne, nieuporządkowane materiały.
- Pozostałe zakładki można wykorzystywać jako dane zgodne z podręcznikami.
- Arkusz pozostaje materiałem referencyjnym tylko do odczytu; właściwa implementacja systemu jest zapisywana w repozytorium Git.

## Wiedza ogólna i własne umiejętności

- Postać będzie miała sześć pól wiedzy ogólnej, pokazanych na karcie w układzie 3+3.
- Każde pole wiedzy ogólnej będzie miało nazwę wpisywaną przez użytkownika oraz poziom.
- Wszystkie dziedziny wiedzy ogólnej będą testowane wyłącznie na Spryt.
- Oprócz wiedzy ogólnej postać otrzyma trzy pola na własne, dowolne umiejętności.
- Każda własna umiejętność będzie miała nazwę wpisywaną przez użytkownika, poziom oraz indywidualnie wybrany jeden z pięciu współczynników.
- Przykładowe własne umiejętności to Bumerang korzystający ze Zręczności, Lotnie korzystające ze Zręczności albo Malowanie korzystające z Percepcji.
- Nie wprowadzamy obecnie zależności umiejętność → inna umiejętność.
- Na etapie projektowania własnej umiejętności zakładamy strukturę obejmującą nazwę, wybrany współczynnik, wartość bazową, modyfikator i wartość końcową.

## Testy 3k20

### Podstawowa reguła z podręcznika

- Test wykonuje się rzutem trzema kośćmi dwudziestościennymi, czyli 3k20.
- Próg pojedynczej kości jest równy testowanemu współczynnikowi obniżonemu przez Poziom Trudności testu, w skrócie PT.
- Wynik kości równy progowi albo niższy od niego oznacza sukces na tej kości.
- Aby zdać cały test, sukcesem muszą zakończyć się co najmniej dwie z trzech kości.
- Wszystkie procentowe kary wynikające między innymi z warunków testu, ran i pancerza kumulują się.
- Na podstawie sumy kar procentowych ustalamy PT testu zgodnie z tabelą poziomów trudności.

### Poziomy trudności i kary procentowe

- Kary za rany, pancerz i inne utrudnienia będą sumowane, jeżeli są włączone dla danego testu.
- Łączna wartość procentowa będzie ustalała poziom trudności według poniższych przedziałów.

| Łączna wartość | Poziom trudności |
| ---: | --- |
| do -1% | Łatwy |
| 0–10% | Przeciętny |
| 11–30% | Problematyczny |
| 31–60% | Trudny |
| 61–90% | Bardzo trudny |
| 91–120% | Cholernie trudny |
| 121–160% | Fart |
| 161–200% | Mistrzowski |
| 201–240% | Arcymistrzowski |
| od 241% | Arcymistrzowski |

- Nazwa poziomu brzmi „Fart”. Nie używamy wariantu „Fartowny”.

### Wyniki 1 i 20

- Najpierw analizujemy wszystkie wyniki 1 i 20 oraz ustalamy ostateczny poziom trudności.
- Każda 1 ułatwia test o jeden poziom, a każda 20 utrudnia go o jeden poziom.
- Zasada działa również podczas walki, niezależnie od tego, czy dla danego testu działa Suwak.
- Uwzględniamy wyłącznie naturalne wyniki wyrzucone na kościach.
- Obniżenie wyniku kości do 1 za pomocą umiejętności nie uruchamia zasady szczęśliwej jedynki.
- Analogicznie późniejsze zmienienie wyniku kości do 20 nie uruchamia zasady pechowej dwudziestki.
- Dopiero na podstawie ostatecznego poziomu trudności obliczamy próg i oceniamy poszczególne kości.
- Do rozważenia pozostaje ustawienie świata dostępne dla MG: dwie lub trzy jedynki oznaczają automatyczny sukces, a dwie lub trzy dwudziestki automatyczną porażkę.
- Po włączeniu takiej opcji nadal pokazujemy i zapisujemy wyniki wszystkich kości. Szczegółowe zachowanie tej opcji wymaga jeszcze zatwierdzenia.

### Test zamknięty

- Każdą kość oceniamy osobno względem ostatecznego progu.
- Test jest zdany, jeżeli sukcesem zakończą się co najmniej dwie z trzech kości.
- Nadal liczymy i pokazujemy wynik każdej kości oraz pełną liczbę sukcesów od 0 do 3.

### Poziom umiejętności i suwak

- Zgodnie z podręcznikiem poziom umiejętności odejmujemy od wyników kości, a nie dodajemy do współczynnika.
- Wartość umiejętności można rozdzielić pomiędzy jedną albo kilka dowolnie wybranych kości użytych w teście.
- Suma oczek odjętych od wszystkich kości ma być równa pełnemu poziomowi umiejętności.
- Przykładowo umiejętność na poziomie +5 pozwala odjąć 5 od jednej kości albo rozdzielić tę wartość, na przykład odjąć 1 od jednej kości i 4 od drugiej.
- Punkty umiejętności wykorzystane w obliczeniu nie są zużywane ani trwale odejmowane od postaci.
- Referencyjna karta Roll20 automatycznie rozdziela poziom umiejętności. Podręcznik dopuszcza wybór dowolnych kości, dlatego sposób obsługi tego wyboru w Foundry wymaga osobnej decyzji projektowej.
- W zwykłym teście umiejętności działa również suwak: każde pełne 4 punkty umiejętności ułatwiają test o jeden poziom.
- Suwak i poprawianie kości działają jednocześnie.
- Umiejętność na poziomie 0 zawsze utrudnia test o jeden poziom.
- Powyższa kara za brak umiejętności obowiązuje zarówno w zwykłym teście, jak i w Teście Walki.

### Test Walki

- Suwak nie działa podczas walki w aktywnych testach takich jak strzelanie, rzucanie albo zadawanie ciosów.
- Suwak może działać podczas walki w testach umiejętności niezwiązanych bezpośrednio z wykonywaniem ataku, na przykład Morale albo Odporności na ból.
- Suwak działa także w testach wykonywanych przed rozpoczęciem właściwej walki, na przykład podczas strzału snajperskiego albo ataku na zaskoczonego przeciwnika.
- Jeżeli Suwak jest wyłączony z powodu aktywnego Testu Walki, nie stosujemy ułatwień wynikających z pełnych wielokrotności 4 punktów umiejętności.
- Poziom umiejętności nadal służy do poprawiania wyników kości.
- Umiejętność na poziomie 0 nadal utrudnia Test Walki o jeden poziom.

### Test otwarty

- Test otwarty służy do ustalenia nie tylko sukcesu albo porażki, lecz także stopnia powodzenia.
- W podstawowym wariancie MG nie podaje dokładnego PT. Test określa najwyższy poziom trudności, z którym poradziłaby sobie postać.
- Gracz rzuca 3k20, a najwyższy, czyli najgorszy wynik kości zostaje pominięty.
- Do rozstrzygnięcia pozostają dwie niższe, czyli lepsze kości. Obie muszą zakończyć się sukcesem.
- Poziom umiejętności rozdzielamy między te dwie kości według normalnych zasad.
- W teście otwartym wykorzystujemy cały dostępny poziom umiejętności, aby uzyskać najlepszy możliwy rezultat.
- Punkty umiejętności użyte podczas obliczenia nie są trwale odejmowane od postaci.
- Po poprawieniu kości porównujemy testowany współczynnik z gorszym, czyli wyższym wynikiem spośród dwóch rozpatrywanych kości.
- Dodatnia albo zerowa różnica oznacza sukces. Pozostały zapas oczek stanowi Punkty Sukcesu testu otwartego.
- Jeżeli obu kości nie udało się obniżyć do wymaganego progu, brakująca różnica stanowi Punkty Porażki.
- Wynik porażki przedstawiamy czytelnie jako „Porażka o X punktów”, zamiast pokazywać ujemną liczbę Punktów Sukcesu.
- MG może również wskazać konkretny PT testu otwartego. Wtedy osiągnięte Punkty Sukcesu zmniejszamy o ten PT.

### Test przeciwstawny

- Każdy z przeciwników wykonuje własny test otwarty.
- Następnie porównujemy uzyskane Punkty Sukcesu.
- Wygrywa postać z większą liczbą Punktów Sukcesu.
- Różnica pomiędzy wynikami stanowi Punkty Przewagi zwycięzcy i określa rozmiar zwycięstwa.
- Przed rzutem MG może przydzielić każdej stronie osobny dodatkowy PT wynikający z jej sytuacji.

## Masa przedmiotów

- Na karcie Itemu użytkownik może podać masę w gramach (`g`) albo kilogramach (`kg`).
- Domyślną jednostką amunicji są gramy, a broni i zwykłego ekwipunku kilogramy.
- System przelicza każdą masę na kilogramy przed wykonaniem dalszych obliczeń.
- Łączna masa stosu przedmiotów, zapasu amunicji, załadowanej broni i całego ekwipunku postaci jest wyświetlana w kilogramach.
- Wyniki masy zachowują dokładność do `0,001 kg`, czyli jednego grama.
- Jednostka wybrana przez użytkownika jest daną zapisywaną. Wartości przeliczone i sumy są polami wyliczanymi, których użytkownik nie edytuje ręcznie.

## Inicjatywa

- Inicjatywa jest pierwszym wdrażanym elementem mechaniki walki i korzysta z natywnego Combat Trackera Foundry.
- Każdy uczestnik wykonuje przed rozpoczęciem walki otwarty test 3k20. Wyższa liczba Punktów Sukcesu oznacza wcześniejszą kolejność.
- Domyślnym współczynnikiem jest Zręczność. W sytuacjach opisanych w podręczniku można zamiast niej wybrać Percepcję.
- Gracz wybiera umiejętność broni, którą postać rozpoczyna walkę. Brak umiejętności lub umiejętność na poziomie 0 utrudnia test o jeden PT.
- Inicjatywa jest testem poprzedzającym właściwą walkę, dlatego działa w niej Suwak umiejętności.
- Pełny poziom wybranej umiejętności jest automatycznie rozdzielany pomiędzy dwie rozpatrywane kości tak, aby poprawić wynik testu otwartego.
- Do wyniku może zostać dodany bonus do Inicjatywy wybranej broni ręcznej.
- Przed rzutem można uwzględnić kary z ran i pancerza oraz wpisać dodatkowe procentowe utrudnienie albo ułatwienie.
- Wynik, także ujemny w przypadku Punktów Porażki, jest zapisywany jako liczba Inicjatywy uczestnika. Dzięki temu Foundry może prawidłowo uporządkować również postacie, którym test się nie udał.
- Przy identycznych wynikach system zgłasza remis. Remisujący wykonują ponowne rzuty albo rozstrzygają oddanie Inicjatywy poza automatyzacją.
- Przycisk na karcie Actora zapisuje wynik w aktywnej walce, jeżeli Actor jest jej uczestnikiem. Poza walką publikuje wyłącznie wynik testu na czacie.
- Aktualizacja 2026-10-06: serie i ogień ciągły w jeden cel działają —
  [obsługa i zakres](serie-i-ogien-ciagly.md). Granaty dodano 2026-10-29
  według podstawki 1.5 — [obsługa i zakres](granaty.md).
- Jedna runda walki składa się z trzech globalnych segmentów. W każdym segmencie uczestnicy otrzymują kolejno moment działania zgodnie z Inicjatywą.
- Natywna kolejność uczestników w Combat Trackerze nie jest duplikowana. Dodatkowy licznik zapisany na walce określa aktualny segment.
- Akcja ma nazwę, koszt od jednego do trzech segmentów oraz wyliczony moment zakończenia.
- Akcja może rozpocząć się w trzecim segmencie i zakończyć w kolejnej rundzie.
- Segment, w którym akcja się kończy, nadal jest przez nią zajęty. Nową akcję można rozpocząć dopiero podczas następnego momentu działania postaci.
- Akcję wielosegmentową można zakończyć wcześniej albo przerwać. W obu przypadkach bieżący segment pozostaje wykorzystany.
- Pas jest traktowany jak akcja zajmująca jeden segment.
- Pierwsza wersja pozwala wpisywać dowolną nazwę akcji. Powiązanie konkretnych działań z testami, bronią i amunicją nastąpi w kolejnych etapach.
- Deklaracja udostępnia katalog podstawowych akcji z podręcznika oraz opcję własnej akcji.
  Od 2026-10-06 obejmuje też krótką i długą serię oraz ogień ciągły.
  Od 2026-10-29 obejmuje także dobycie, odbezpieczenie i rzut granatem (2+1+2 segmenty).
- Akcje katalogowe mają stały koszt jednego, dwóch albo trzech segmentów oraz informację, czy wymagają testu.
- Strzał występuje w trzech wariantach: zwykły kosztuje `1` segment i używa `1k20`, celowany kosztuje `2` segmenty i używa `2k20`, a długo celowany kosztuje `3` segmenty i używa `3k20`.
- Oznaczenie „wymaga testu” uruchamia obecnie właściwy rzut tylko dla pojedynczego strzału. Pozostałe testowane akcje zostaną podłączone osobno.

### Pojedynczy strzał

- Przy deklarowaniu każdego wariantu strzału wybiera się broń oraz cel z listy tokenów na scenie. Wybór jest przypisany do tej akcji.
- Zwykły `Strzał` system rozstrzyga od razu. Wariant celowany rozstrzyga się w drugim, a długo celowany w trzecim zajętym segmencie.
- Po rozstrzygnięciu akcji bieżący segment pozostaje wykorzystany. Przycisk
  `Zakończ udział w segmencie` przechodzi do kolejnego uczestnika, a po
  ostatnim uczestniku — do kolejnego segmentu.
- Po wejściu w ostatni segment wielosegmentowego strzału system automatycznie otwiera okno rozstrzygnięcia. Zamknięcie okna pozostawia przycisk `Rozstrzygnij strzał` na karcie.
- Nie można przejść do kolejnego uczestnika, segmentu ani rundy, dopóki zadeklarowany strzał nie zostanie rozstrzygnięty.
- Po rozstrzygnięciu akcji karta pokazuje przycisk `Zakończ udział w segmencie`.
  Przenosi on kolejkę do następnego uczestnika, a po ostatnim uczestniku do
  następnego segmentu. Rozstrzygnięty strzał nadal zużywa swój segment.
- Niezależnie od liczby kości do trafienia wystarczy jeden sukces.
- Przerwanie akcji oznacza brak strzału i nie zużywa amunicji. Zakończenie jej wcześniej uruchamia strzał z liczbą kości odpowiadającą liczbie faktycznie wykorzystanych segmentów.
- Punkty Umiejętności rozdziela się po rzucie pomiędzy dowolne kości użyte w teście. Suma wydanych punktów nie może przekroczyć dostępnej puli rundy.
- Strzelec wybiera broń oraz cel w jednym formularzu. Wcześniejsze wskazanie
  jednego tokenu narzędziem celowania ustawia go jako domyślny wybór, ale nie
  jest wymagane do otwarcia formularza. System proponuje Umiejętność wynikającą
  z klasy broni, ale pozwala ją zmienić dla nietypowych egzemplarzy.
- Deklaracja strzału jest odrzucana przed zajęciem segmentu, jeśli postać nie
  ma sprawnej i załadowanej broni. Brak celu na scenie albo anulowanie okna
  wyboru broni i celu cofa deklarację zamiast pozostawiać nierozstrzygalną
  akcję.
- Niekompletną deklarację strzału zapisaną wcześniej w trwającej walce można
  cofnąć z karty postaci bez restartowania walki.
- Test jest oparty na Zręczności i rozpoczyna się na PT Przeciętnym. Uwzględnia
  kary z ran, pancerza strzelca, celność broni, automatyczną karę za dystans
  oraz wybierane warunki ruchu, postawy, osłony i lokacji. Widoczność oraz
  pozostałe modyfikatory nadal ustala MG; szczegóły w `warunki-strzalu.md`.
- Dystans jest mierzony między tokenem strzelca i celu dopiero w chwili
  rozstrzygania strzału. Można poprawić go ręcznie, jeżeli scena używa
  niestandardowej skali.
- Standardowy strzał korzysta z tabel `P`, `PM`, `K`, `S` i `ŚR` z arkusza
  `WEAPON`. Klasa broni oraz zasięg konkretnego egzemplarza wyznaczają
  maksymalny dozwolony dystans. Dalszy cel blokuje rozstrzygnięcie, chyba że MG
  świadomie wyłączy modyfikator zasięgu.
- Śrutówka otrzymuje premię `-30%` do 10 m, nie ma modyfikatora do 20 m oraz
  karę `+30%` do 30 m.
- Suwak Umiejętności nie działa. Punkty Umiejętności można wydać po zobaczeniu naturalnego wyniku kości.
- Pula punktów Umiejętności jest wspólna dla całej rundy. Przy użyciu dwóch różnych Umiejętności każda ma połowę wartości, a przy trzech każda ma jedną trzecią wartości, z zaokrągleniem w dół.
- Naturalna `20` jest automatyczną porażką kości i nie można jej naprawić punktami Umiejętności.
- Strzał bez zacięcia zużywa jeden nabój niezależnie od trafienia.
- Jeżeli wynik uruchamia zacięcie, system nie odejmuje naboju, ponieważ broń nie wystrzeliła.
- Zacięta broń nie wystrzeliwuje. Nawet jeśli sam test trafienia był udany, system nie określa lokacji, nie zadaje obrażeń i nie uruchamia testu Odporności na ból celu.
- Naturalny wynik kości porównujemy niezależnie z progiem niezawodności broni. Wynik wyższy uruchamia dodatkowy rzut k20 na rodzaj zacięcia. Naturalna `20` zawsze oznacza zacięcie, również przy niezawodności `20` — „Pechowa 20-tka”, podręcznik 1.5, s. 183 (PDF s. 184). Poprawiono 2026-10-12; wcześniejszy warunek samego przekroczenia progu pomijał ten wyjątek.
- Wynik zacięcia `1–10` oznacza lekkie zacięcie, `11–18` poważne zacięcie, a `19–20` krytyczne zacięcie.
- Stan zacięcia jest zapisywany na konkretnym egzemplarzu broni. Zaciętej broni nie można wybrać do kolejnego strzału.

### Usuwanie zacięć

- Lekkie zacięcie (`1–10` na rzucie rodzaju zacięcia) można usunąć podczas walki. Zajmuje to całą turę, czyli `3` segmenty, i nie wymaga testu.
- Sztuczka `No strzelaj, złomie!` skraca usuwanie lekkiego zacięcia do `1` segmentu.
- Akcja usuwania lekkiego zacięcia jest przypisana do konkretnego egzemplarza broni. Jej przerwanie pozostawia broń zaciętą.
- Poza walką lekkie zacięcie można usunąć bez rozgrywania segmentów.
- Poważne zacięcie (`11–18`) wyłącza broń do końca walki. Po walce można je usunąć bez testu i bez specjalisty.
- Krytyczne zacięcie (`19–20`) można naprawić dopiero po walce i wymaga zdanego zamkniętego testu Rusznikarstwa opartego na Sprycie.
- Sztuczka `Sztuka jest sztuka` pozwala zamiast standardowej naprawy przywrócić broń po krytycznym zacięciu do używalności po kilku godzinach pracy.
- Podstawowa reguła nie wskazuje stałego PT naprawy krytycznego zacięcia, dlatego wybiera go MG w oknie testu.

## Obrażenia po strzale pojedynczym

- Po udanym strzale naturalny wynik wybranej kości wyznacza lokację: `1–2` głowa, `3–4` prawa ręka, `5–6` lewa ręka, `7–15` tułów, `16–17` prawa noga, `18–19` lewa noga.
- Jeżeli dzięki celowaniu trafiło kilka kości, użytkownik wybiera, która z nich określa lokację trafienia.
- Trafienie w głowę zwiększa obrażenia o jeden poziom.
- Wybrana przed rzutem lokacja zastępuje lokację z kości i ma osobną
  karę z tabeli strzelania. Kieruje wyborem pancerza i zapisem rany.
- Krytycznych obrażeń zwiększonych trafieniem w głowę nie ograniczamy przed rozliczeniem pancerza. Dodatkowy poziom stanowi zapas, który może pochłonąć Redukcja.
- Punkty Przebicia broni najpierw obniżają Redukcję pancerza. Pozostała Redukcja obniża obrażenia o odpowiednią liczbę poziomów.
- Ponieważ nie ma jeszcze Itemów pancerza przypisanych do lokacji, Redukcję trafionego miejsca podaje się ręcznie w zakresie `0–4`.
- Przy trafieniu obrażeniami Ciężkimi pancerz traci `1` punkt Wytrzymałości, a Krytycznymi `3` punkty. Do czasu wdrożenia Itemów pancerza system pokazuje tę zmianę informacyjnie.
- Jeśli po Redukcji pozostaje rana, trafiony Actor wykonuje właściwy test Odporności na ból. Następnie można dopisać ranę do ustalonej już lokacji.

## Rany i procentowe utrudnienia

- Każda rana jest osobnym Itemem typu `injury` należącym do postaci.
- Rana przechowuje nazwę, lokację, rodzaj, karę procentową oraz opis skutków.
- Rodzaje ran odpowiadają zapisowi z karty referencyjnej: Draśnięcie, Lekka, Ciężka i Krytyczna.
- Wartości obrażeń `1`, `3`, `9` i `27` są wyliczane z rodzaju rany i nie są wpisywane osobno.
- Suma kar z ran jest wyliczana z aktualnej listy ran. Nie zapisujemy jej jako niezależnej wartości.
- Kara pancerza jest obecnie wpisywana ręcznie na Actorze. Docelowo będzie wyliczana z założonych Itemów pancerza.
- Przed rzutem użytkownik decyduje, czy test uwzględnia rany i pancerz.
- W tym samym oknie można podać dodatkowe utrudnienie sytuacyjne w procentach. Wartość ujemna oznacza ułatwienie.
- Procenty dodajemy do początkowej wartości wybranego PT, a otrzymany wynik ponownie przypisujemy do przedziału tabeli PT.
- Przykład: test Przeciętny zaczyna od `0%`. Łączna kara `74%` daje PT Bardzo trudny.
- Dopiero później stosujemy Suwak umiejętności oraz wpływ naturalnych wyników `1` i `20`.

## Struktura karty postaci

- Karta korzysta z natywnych zakładek ApplicationV2 dostępnych w Foundry 14.
- Zakładka `Główne` zawiera nazwę, współczynniki, rany oraz utrudnienia.
- Zakładka `Postać` zawiera dane osobowe, pochodzenie, profesję, specjalizację, Punkty Doświadczenia, sztuczki, cechy oraz notatki.
- Zakładka `Umiejętności` zawiera wszystkie standardowe i własne umiejętności.
- Zakładka `Ekwipunek` zawiera obciążenie, broń, amunicję oraz zwykłe przedmioty.
- Każda zakładka ma osobny plik Handlebars w `templates/actor/parts`.
- Podział dotyczy wyłącznie sposobu wyświetlania. Nie zmienia zapisanych danych Actora ani Itemów.

## Dane osobowe, sztuczki i cechy

- Ksywa postaci jest standardową nazwą dokumentu Actor w Foundry.
- Imię, nazwisko i Punkty Doświadczenia są zapisywane bezpośrednio w danych systemowych Actora.
- Actor przechowuje kod wybranego pochodzenia, profesji i specjalizacji, a ich nazwy oraz opisy pobiera z odpowiednich Compendiów.
- Obok wyborów katalogowych pozostają pola tekstowe, dzięki czemu można wpisać własny wariant pochodzenia, profesji albo specjalizacji.
- Compendia `Neuroshima: Pochodzenia`, `Neuroshima: Profesje` oraz `Neuroshima: Specjalizacje` są synchronizowane odpowiednio z zakładkami `ORIGIN`, `CLASS` i `SPECIALIZATION`.
- Stabilne kody wyborów przygotowują podstawę pod późniejsze automatyczne bonusy oraz dopasowywanie dostępnych cech i sztuczek.
- Opis postaci, reputacja oraz przyjaciele i kontakty są osobnymi polami notatek Actora.
- Sztuczki są osadzonymi Itemami typu `perk`, a cechy osadzonymi Itemami typu `trait`.
- Oba typy korzystają ze wspólnego modelu obejmującego kod źródłowy, zestaw zasad, wymagania, działanie i opis.
- Rozdzielenie typów umożliwia przygotowanie osobnych Compendiów na podstawie zakładek `PERK` i `TRAIT` arkusza referencyjnego.
- Compendium `Neuroshima: Sztuczki` jest synchronizowane z katalogiem utworzonym z zakładki `PERK`.
- Compendium `Neuroshima: Cechy` jest synchronizowane z katalogiem utworzonym z zakładki `TRAIT`.
- Arkusz zawiera dwa różne rekordy cechy `TRAIT_REPUTACJA`, przeznaczone dla Medyka i Najemnika. W katalogu ich kody rozszerzamy o wymaganie profesji, zachowując oryginalny kod w metadanych importu.
- Po dodaniu nowego podtypu dokumentu do `system.json` wymagany jest pełny restart serwera Foundry. Odświeżenie samej karty przeglądarki nie przeładowuje serwerowej listy dozwolonych typów.

## Katalog broni dystansowej i amunicji

- Źródłowe katalogi JSON zawierają dane z zakładek `RANGED` i `AMMO` arkusza referencyjnego.
- `sourceCode` identyfikuje dokładny wariant przedmiotu. Dla własnej broni i amunicji system generuje go automatycznie.
- `ammunitionSymbol` na amunicji określa rodzinę kompatybilności.
- `ammunitionCode` na broni wskazuje rodzinę amunicji przyjmowaną przez broń.
- Kilka wariantów amunicji może mieć różne kody źródłowe i ten sam symbol kompatybilności.
- Karty broni i amunicji pokazują listę znanych rodzin, ale pozwalają też wpisać nowy symbol.
- Na karcie postaci pokazujemy czytelną nazwę amunicji, zachowując techniczny symbol w danych.
- Aktualna zakładka `RANGED` nie zawiera kodów źródłowych. Istniejące kody zachowujemy w repozytorium, a rekordy arkusza dopasowujemy po unikalnej nazwie broni.
- Kolumnę `5E obrażenia` z zakładki `RANGED` świadomie pomijamy.
- Nowa broń otrzymuje stały kod źródłowy w repozytorium.

## Broń ręczna

- Broń ręczna jest osobnym typem Itemu `meleeWeapon`, niezależnym od broni dystansowej typu `weapon`.
- Compendium `Neuroshima: Broń ręczna` jest synchronizowane z katalogiem utworzonym z zakładki `MELEE` arkusza referencyjnego.
- Importujemy wyłącznie nazwane rekordy. Wiersze posiadające sam numer ID i pustą nazwę traktujemy jako niewypełnione rezerwy arkusza.
- Model przechowuje Punkty Przebicia, bonus w ataku, bonus w obronie, bonus przeciw wielu przeciwnikom, wymaganą Budowę oraz bonus do Inicjatywy.
- Profile obrażeń zachowujemy jako surowy tekst dla każdego progu Budowy. Arkusz używa niejednolitej i miejscami niepełnej notacji, dlatego na tym etapie nie normalizujemy jej automatycznie.
- Masa, cena, dostępność i opis nie występują w źródłowej zakładce. Pozostają edytowalnymi danymi konkretnego Itemu.
- Masa broni ręcznej jest doliczana do łącznego obciążenia postaci.

## Słowniki obrażeń i rodzajów ataku

- Zakładka `DAMAGE` definiuje osiem symboli obrażeń, ich nazwy, modyfikatory i opisy ran według lokacji.
- Zakładka `ATTACK` definiuje symbole rodzajów ataku i manewrów wraz z opisami.
- Na obecnym etapie dane te służą do wyświetlania zrozumiałych nazw na kartach.
- Samo zapisanie słowników nie uruchamia jeszcze mechaniki walki ani automatycznego zadawania ran.

## Choroby i leki

- Choroba jest Itemem typu `disease`, a lek Itemem typu `medicine`.
- Compendia `Neuroshima: Choroby` i `Neuroshima: Leki` są synchronizowane odpowiednio z zakładkami `DISEASE` i `MEDS`.
- Choroba przechowuje opis ogólny, trzy etapy, stan terminalny oraz opis leczenia.
- Kopia choroby osadzona w Actorze ma własny aktualny etap. Zmiana etapu nie modyfikuje wpisu wzorcowego w Compendium.
- Dla każdego etapu zachowujemy osobno krótkie podsumowanie zasad, opis fabularny i surowy kod efektu.
- Kody efektów chorób i leków nie są jeszcze wykonywane automatycznie. Arkusz zawiera je tylko w części rekordów, a ich składnia nie jest jednolita.
- Lek przechowuje kod powiązanej choroby, wielkość opakowania, aktualną liczbę dawek, cenę, dostępność, opis i czas działania.
- Interfejs pokazuje nazwy powiązanych chorób i leków. Stabilne kody pozostają ukrytym kluczem relacji i są widoczne wyłącznie w danych technicznych.
- Karta choroby oraz zakładka Zdrowie pobierają listę konkretnych leków z Compendium. Karta leku pozwala wybrać leczoną chorobę po nazwie.
- Trzy leki ogólne nie są związane z żadną konkretną chorobą. Jest to prawidłowy stan danych, a nie błąd importu.
- Użycie leku na karcie postaci zmniejsza liczbę dawek o jeden, lecz opisane działanie nadal rozstrzyga gracz lub MG.

## Plan pełnej implementacji

- Aktualny audyt braków, zakres docelowy i kolejność prac są zapisane w pliku
  `docs/plan-pelnej-implementacji.md`.
- Dwukierunkowa nawigacja między bronią i amunicją w Compendiach została
  zrealizowana. Karty uwzględniają również pasujące Itemy należące do Actora.
- Relację wyznaczamy przez zgodność `weapon.system.ammunitionCode` z
  `ammunition.system.ammunitionSymbol`.
- List kompatybilnych wpisów nie zapisujemy w katalogowych plikach JSON.
  Generujemy je z aktualnych indeksów Compendiów, aby nie duplikować danych
  i nie tworzyć nieaktualnych odnośników po synchronizacji.
- Kolejnym zrealizowanym fundamentem jest wspólny mechanizm trwałych i
  czasowych efektów oraz modyfikatorów.

## Efekty i modyfikatory

- Każdy Współczynnik ma trwałe pole ręcznego modyfikatora. Wartość końcowa to
  wartość bazowa, modyfikator ręczny i aktywne efekty dotyczące Współczynnika.
- Actor przechowuje efekty w `system.activeModifiers`. Każdy wpis ma własny
  identyfikator, nazwę źródła, zakres, wartość, stan włączenia i opcjonalny
  termin wygaśnięcia.
- Zakres `attribute.*` zmienia wartość Współczynnika, `skill.*` poziom
  Umiejętności, a `test.all` procentową wartość PT wszystkich testów.
- Dodatnia wartość Współczynnika lub Umiejętności jest premią. Dodatnia wartość
  procentowa testu jest karą, a ujemna ułatwieniem.
- Efekt po terminie nie jest usuwany. Pozostaje widoczny jako wygasły i nie
  wpływa na obliczenia; dzięki temu nie tracimy informacji o jego źródle.
- Zwykłe testy, Inicjatywa, strzały i test Odporności na ból pokazują źródła
  procentowych efektów. W oknie rzutu można zdecydować, czy je uwzględnić.
- Ręczne i aktywne premie do wartości wyłącza się na karcie, a nie w każdym
  oknie rzutu, ponieważ stanowią aktualną wartość postaci.
- Pełne 86 definicji z zakładki `EFFECT` jest synchronizowane do Kompendium
  `Neuroshima: Efekty` jako Itemy typu `effectDefinition`.
- 59 definicji jest jednoznacznych i obsługiwanych automatycznie: pięć kodów
  Współczynników oraz 54 kody testów konkretnych Umiejętności. Pozostałe 27
  definicji zachowuje opis i nie wykonuje się bez dodatkowej mechaniki.
- Kod `ATR_*` zmienia wartość Współczynnika bez odwracania znaku.
- Kod `SKILL_*` zmienia procentową trudność testu wskazanej Umiejętności, a nie
  jej poziom 0–20. Źródłowe `-30` oznacza karę 30%, dlatego silnik PT odwraca
  znak podczas interpretacji.
- Parser toleruje brak dwukropka w kilku istniejących wpisach chorób, np.
  `ATR_ZRE-4`, ale nie próbuje interpretować nieznanych fragmentów.
- Premie i kary z aktualnego etapu choroby są stosowane automatycznie. Zmiana
  etapu natychmiast zmienia aktywny zestaw modyfikatorów.
- Karta choroby pokazuje czytelną listę zmian dla każdego etapu, a karta Aktora
  pozwala czasowo wyłączyć lub ponownie włączyć ich wpływ na wyliczenia bez
  usuwania choroby albo zmiany jej danych źródłowych.
- Każdy etap choroby ma edytowalną listę liczbowych premii i utrudnień,
  oddzieloną od opisu fabularnego i dodatkowych zasad opisowych. Starsze
  rekordy bez kodów EFFECT otrzymują bezpieczne propozycje wyciągnięte z ich
  skrótu zasad; po pierwszej zmianie lista jest zapisywana jawnie na Itemie.
- Przycisk `Dodaj z Kompendium EFFECT` pozwala zastosować obsługiwaną definicję
  ręcznie, podając wartość źródłową i opcjonalny termin wygaśnięcia.

## Parametry pochodzeń, profesji, cech i sztuczek — 2026-09-08

- Katalogowe pochodzenie dodaje premię do wartości końcowej Współczynnika
  oraz testów; nie zmienia wartości bazowej. Zmiana lub wyczyszczenie wyboru
  usuwa poprzednią premię. Dotychczas ręcznie doliczoną premię należy odjąć
  od bazy, aby nie naliczyć jej dwukrotnie.
- `ORIGIN_UNKNOWN` udostępnia jawny wybór Współczynnika z premią +1.
- Parametry tła są zapisane w `scripts/catalogs/background-bonuses.mjs`;
  test sprawdza ich zgodność z lokalnymi katalogami pochodzeń i profesji.
  Profesje nie mają obecnie liczbowych bonusów w danych katalogowych.
- Na karcie cech i sztuczek sprawdzamy kody ORIGIN/CLASS oraz jednoznaczne
  progi Współczynników i standardowych Umiejętności zapisane jako `N+`.
  Sprawdzenie używa bieżących wartości końcowych i nie wyłącza efektów.
- Przeciągnięcie nowej sztuczki na kartę otwiera okno przed jej zapisaniem.
  Pokazuje spełnione wymagania, brakujące progi z obecną wartością oraz
  warunki wymagające oceny MG. Przy brakach można wybrać `Dodaj mimo to`
  albo `Nie dodawaj sztuczki`; przy spełnionych wymaganiach `Dodaj sztuczkę`.
  Zamknięcie okna anuluje dodawanie. Sortowanie własnych sztuczek nie pyta
  ponownie. Ręczne tworzenie pustej sztuczki również wymaga potwierdzenia;
  wymagania wpisane później są oceniane na karcie. Okno dotyczy dodawania
  przez kartę, nie zewnętrznych makr i importów.
- Nierozpoznane wymagania, alternatywy i warunki fabularne pozostają jawnie
  oznaczone do sprawdzenia przez MG. Rozpoznane kody EFFECT w polu działania
  korzystają ze wspólnego silnika; można wyłączyć ich naliczanie na Itemie.
- Większość katalogowych cech i sztuczek ma działanie opisowe. Wybór pakietów
  Umiejętności, manewry i efekty warunkowe wymagają kolejnych implementacji;
  ta zmiana nie oznacza pełnej automatyzacji wszystkich zdolności.

## Stałe premie cech — pierwszy zakres

Aktualizacja 2026-09-10: poniższy opis dokumentuje pierwszy zakres.
Nowszy stan (pakiety, płeć, Umysł kupca) i odłożone prace opisuje
[cechy-stan-i-pozostale-prace.md](cechy-stan-i-pozostale-prace.md).

- Jawne definicje w `scripts/effects/trait-bonuses.mjs` podłączają pięć cech
  z lokalnego katalogu TRAIT: Hazardzista (+2 do Zdolności manualnych),
  Doktor Quinn (Medycyna minimum 4), Koleś zwany koniem (Jeździectwo minimum 2),
  Swoje przeszedłem (Walka wręcz i Siła woli minimum 1) oraz Wyszkolenie
  (Broń strzelecka i Pirotechnika minimum 1).
- Poziom minimalny podnosi niewystarczającą bazę, lecz nie obniża wyższego
  poziomu i nie dodaje całej swojej wartości do już rozwiniętej Umiejętności.
  Ręczne modyfikatory nadal działają, w tym kary zmniejszające poziom końcowy.
- Bonusy są wyliczane bez zmiany bazy; są widoczne jako źródła na karcie
  i w testach oraz uwzględniane w wymaganiach sztuczek. Usunięcie cechy lub
  wyłączenie jej automatycznych premii usuwa wpływ. Duplikat tego samego kodu
  nie przyznaje premii drugi raz.
- Wcześniej ręcznie wpisaną premię Hazardzisty należy usunąć z bazy.
  Minimalne poziomy nie kumulują się z ręcznie wpisanym takim samym poziomem.
- Obecność cechy na Actorze oznacza jej przyznanie, także za zgodą MG mimo
  wymagań. Warunek postaci z opisu Doktor Quinn ocenia MG. Dodatkowe przerzuty
  i ułatwienie wierzchowca z cechy Koleś zwany koniem pozostają opisowe.
- Nie interpretujemy dowolnych liczb z tekstu jako stałych bonusów.
  Cechy wybierające pakiet oraz efekty sytuacyjne są kolejnym zakresem.

## Raport diagnostyczny walki

- Podczas walki karta Aktora udostępnia przycisk `Pobierz diagnostykę walki`.
  Zapisuje on plik JSON ze stanem rundy i segmentu, akcjami uczestników,
  amunicją, zacięciami, tokenami celu oraz wersją Foundry i systemu.
- Reset flag walki korzysta z operatora `ForcedDeletion` wymaganego przez
  Foundry VTT 14, zamiast ze starej składni kluczy `-=`.

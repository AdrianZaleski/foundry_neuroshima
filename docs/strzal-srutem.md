# Strzał śrutem

Wdrożono 2026-10-11. Źródło: Neuroshima 1.5, s. 188, ramka „Śrutówki”
(strona 189 pliku PDF). Opis katalogowy pomijał przedział do 10 m; został
uzupełniony na podstawie podręcznika.

## Obsługa

1. Wybierz „Strzel” z karty broni albo zadeklaruj strzał w walce.
2. Dla klasy SHOTGUN lub broni z oznaczeniem V okno warunków zawiera pole
   „Załadowany pocisk”: Śrut (domyślnie) albo Pojedynczy pocisk / breneka.
   Wybór opisuje faktycznie załadowany nabój; nie przeładowuje broni.
   Katalog amunicji nie rozdziela śrutu i breneki na osobne pozycje.
3. Przy obszarze śrutu odległości pochodzą z mapy. Bez mapy wpisz odległość
   ręcznie. Podgląd obrażeń działa niezależnie od modyfikatora zasięgu.
4. Wykonaj zwykły albo celowany strzał. Zużywa on jeden nabój.
   Przy celowaniu wybierz jedną udaną kość dla PS i lokacji całego trafienia;
   wyników kilku kości nie sumujemy.
5. System rozlicza ranę główną, potem kolejne draśnięcia: lokację, pancerz,
   Odporność na ból, zapis rany i zużycie Wytrzymałości pancerza.
   Powtarza te etapy dla każdej postaci w stożku, według jej odległości.
   Po zamknięciu okna wybierz „Dokończ rozliczenie śrutu” na karcie strzelca.
6. Dwuklik paska tytułu zwija i rozwija okno strzału. Ustawienia oraz lokalny
   podgląd stożka pozostają zachowane. Zwijanie działa też w oknach wyboru
   kości, wydawania Umiejętności, pancerza, lokacji, bólu i przytomności.

## Obrażenia

| Odległość | Rana główna przed pancerzem | Dodatkowe draśnięcia |
| --- | --- | --- |
| 0–2 m | Krytyczna | tyle, ile PS |
| ponad 2–5 m | Ciężka | tyle, ile PS |
| ponad 5–10 m | Lekka | tyle, ile PS |
| ponad 10–20 m | brak | tyle, ile PS |

Trafienie na styk (0 PS) do 10 m powoduje tylko ranę główną, a powyżej
10 m nie powoduje żadnej rany. Pudło ani naturalna 20 nie zadają obrażeń.
Zacięcie zachowuje nabój, tak jak pozostałe tryby strzelania.
Naturalna 20 zawsze powoduje zacięcie, również przy niezawodności 20
(„Pechowa 20-tka”, s. 183, PDF s. 184). Pozostałe wyniki uruchamiają
zacięcie po przekroczeniu progu niezawodności. Poprawka z 2026-10-12
obejmuje śrut, pojedyncze strzały i serie. Czat śrutu pokazuje przyczynę
oraz osobny rzut k20 na rodzaj zacięcia: 1–10 lekkie, 11–18 poważne,
19–20 krytyczne. Wynik jest zapisany przed zmianą broni, więc wznowienie
nie losuje go ponownie. Zacięcie blokuje kolejny strzał do jego usunięcia.
Przebicie Pancerza śrutu zawsze wynosi 0, niezależnie od pola PP broni.
Strzał breneką korzysta z dotychczasowych parametrów obrażeń i PP broni.

Pierwsze draśnięcie używa naturalnego wyniku wybranej kości; każde kolejne
wyniku o 1 mniejszego. Punkty Umiejętności zwiększają PS, ale nie zmieniają
początkowej lokacji. Przy wyniku poza tabelą 1–19 potrzebna jest lokacja
uzgodniona z MG — system jej nie zawija ani nie ogranicza do głowy.
Od 2026-10-13 okno nie podpowiada domyślnie głowy: wymaga świadomego
wyboru lokacji. Ramka „Śrutówki” nie wyjaśnia wyników poniżej 1.
Przykład: 4 na kości i 8 PS daje lokacje draśnięć 4, 3, 2, 1, 0, -1,
-2, -3. Dwa trafienia (2 i 1) trafiają w głowę z tabeli; cztery ostatnie
wymagają rozstrzygnięcia MG. Na dystansie 4,14 m jest to łącznie jedna
rana Ciężka i osiem draśnięć przed pancerzem i premią za trafienie w głowę.

## Obszar na mapie — 2026-10-11

Okno strzału śrutem pokazuje lokalny stożek rozpoczynający się w środku tokenu
strzelca, z czterema kolorowymi strefami 2/5/10/20 m i osią kierunku ostrzału.
Domyślny kąt 60° jest umowną wartością zatwierdzoną przez użytkownika;
diagram na s. 188 nie podaje kąta liczbowo. Można ustawić 1–180°.

- „Kieruj na cel” ustawia i śledzi kierunek do wybranego tokenu.
- „Wskaż kierunek na mapie” przyjmuje następne kliknięcie; Escape anuluje
  wskazywanie. Kierunek można też wpisać liczbowo: 0° w prawo, 90° w dół.
- Podgląd podąża za pozycją strzelca; zmiana na brenekę lub zamknięcie okna
  usuwa lokalny rysunek i jego nasłuchiwanie zdarzeń.
- „Zapisz obszar dla wszystkich” tworzy cztery Regiony Foundry v14.
  Kolejny zapis aktualizuje własny obszar tej postaci i tokenu, zamiast
  tworzyć następne kopie. „Usuń zapisany obszar” usuwa tylko te Regiony.
  Wymagane jest uprawnienie REGION_CREATE; lokalny podgląd go nie wymaga.
- Zapisany obszar pozostaje w zapisanej pozycji, również po zamknięciu okna
  i ruchu tokenów. Ponowny zapis odświeża wszystkie cztery strefy.

Lista pokazuje widoczne postacie, których środki mieszczą się w stożku,
oraz odległości i odpowiadające im strefy obrażeń. MG widzi również tokeny
ukryte; ich nazw nie zapisujemy do publicznej wiadomości lub akcji.
Tokeny na krawędzi, ściany, osłony i wysokość rozpatruje MG. Jest to geometria
w rzucie z góry, bez automatycznego przycinania do ścian.

Geometria używa odległości euklidesowej i skali sceny (metry, stopy, jardy,
kilometry; własne/puste jednostki traktowane są jak metry). Każda strefa jest
wycinkiem koła, niezależnie od ustawień przekątnych i szablonów Foundry.
Przy aktywnym obszarze pole dystansu jest tylko do odczytu: zarówno test,
jak i obrażenia używają skali mapy. Po przełączeniu na brenekę można znów
edytować dystans. Cel główny poza stożkiem nie otrzymuje obrażeń; okno
ostrzega, że jego warunki nadal służą do wspólnego testu strzału.

W akcji zachowujemy kierunek, kąt, cele i ich odległości z chwili zatwierdzenia
warunków. Późniejszy ruch tokenów lub zmiana mapy nie zmienia rozpoczętego
rozliczenia. Zapisane Regiony są ilustracją: nie uruchamiają obrażeń przy
wejściu tokenu i nie ograniczają ruchu.

## Wszystkie postacie w stożku — 2026-10-12

Zgodnie z decyzją użytkownika udany strzał obejmuje wszystkie postacie
w obszarze, także sojuszników i nieprzytomnych. Przyjęta interpretacja:
jeden test według warunków wybranego celu, jeden wydatek Umiejętności,
jedna kość trafienia i wspólne PS dla wszystkich. Ramka podręcznika podaje
obrażenia według dystansu, lecz nie określa osobnych testów dla wielu celów.
Lokacje wynikają ze wspólnej kości, natomiast pancerz, testy bólu i rany
rozliczane są osobno. Ręcznie wybrana lokacja dotyczy tylko głównego celu.
Jeden strzał zużywa jeden nabój, niezależnie od liczby postaci.

MG może odznaczyć postać na liście, np. za całkowitą osłoną. Ściany nie
przycinają automatycznie stożka. Strzelec jest pomijany; kilka powiązanych
tokenów tej samej postaci liczy się raz, według najbliższego niewykluczonego
tokenu. Niepowiązane tokeny mają własne karty i liczą się osobno.

Ukryte postacie także są objęte rozliczeniem. Ich nazwy, wyniki bólu,
przytomności i podsumowania otrzymuje tylko MG. Jeśli gracz nie ma prawa
zmienić karty celu, pozostałe dostępne cele są rozliczane, a MG kończy
resztę przez „Dokończ rozliczenie śrutu” na karcie strzelca.

## Przyjęte rozstrzygnięcia i granice

- Rana główna stosuje zwykłą lokację pojedynczego strzału, również lokację
  wybraną przed rzutem. Draśnięcia zachowują sekwencję z kości opisaną w ramce,
  nawet przy zadeklarowanym miejscu trafienia. Informacja jest widoczna w oknie.
- Każde trafienie stosuje istniejące zasady pancerza oraz podniesienia obrażeń
  głowy o jeden poziom. Dlatego draśnięcie w głowę może stać się raną Lekką.
  Pancerz zużywa się kolejno: najpierw rana główna, następnie draśnięcia.
- Podręcznik podaje obrażenia do 20 m, choć tabela zasięgu śrutówek ma również
  dalszy przedział. Powyżej 20 m automatyczne rozliczenie śrutu jest blokowane
  z informacją o potrzebie rozstrzygnięcia MG; system nie wymyśla obrażeń.
- Bez dostępnego obszaru mapy zachowany jest tryb jednego celu z ręcznym
  dystansem. Rozpoczęte przed aktualizacją strzały zachowują dawny plan ran.
- Wybór śrutu jest dostępny przy pojedynczym strzale i celowaniu. Seria,
  ogień ciągły oraz jednoczesne użycie kilku spustów ze śrutem nie należą do
  tego etapu. Nie automatyzujemy specjalnych odmian amunicji.

## Zabezpieczenia i sprawdzenie

Wynik rzutu i plan ran są zapisane w akcji. Pobranie naboju oraz potwierdzenie
wystrzału zapisują się razem. Każda rana ma stały identyfikator i zapis postępu,
a zużycie pancerza własne potwierdzenie. Wznowienie nie powtarza zapisanych ran,
testów bólu ani pobrania naboju. Po oddaniu strzału nie można anulować jego
nierozliczonych obrażeń ani zmienić broni lub celu akcji.

Nieprzytomność celu nie blokuje ran ani testów bólu. Strzelec, który stracił
przytomność już po wystrzale, może jedynie dokończyć zapis skutków tego strzału;
nowa akcja pozostaje zablokowana do zdjęcia nieprzytomności.

Testy: `tools/test-buckshot.mjs`, `tools/test-buckshot-area.mjs`,
`tools/test-buckshot-targets.mjs`; podgląd przeglądarkowy z arkuszem stylów
Foundry: aktualizacja odległości, przełączenie pocisku, utrzymanie focusu,
dostęp do czatu, szerokości 680/436 px i przycisk rzutu przy wysokości 650 px.
Obszar dodatkowo sprawdzony w przeglądarce z biblioteką PIXI z Foundry:
kierunek myszą, ruch tokenu, zapis/aktualizacja/usuwanie Regionów, ukryte
postacie, uprawnienia, przełączanie śrut/breneka i sprzątanie podglądu.
Sprawdzono także wykluczenia MG, zachowanie focusu, odległości z mapy oraz
zwijanie i rozwijanie przy użyciu metod ramki z zainstalowanego Foundry v14.
To kontrola w środowisku testowym, bez wykonywania strzałów w świecie użytkownika.

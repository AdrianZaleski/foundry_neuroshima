# Serie i ogień ciągły — aktualizacja 2026-10-10

Źródło: „Neuroshima — Podręcznik Podstawowy 1.5”, drukowane s. 189–191
(strony PDF 190–192), odczytane z lokalnego skanu podręcznika.

## Obsługa

Na karcie wybierz **Strzel** przy gotowej broni w dłoniach. Broń z trybem
`A` i dodatnią szybkostrzelnością udostępnia trzy dodatkowe opcje.
`X` to pole „Szybkostrzelność” broni.

| Tryb | Czas | Naboje w kolejnych segmentach | Łącznie |
|---|---|---|---|
| Krótka seria | 1 segment | X | X |
| Długa seria | 2 segmenty | X, 2X | 3X |
| Ogień ciągły | 3 segmenty | X, 2X, 3X | 6X |

Wybór pokazuje faktyczną liczbę dostępnych nabojów. Pusty magazynek kończy
akcję po wystrzeleniu reszty amunicji. Tryby są również w katalogu akcji.
Samo oznaczenie `B` nie udostępnia powyższych trybów `A`; udostępnia osobną
serię trzystrzałową opisaną poniżej.

### Seria trzystrzałowa B — 2026-10-10

Broń z oznaczeniem `B` w „Rodzajach ataku” udostępnia **Serię trzystrzałową
(B)** w oknie **Strzel** i w katalogu akcji. Koszt wynosi 1 segment,
liczba pocisków to `min(3, naboje w broni)`. Szybkostrzelność trybu A
nie wpływa na ten koszt; B działa również przy zerowym polu szybkostrzelności.
Sam tryb A nie uprawnia do użycia B. Przy obu oznaczeniach dostępne są oba
rodzaje serii. Opis na karcie podpowiada dostępność B.

Znaczenie symbolu potwierdza importowany wpis `ATTACK_BURST` w katalogu
rodzajów ataku. Do rozliczenia zastosowano wspólne zasady krótkiej serii
z drukowanych s. 188–190 podręcznika: jeden k20, Broń maszynowa, maksymalnie
PS+1 trafień, przesuwanie lokacji i osobna rana za każdy trafiający pocisk.
Jest to zastosowanie reguły ogólnej do stałej liczby trzech pocisków;
nie dodano osobnych premii ani innych kości dla B.

Zasięg, warunki, kary, punkty Umiejętności, pancerz i zacięcia korzystają
z istniejącej obsługi serii. B nie udostępnia korekty i przenoszenia ognia
ani wariantów celowania serią. Anulowanie warunków niczego nie zużywa;
wznowienie zapisanych obrażeń nie powtarza rzutu ani pobrania amunicji.
Zacięcie rozlicza się dotychczasową zasadą bez wystrzału i bez utraty nabojów.

Weryfikacja: osobne testy B obejmują gotowość, dostępność A/B, magazynki
z 1/2/3+ nabojami, trafienie na styk, pudło, lokacje, rany, zacięcie,
nieprzytomność, anulowanie, wznowienie obrażeń, podwójne kliknięcie i wejście
przez obie listy akcji. Menu sprawdzono w przeglądarce przy 560 i 436 px.

Domyślną pozycją okna „Zadeklaruj akcję” jest zwykły Strzał. Serie są
wyszarzone, gdy żadna gotowa broń w dłoniach nie ma trybu A i dodatniej
szybkostrzelności. Brak obsługi serii nie oznacza braku gotowości do strzału
pojedynczego. Przykładowy katalogowy „AK (Kałasz)” ma obecnie zapisane `S`;
ta poprawka interfejsu nie zmienia danych katalogowych ani egzemplarzy.

Po deklaracji wybierz warunki strzału. Seria używa Zręczności i Broni
maszynowej oraz **jednego k20 na całą akcję**, rzucanego w pierwszym
segmencie. Punkty Umiejętności wydaje się raz ze wspólnej puli rundy.
Warunki i wynik zostają zapisane; kolejne segmenty kontynuują ten sam test.
Automatycznie uwzględniamy katalogowy kod `WEAPON_AUTO_PENALTY:N`.

Sukces daje maksymalnie PS+1 trafień, ograniczonych liczbą pocisków.
Każdy kolejny pocisk pogarsza wynik o 1 i zwiększa wynik lokacji o 1,
również po przejściu do następnego segmentu. Naturalna 20 nie trafia.
Zadeklarowana wcześniej konkretna lokacja zostaje zachowana dla trafień.
Wynik lokacji ponad tabelą 1–19 wymaga jawnego wskazania lokacji przez MG.

Pociski rozliczamy kolejno: osłona pancerza, Redukcja i PP, rana, test bólu,
utrata Wytrzymałości. Zniszczony pancerz nie chroni przed następnym pociskiem.
Każde trafienie tworzy osobną ranę i korzysta z istniejącej obsługi
zachowania przytomności. Zacięcie używa dotychczasowego mechanizmu systemu.

Tracker rozlicza kolejną porcję pocisków podczas następnej kolejki strzelca.
Akcja może przejść przez granicę rundy. Na karcie widać sumę wystrzelonych
nabojów i trafień; czat pokazuje wynik każdego segmentu. **Przerwij dalszy
ogień** zachowuje dotychczasowe skutki i kończy dalsze strzelanie.

Zamknięty test bólu zostawia oczekujące obrażenia. Przycisk **Rozlicz pociski
bieżącego segmentu** wznawia je bez ponownego pobrania amunicji ani tworzenia
zapisanych już ran. Po zapisaniu wyniku bólu nie rzucamy go ponownie.
Jeśli gracz nie ma uprawnień do celu, MG wznawia rozliczenie na karcie
strzelca. Tracker czeka na dokończenie skutków już oddanych pocisków.

## Korygowanie i przenoszenie ognia

Regułę dodatkową z drukowanej s. 189 włącza checkbox **Korygowanie
i przenoszenie ognia** w warunkach długiej serii lub ognia ciągłego.
Pozostaje jeden rzut na całą serię i jednorazowe wydanie punktów Umiejętności.
Krótka seria zachowuje dotychczasowe rozliczenie bez tego wariantu.

Po rzucie, przed oddaniem pocisków każdego segmentu, pojawia się niemodalne
okno **Kierowanie ogniem**. Można nadal korzystać z czatu i pozostałych okien.

1. Wybierz cel i liczbę pocisków w odcinku. Domyślnie cały segment jest
   skierowany do dotychczasowego celu, z włączoną korektą chybionego ognia.
2. Jeśli przenosisz ogień, wybierz **Warunki celu**, sprawdź odległość,
   postawę, osłonę i lokację, a następnie zapisz warunki. Nie ma nowego rzutu.
   Pole **PP za przeniesienie** uzupełnij kosztem uzgodnionym z MG, także gdy
   wynosi 0. Podręcznik sugeruje orientacyjnie 1 PP na 5° obrotu lufy;
   kąt nie jest automatycznie mierzony z mapy.
3. **Dodaj odcinek** odkłada część segmentu do planu, pozwalając pozostałe
   pociski skierować do kolejnego celu. **Cofnij odcinek** usuwa ostatnią
   część planu. Można rozdzielić jeden segment między kilka celów.
4. **Wystrzel segment** zatwierdza plan obejmujący wszystkie pociski
   segmentu. Dopiero teraz odejmowana jest amunicja i rozliczane są obrażenia.

Podgląd na żywo pokazuje liczbę trafień przed pancerzem, pociski korekty,
pozostałe chybienia, odrobione PP i wynik po odcinku. Czat zapisuje cele,
koszty przeniesienia, korektę oraz skutki każdego trafienia.

### Rozliczenie i przyjęte interpretacje

- Odrobienie 1 PP kosztuje 3 pociski. Te pociski nie pogarszają dodatkowo
  celności. Przykład podręcznika: wynik 12 przy progu 10, seria 12 pocisków
  — trafienia pociskami 7 i 11; pozostałe służą korekcie.
- Limit odrobionych PP to `max(0, Budowa + Broń maszynowa − wymagana Budowa
  broni)`, ustalony przy rozpoczęciu serii. W implementacji jest wspólny
  dla całej serii, również po zmianie celu.
- Zgodnie z wyborem użytkownika nowy cel zaczyna od PP przypisanych przez
  MG, powiększonych o spadek progu trafienia wynikający z trudniejszych
  warunków. Zapas PS poprzedniego celu nie przechodzi na nowy cel.
  Łatwiejsze warunki nie odejmują kosztu przydzielonego przez MG.
- Niedokończona korekta (1 lub 2 pociski z wymaganych 3) przechodzi między
  segmentami ognia do tego samego celu. Zmiana celu ją przerywa.
- Dla lokacji przyjęto, że korekta obniża o 1 również przesuwający się
  wynik lokacji; przeniesienie przesuwa go o zmianę wyniku testu. Podręcznik
  nie rozpisuje osobnego przykładu lokacji po korekcie. Zadeklarowana lokacja
  danego celu ma pierwszeństwo, a wynik poza tabelą wymaga decyzji MG.
- Naturalnej 20 nie można naprawić korektą. Zacięcia, brak amunicji oraz
  nieprzytomność strzelca nadal zatrzymują dalszy ogień.

Zamknięcie planu zachowuje już wykonany rzut i wydane punkty Umiejętności,
ale odrzuca niezatwierdzone odcinki, bez zużycia amunicji i zadania ran.
Wznowienie korzysta z tego samego wyniku. Zatwierdzone trafienia przechowują
tożsamość swoich celów, dzięki czemu wznowienie po przerwaniu rozliczenia
nie przenosi ran na inną postać i nie pobiera amunicji drugi raz.
Rany i testy bólu celu pozostają obsługiwane dotychczasowym mechanizmem.

## Zakres i dalsze prace

Dodatkowe warianty celowania serią oraz opcjonalne
alternatywne liczby kości pozostają do osobnego wdrożenia. Nie rozszerzamy
skutków ran kończyn. Cel musi mieć kartę postaci.

Testy obejmują koszty wszystkich trybów, przejście między rundami, limity
amunicji, punkty Umiejętności, lokacje, osobne rany, zużywanie pancerza,
zacięcia, przerwanie, zamknięte okno bólu, uprawnienia oraz wznowienie po
błędzie końcowego zapisu. Podgląd okna sprawdzono przy szerokości 560 i 436 px.
Korektę sprawdzono na przykładzie z podręcznika i na granicy segmentów,
a zmianę celów także dla osobnych ran, pancerza nowego celu i wznowienia po
błędzie zapisu. Formularze i ich rzeczywiste procedury obsługi przetestowano
w przeglądarce przy szerokościach 680/436 px oraz wysokości okna 650 px:
podział segmentu, nowe warunki, podgląd, cofnięcie i anulowanie planu.
Pełna weryfikacja sesji z oddzielnym klientem gracza i MG pozostaje testem
użytkowym w Foundry.

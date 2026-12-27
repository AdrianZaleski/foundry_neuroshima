# Rozwój za PD — 2026-09-10

## Źródła kosztów

Tabela „Rozwój Bohatera” z przesłanego zdjęcia podręcznika ma pierwszeństwo.
Zakup Umiejętności: 200 PD. Kolejne poziomy 2–12 kosztują odpowiednio:
60, 90, 200, 250, 300, 350, 800, 900, 1000, 1100, 2400 PD.
Powyżej 12: nowy poziom × 200.

Współczynniki: poziomy 6–15 kosztują poziom × 100, poziomy 16–19 × 200.
Poziom 20 kosztuje 6000 według `karta_roll20_Neuroshima/Umiejetnosci.html`;
zdjęcie podaje formułę × 300 dla poziomów powyżej 20. Koszty do poziomu 5
nie są podane, więc zakupów tych nie udostępniamy.

Specjalizacja pochodzi z wiersza Roll20: pierwszy poziom nadal 200,
podniesienia kosztują 80% ceny zwykłej. Zwykły wiersz Roll20 ma błędnie
przesunięte liczby, więc nie stanowi źródła kosztów niespecjalizowanych.

## Działanie

- Zakładka Postać: zakup rozwoju z podglądem ceny i potwierdzeniem.
- Kupujemy jeden poziom bazy. Efekty i premie cech nie są nadpisywane.
  Jest to przyjęty model implementacji; zdjęcie nie określa osobno sposobu
  wyceny poziomów otrzymanych z cech.
- Saldo, baza i wpis historii są przesyłane jednym wywołaniem Actor.update.
- Brak PD, brak ceny i zmiana wyceny podczas potwierdzania blokują zakup.
- Dana Umiejętność lub Współczynnik może wzrosnąć raz po danej sesji.
  MG ręcznie otwiera kolejną sesję rozwoju dla konkretnego Actora.
- Historia zachowuje poprzedni i nowy poziom, cenę, saldo, użytkownika,
  czas i numer sesji. Nie kasujemy jej przy otwarciu kolejnej sesji.
- Nauka nowej Umiejętności i nauczyciel są uzgadniani z MG; okno o tym
  przypomina. Nie wyznaczamy automatycznie czasu nauki.
- Bezpośrednia ręczna edycja bazy i PD nadal działa jako korekta.
  Nie jest zakupem i nie zapisuje wpisu historii rozwoju.
- Zakup sztuczek i Reputacji wdrożono 2026-11-06; obsługa poniżej.
- Blokada równoległych okien działa w obrębie klienta. Jednoczesne zakupy
  tej samej postaci z dwóch klientów nie mają serwerowej blokady transakcji.

## Sprawdzenie w grze

Nadać testowej postaci 300 PD, kupić nową Umiejętność za 200, sprawdzić
poziom 1, saldo 100 i historię. Ponowny rozwój tej Umiejętności powinien
być niedostępny do otwarcia kolejnej sesji przez MG. Sprawdzić też anulowanie
zakupu, brak PD i koszt poziomu 2 w Specjalizacji (48 PD).

## Domknięcie rozwoju — 2026-11-06

Ponownie sprawdzono podręcznik podstawowy 1.5: s. 128 (Reputacja według
miejsc) i s. 231 (tabela cen i limity); w lokalnym PDF strony 129 i 232.

- Postać → Rozwój za PD: osobne przyciski zakupu poziomu, sztuczki oraz PR.
- Sztuczka kosztuje 200 PD, najwyżej jedna kupiona po sesji. Wybór korzysta
  z kompendiów albo własnego wpisu oraz podglądu opisu i wymagań.
  Po sprawdzeniu wymagań następuje osobne potwierdzenie kosztu i salda.
- Gracz nie kupi sztuczki z niespełnionymi lub nierozpoznanymi wymaganiami.
  MG może zatwierdzić jawny wyjątek w dotychczasowym oknie wymagań.
- Zwykłe „Dodaj sztuczkę” pozostaje dodawaniem bez PD dla tworzenia postaci
  i korekt; nie jest zakupem rozwoju ani nie zużywa limitu zakupów.
- Reputacja ma osobne wpisy: miejsce/kraina oraz liczba PR. Nie przeliczamy
  starych notatek na punkty i nie zgadujemy miejsca pochodzenia.
- 1 PR kosztuje 25 PD. Można kupić kilka naraz. Limit 5 PR obejmuje łącznie
  zakupy i nagrody MG we wszystkich miejscach po danej sesji.
- MG w tym samym oknie może przyznać PR bez PD lub ustawić stan miejsca
  jako korektę/tworzenie postaci. Korekta ma osobny rodzaj historii i nie
  zwalnia już wykorzystanego limitu. Początkowe 1 PR w miejscu pochodzenia
  wprowadza MG korektą po uzgodnieniu miejsca.
- Nowa sesja rozwoju zwalnia limity, zachowując punkty i historię. Przełącznik
  wyłączania limitu podniesień dotyczy wyłącznie Umiejętności/Współczynników.
- PD, PR i historia są zapisywane razem. Sztuczka jest osadzonym Itemem,
  dlatego wymaga osobnego utworzenia; błąd późniejszego rozliczenia powoduje
  próbę jej usunięcia. Jeśli cofnięcie także zawiedzie, komunikat nakazuje
  sprawdzenie karty przez MG przed ponowną próbą.
- Podgląd kosztu jest ponownie sprawdzany przed zapisem. Wspólna blokada
  obejmuje wszystkie zakupy i przejście do następnej sesji na jednym kliencie;
  nie jest transakcją serwerową pomiędzy niezależnymi klientami.
- Zakres nie automatyzuje testów rozpoznania postaci ani premii PR ze sprzętu;
  to mechanika wykorzystania Reputacji, poza rozliczaniem rozwoju.

Test ręczny po odświeżeniu Foundry: kupić sztuczkę przy 300 PD (saldo 100),
spróbować kupić drugą po tej samej sesji, następnie przyznać 3 PR w Teksasie
i kupić 2 w Detroit za 50 PD. Kolejny PR ma być zablokowany do nowej sesji.
Sprawdzić anulowanie podglądu, wymagania sztuczki i historię obu miejsc.
Nowy zakres przeszedł testy automatyczne oraz próbę w Foundry w Chrome
w świecie „Neuroshima Dev”. Na osobnej postaci potwierdzono koszt sztuczki,
blokadę drugiej sztuczki w tej samej sesji oraz wspólny limit 5 PR dla
zakupów i nagród MG z różnych miejsc. W kolejnej sesji ponownie kupiono
sztuczkę i PR. Po odświeżeniu zachowały się saldo, obie sztuczki, PR według
miejsc i wszystkie pięć wpisów historii.

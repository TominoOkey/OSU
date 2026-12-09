# Studovna

Přehlednější, modulární verze studijního webu. Zachovává všech pět předmětů a všech **810 původních otázek/karet**. HTML obsahuje jen strukturu stránky, vzhled je v `assets/style.css`, logika v `assets/app.js` a obsah předmětů v samostatných JSON souborech ve složce `data/`.

## Spuštění

Protože prohlížeče blokují načítání oddělených JSON souborů při otevření přes `file://`, spusť lokální server v této složce:

```sh
cd OSU
python3 -m http.server 8000
```

Pak otevři <http://localhost:8000>. Server ukončíš klávesami `Ctrl+C`.

## Co umí

- úvodní knihovna předmětů s počty otázek a vlastním postupem,
- kvíz s výběrem více okruhů, filtrem typu a stavu otázky, přeskakováním, návratem, skokem na číslo, postupným či náhodným pořadím a mícháním odpovědí,
- kartičky s volitelnými možnostmi A–D na přední straně, záložkami, navigací a hodnocením „neumím / těžké / umím“,
- test nanečisto s volbou počtu otázek, výběrem slabých míst, časovým limitem, navigací, výsledkem a rozborem chyb,
- přehled s vyhledáváním, volitelným skrytím odpovědí, tiskem a záložkami,
- průběžnou úspěšnost, aktuální i nejlepší sérii a počty pokusů a chyb po jednotlivých otázkách,
- přehled nejslabších otázek a úspěšnosti podle okruhů, JSON import/export a vynulování postupu,
- automatické ukládání postupu a tmavý režim v prohlížeči,
- přizpůsobení mobilům, sémantické ovládací prvky a základní ovládání klávesnicí.

## Struktura

```text
OSU/
├── index.html
├── assets/
│   ├── app.js
│   └── style.css
├── data/
│   ├── ana.json
│   ├── hry.json
│   ├── htk.json
│   ├── ppo.json
│   └── sml.json
└── README.md
```

Původní web používá samostatné HTML stránky s opakovaným rozhraním, styly a JavaScriptem (celkem přes 20 tisíc řádků). Nová aplikace má společný základ a data mimo vykreslovací kód, takže úprava kvízu nebo vzhledu se provádí na jednom místě. Výběrové otázky zachovávají možnosti, správné odpovědi a poznámky; otevřené karty zachovávají původní odpovědi. Nový postup ukládá celkový počet pokusů, správných a chybných odpovědí, aktuální sérii, nejlepší sérii a historii po každé otázce. Import postup slučuje s tím, co je uložené v prohlížeči.

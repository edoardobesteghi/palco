# The Beats, Hong Kong

Esempio complementare per provare l'importazione di una lista reale di posti. La sala dell'East Kowloon Cultural Centre ospita concerti amplificati. Nella configurazione a palco frontale l'operatore pubblica una capienza di **120 posti**, comprese **4 postazioni per sedie a rotelle**. [Sala](https://www.ekcc.hk/en/hiring/the-beats/) · [Scheda tecnica, pag. 2](https://www.ekcc.hk/documents/venue_detail/hiring/the-beats/index/TechInfo/ekcc-be-lfe.pdf#page=2)

Apri **the-beats.palco.json** in Palco per esplorare gli otto gruppi di sedute. Il file incorpora **the-beats.png**, disegnato a partire dal CSV. Per provare l'editor da zero, apri la PNG da sola.

| Fila | A | B | C | D | E | F | G | H | Totale |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Posizioni pubbliche | 11 | 16 | 15 | 14 | 15 | 16 | 15 | 18 | **120** |

Il CSV originale contiene 122 record. Il conteggio esclude le due posizioni «X» riservate alla gestione all'inizio della fila D. Nella PNG la prima posizione pubblica della D porta il numero stampato 3. Palco assegna numeri progressivi a ogni fila, quindi nella D i numeri dell'app 1–14 corrispondono ai numeri stampati 3–16. In A la PNG rappresenta con «W» le quattro postazioni per sedie a rotelle. I numeri associati a queste nel CSV sono inferiti. Nel visualizzatore 3D anche le postazioni W sono raffigurate con una sedia convenzionale.

## Cosa misura l'esempio

La scheda tecnica riporta 11,00 m tra le pareti e 14,50 m di profondità a sedute retratte. Abbiamo usato queste misure come rettangolo di riferimento anche a sedute dispiegate. Per rendere il disegno riproducibile, la prima fila si trova a 5,20 m dall'origine, il passo delle sedute è 0,48 m, quello delle file 0,93 m e il dislivello ipotizzato è 0,16 m per fila. Il palco ipotizzato misura 7,20 × 2,00 m ed è alto 0,65 m. Orientamento frontale, ordine delle file, sequenza dei posti e contrassegni vengono dal dataset. Centratura, forma rettilinea, perimetro, palco e distanze di visione sono approssimazioni. Le postazioni W hanno la stessa larghezza convenzionale degli altri simboli.

Il test verifica conteggi, registrazione di PNG e JSON e posizione dei 120 simboli. La PNG è generata dalla stessa lista del JSON, quindi permette di verificare la conversione interna. L'accuratezza delle viste dalla sala richiede quote e riferimenti indipendenti.

## Riproduzione

Dalla directory di questo esempio, con Python 3 e Pillow 13.0.0, esegui i due comandi. Lo script verifica il digest SHA-256 del CSV prima di scrivere i risultati. Il font predefinito è incluso in Pillow.

```sh
python3 build.py
python3 test_case.py
```

Per riprendere da GitHub gli stessi byte del CSV incluso, il permalink fissa il commit. SHA-256 del file originale con BOM UTF-8 e terminatori CRLF: `5b20d1e22902dfee004ae7421fea9f76f8b5c8097c729f73d9fe61f90637eb01`. [CSV originale](https://github.com/dennismywu/hkperf-venue-seats/blob/e028207110487d1e2e9cda2a75814fe20ccfc1b5/data/ekcc-beats.csv) · [Metadati e fonti dell'autore](https://github.com/dennismywu/hkperf-venue-seats/blob/e028207110487d1e2e9cda2a75814fe20ccfc1b5/data/ekcc-beats.json)

## Attribuzione

«HK Venue Seats (hkperf-venue-seats), by Dennis Wu, CC BY 4.0». Il CSV è riprodotto integralmente. Abbiamo aggregato i posti pubblici per fila e generato geometria, PNG e JSON. La licenza originale è inclusa in `source/LICENSE-DATA`. [Progetto](https://code.denniswu.org/hkperf-venue-seats/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

«Seat facts compiled from the seating plan published by the Leisure and Cultural Services Department, HKSAR Government.» La tavola dell'operatore è consultabile presso la fonte. [Riferimento LCSD, T5-v4](https://www.ekcc.hk/documents/venue_detail/hiring/the-beats/index/SeatsPlan-T5.pdf)

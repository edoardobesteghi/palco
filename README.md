# Palco · Vista dal posto

Prototipo per simulare la vista del palco o dello schermo da una seduta o da un punto del parterre. Arena Lumen e Cinema Iris sono due sale sintetiche. La geometria e le planimetrie sono salvate nel browser.

La [demo standalone](Palco.html) include il lettore PDF. Il [caso di Toronto](examples/toronto-opera-house.json) è una configurazione importabile basata su misure pubblicate. [Fonti e ipotesi](examples/README.md).

Dal posto selezionato si può ruotare lo sguardo trascinando la scena con il mouse o con un dito. Le frecce della tastiera e i controlli sotto la vista agiscono sui due assi. **Ricentra** o **Home** ripristinano l’inquadratura verso il palco. La rotazione arriva a 85° per lato e a 50° sopra o sotto l’inquadratura iniziale.

## Dalla planimetria alla sala

Apri **Carica pianta** per importare un disegno o un progetto già pronto. La [cartella di prova](Piante-Palco.zip) contiene sei piante di teatri, sale da concerto e cinema con riferimenti di calibrazione. La [guida per i tester](docs/guida-tester.md) propone due prove complete, un concerto in piedi a Toronto e una sala cinematografica a Londra.

1. Importa una pianta orientata con il palco in alto. I formati supportati sono PNG, JPG, WebP e PDF (prima pagina). Per i disegni CAD è richiesta un’esportazione PDF.
2. Calibra la scala con una distanza nota in metri tra due punti del disegno.
3. Definisci ogni fila tramite gli estremi, il numero di posti e la quota. Per una gradinata regolare imposta interasse e dislivello tra file. Il parterre è un rettangolo definito da due vertici opposti.
4. Posiziona il centro del palco o dello schermo e specifica larghezza, profondità e altezza in metri.
5. Esporta la configurazione in JSON. Il file include la pianta e consente di riusare la stessa sala per allestimenti diversi.

## Geometria e limiti

La posizione di ogni seduta è interpolata tra i due estremi della fila. La vista usa una camera prospettica a 1,18 m sopra la quota della seduta o a 1,65 m per uno spettatore in piedi. L'angolo laterale misura lo scostamento dall'asse del palco. La distanza è misurata sul piano orizzontale fino al suo centro.

La precisione dipende dalla scala e dalle altezze indicate dall'operatore. La pianta resta uno sfondo e le file sono rettilinee. Luci, pubblico, pareti e scenografia sono illustrativi. Pilastri, ringhiere e ostacoli specifici della venue richiedono un rilievo e una modellazione aggiuntiva. Per valutare una sala reale, confronta la vista centrale, una laterale e una posteriore con foto scattate dagli stessi punti.

## Sviluppo

Il sito statico si trova in `dist/`. JavaScript, SVG e Canvas gestiscono rispettivamente stato, mappa e prospettiva. PDF.js e le relative licenze sono in `dist/vendor/pdfjs/`. Per provare il sito in locale con Python 3, esegui dalla radice di questo progetto:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Apri <http://127.0.0.1:8000>. Per verificare la geometria con Node.js:

```sh
node --test tests/*.test.cjs
```

Il test di integrazione `tests/smoke-dom.mjs` usa LinkeDOM e un Canvas Skia per simulare caricamento immagine, calibrazione, selezione, salvataggio e riapertura. Le istruzioni per installare le sole dipendenze di test sono in testa al file. Dopo una modifica ai sorgenti, esegui `node standalone.mjs` dalla radice del progetto per rigenerare `Palco.html` nella stessa cartella.

## Riferimenti

Il [dataset di collaudo](examples/datasets/README.md) include sei piante calibrabili, due sale configurate e i dati dei posti di The Beats a Hong Kong.

- Esempio del flusso di selezione e vista da una poltrona cinematografica. [seats.movie](https://seats.movie/)
- Lettura della prima pagina PDF e rasterizzazione alla scala di visualizzazione. [Mozilla PDF.js](https://mozilla.github.io/pdf.js/examples/)
- Disegno e composizione della vista nel browser. [MDN Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)

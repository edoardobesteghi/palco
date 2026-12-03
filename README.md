# Palco · Vista dal posto

Seleziona un posto o tocca un punto del parterre per vedere il palco dalla posizione dello spettatore. Le due sale iniziali, Arena Lumen e Cinema Iris, sono esempi sintetici. Le piante e le modifiche restano nel browser.

Scarica il progetto, estrailo e apri con un doppio clic [Palco.html](Palco.html) nella cartella principale. Per provare un caso con misure documentate, usa **⋯ → Apri sala da file** e scegli `examples/toronto-opera-house.json`. Le fonti e le ipotesi sono in [examples/README.md](examples/README.md).

## Prova con la pianta di un fornitore

1. Apri **Modifica sala → Pianta**. Carica un PNG, JPG, WebP o la prima pagina di un PDF. Orienta il disegno con il palco in alto. Per un originale CAD, usa un PDF esportato dal CAD.
2. Indica una distanza in metri, premi **Segna due punti** e tocca gli estremi della quota sul disegno. Scegli una misura lunga e verificabile, ad esempio la larghezza della sala.
3. In **File e posti** indica gli estremi e il numero di posti di una fila. Per una gradinata regolare usa **Duplica** e imposta distanza e dislivello tra file. In **Parterre** puoi delimitare un rettangolo con due tocchi.
4. In **Palco** o **Schermo** inserisci le dimensioni in metri e segna il centro. Premi **Applica alla sala** e seleziona sulla mappa i punti da confrontare.
5. Dal menu **⋯** usa **Esporta sala (.json)** per conservare la configurazione. Il file include la pianta. Per provare un altro allestimento puoi spostare il palco ed esportare una seconda copia.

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

- Esempio del flusso di selezione e vista da una poltrona cinematografica. [seats.movie](https://seats.movie/)
- Lettura della prima pagina PDF e rasterizzazione alla scala di visualizzazione. [Mozilla PDF.js](https://mozilla.github.io/pdf.js/examples/)
- Disegno e composizione della vista nel browser. [MDN Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)

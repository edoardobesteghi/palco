# Dati per il collaudo di Palco

| Raccolta | Dati disponibili | Cosa si può verificare |
|---|---|---|
| [FloorplanQA-Layouts](https://huggingface.co/datasets/OldDelorean/FloorplanQA-Layouts/tree/9ffb74c1c158104fa302baea8e18087d31906bcd) | 2.000 layout di interni in JSON con coordinate in metri. Quattro esempi sono convertiti in PNG e accompagnati da una misura di riferimento. | Caricamento di piante con proporzioni diverse, calibrazione, conservazione della scala dopo il salvataggio. |
| [The Beats, Hong Kong](hk-seats/README.md) | Elenco dei posti compilato da Dennis Wu per HK Venue Seats, pianta schematica e configurazione Palco. | Numero di posti, ricostruzione delle file e selezione da mappa. Le coordinate dei singoli posti nel modello sono illustrative. |

Il [pacchetto completo](Palco-dataset.zip) contiene i 2.000 JSON originali, le visualizzazioni d'esempio degli autori, i dati usati nel collaudo e le rispettive attribuzioni. I quattro campioni FloorplanQA sono in [floorplanqa](floorplanqa/). Per il caso di Hong Kong sono disponibili la [pianta PNG](hk-seats/the-beats.png) e la [configurazione importabile](hk-seats/the-beats.palco.json).

La scheda di FloorplanQA attribuisce il dataset a Fedor Rodionov, Abdelrahman Eldesokey, Michal Birsak, John Femiani, Bernard Ghanem e Peter Wonka. I quattro raster sono derivati dalle geometrie pubblicate. [Scheda e citazione](https://huggingface.co/datasets/OldDelorean/FloorplanQA-Layouts) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Il caso di Hong Kong deriva dall'elenco di Dennis Wu, compilato dalle fonti del Leisure and Cultural Services Department. La licenza riguarda i dati compilati dall'autore. Le trasformazioni sono documentate nelle note del caso. [HK Venue Seats](https://code.denniswu.org/hkperf-venue-seats/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Il test Chromium applica la configurazione, ricarica la pagina, seleziona un posto e verifica la vista renderizzata. La precisione delle visuali rispetto a fotografie scattate nella sala resta da misurare separatamente.

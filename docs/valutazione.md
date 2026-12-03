# Valutazione di Palco

**Lo userei per un pilota con un gestore.** Uno spettatore può confrontare due posti e guardare ai lati o in verticale dal punto scelto. Prima di mostrare la visuale in fase di acquisto serve misurare quanto palco si vede davvero da ciascuna zona.

| Aspetto | Evidenza | Giudizio |
|---|---|---|
| Vista dal posto | In Chromium, mouse, tastiera e touch cambiano l’inquadratura. Posto e distanza rimangono fissi e il ricentramento ripristina gli stessi pixel. Le prove coprono sedute, parterre e cinema. | La funzione è pronta per la demo. |
| Interfaccia | A 375, 768 e 1440 px tutti gli otto pulsanti del pannello sono raggiungibili. L’audit axe-core 4.10.3 non ha segnalato violazioni. Il controllo automatico del contrasto ha dato esito parziale a tutte e tre le larghezze. | Comandi verificati su Chromium, con touch emulato. Restano da provare su Safari e su dispositivi fisici. |
| Preparazione della sala | Il collaudo ha caricato cinque PNG, verificato quattro scale e riaperto le configurazioni di Toronto e Hong Kong. Il JSON conserva la sala e la pianta. Scala, file, altezze e palco richiedono l’intervento di un operatore. | Una sala configurata è riutilizzabile. Il tempo necessario a prepararne una nuova resta da misurare. |
| Fedeltà della vista | Toronto fornisce alcune misure pubblicate. Per The Beats sono verificabili i 120 posti, mentre passo e dislivello delle file sono ipotesi. La scena non include pilastri e ringhiere specifici della venue. | L’errore visivo rispetto al posto reale è ancora sconosciuto. |

Per la revisione dell’interfaccia ho usato le Web Design Guidelines di Vercel. Il test in Chromium registra i risultati di ogni controllo sul pannello della vista. [Criteri di revisione](https://skills.sh/vercel-labs/agent-skills/web-design-guidelines) · [Esecuzione su GitHub Actions](https://github.com/edoardobesteghi/palco/actions/runs/47101324264)

Dei 2.000 layout di FloorplanQA abbiamo usato quattro campioni per collaudare l’importazione e la scala. Il riconoscimento automatico di posti, quote e ostacoli da una planimetria resta da sviluppare. [Dati e condizioni d’uso](../examples/datasets/README.md)

## La prima prova con una venue

Sceglierei un posto centrale, uno laterale e uno con visuale parzialmente coperta, nella stessa sala e con lo stesso allestimento. Per ciascuno raccoglierei posizione, altezza degli occhi e una foto con campo visivo noto. Confronterei nel render i bordi del palco e la porzione nascosta con quelli segnati sulla foto. In parallelo, cronometrerei la configurazione iniziale e l’aggiornamento per un secondo concerto. Questi due risultati misurano il valore per lo spettatore e il costo per il gestore.

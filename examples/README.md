# Un concerto in piedi a Toronto

Importa `toronto-opera-house.json` in Palco. Il file riproduce alcune misure pubblicate da The Opera House, una sala che ospita abitualmente concerti con pubblico in piedi. L'esempio serve a controllare la scala e la prospettiva del prototipo.

| Misura dichiarata dal gestore | Valore originale | Uso nel modello |
|---|---:|---|
| Larghezza della sala | 45 ft | 13,716 m |
| Distanza dal bordo palco al fondo sala | 70 ft | 21,336 m |
| Profondità fino al bordo palco | 23 ft | 7,0104 m |
| Larghezza utile del boccascena | 27 ft | 8,2296 m per la porzione visibile del palco |
| Altezza della pedana | 4 ft | 1,2192 m |

Il fondo palco corrisponde a `y = 0`. La profondità del rettangolo complessivo deriva da 23 + 70 ft. Il centro del palco è allineato al centro della sala per ipotesi. La scheda distingue il boccascena dalla larghezza totale del palco, pari a 44 ft incluse le quinte. Il modello omette balconata, dislivelli locali, arredi e allestimento di una data specifica.

**Come ripetere la verifica.** Il rettangolo selezionabile campiona una porzione ipotetica del parterre: 18 × 24 ft, centrato 16 ft oltre il bordo palco. Dopo l'importazione, la posizione iniziale è al centro di questo rettangolo. La distanza in pianta dal centro del palco è 8,382 m (27,5 ft) e l'angolo laterale è 0°. Ai due lati del rettangolo, lungo la stessa linea, l'angolo deve avere uguale ampiezza. Questa è una verifica numerica interna al modello. La fonte non documenta la posizione esatta di singoli spettatori né convalida la visuale generata.

Le misure sono tratte dalla pagina 10 della [scheda storica di luglio 2024](https://theoperahousetoronto.com/wp-content/uploads/2024/08/Opera-House-Venue-Specs-July-2024.pdf#page=10). Il vecchio indirizzo può reindirizzare alla pagina principale; la tabella conserva i valori originali per ripetere il calcolo. Il sito attuale documenta il [parterre in piedi](https://www.theoperahousetoronto.com/about) e pubblica un [tour virtuale e una scheda sintetica](https://www.theoperahousetoronto.com/special-events). Queste pagine permettono un riscontro visivo; per le misure aggiornate serve la scheda tecnica del gestore.

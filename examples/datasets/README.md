# Dati per il collaudo di Palco

Il [dataset scaricabile](Palco-dataset.zip) comprende sei piante di sale per spettacoli, due configurazioni Palco importabili e l’elenco dei posti di The Beats. La [cartella per i tester](../../Piante-Palco.zip) include le stesse piante e i progetti pronti, con la guida per provare un concerto o un cinema.

Ogni pianta ha una misura di riferimento. Le fonti distinguono i dati pubblicati dai gestori dalle scelte fatte per completare il disegno. Le posizioni delle singole sedute ricostruite sono indicative. [Misure e fonti delle sei sale](../piante-venue/Misure-e-fonti.txt)

Per The Beats sono disponibili 120 posizioni pubbliche, il CSV di Dennis Wu, la licenza, la pianta e il [progetto importabile](hk-seats/the-beats.palco.json). Per The Opera House, a Toronto, il [progetto](../toronto-opera-house.json) riproduce le misure pubblicate e delimita una porzione del parterre per la prova. [Origine dei dati di Hong Kong](hk-seats/README.md) · [Misure di Toronto](../README.md)

Per rigenerare gli archivi esegui `python3 examples/package_venues.py` dalla radice della repo e poi `node standalone.mjs` per aggiornare il download offline nella demo. Il test Chromium importa direttamente i file dello ZIP distribuito ai tester.

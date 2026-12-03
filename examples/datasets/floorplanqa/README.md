# Quattro piante metriche da FloorplanQA

Questi esempi servono a verificare se l’importazione di un’immagine mantiene proporzioni e scala. La raccolta comprende una cucina, un soggiorno e una camera sintetici, più una camera derivata da HSSD. Le piante descrivono interni residenziali. Per validare posti, file, palco, quote verticali e visuale di un concerto servono dati di venue.

I quattro JSON sono copie integrali della revisione `9ffb74c1c158104fa302baea8e18087d31906bcd`. Ogni sottoinsieme ha un proprio `room_0.json` e un proprio identificativo locale `0`; il prefisso del nome ne indica l’origine. [Scheda del dataset](https://huggingface.co/datasets/OldDelorean/FloorplanQA-Layouts/blob/9ffb74c1c158104fa302baea8e18087d31906bcd/README.md)

| Esempio | Tratto di riferimento | Estremi in pixel, origine in alto a sinistra |
|---|---:|---|
| Cucina | 2,8 m | (24, 424) e (472, 424) |
| Soggiorno | 3,8 m | (24, 952) e (632, 952) |
| Camera sintetica | 2,8 m | (24, 536) e (472, 536) |
| Camera HSSD | 7,404 m | (24, 905) e (1209, 905) |

I PNG derivano dalle coordinate originali, con 160 pixel per metro su entrambi gli assi. Le pareti sono grigio scuro, gli arredi grigio chiaro, le finestre blu e le porte ocra. Il tratto di riferimento segue la parete orizzontale inferiore. Ogni estremo è arrotondato al pixel più vicino. Il file `manifest.json` associa ogni immagine al JSON, al suo URL ufficiale, al digest SHA-256 e alla quotatura.

### Prova facoltativa con palco simulato

Per provare l’editor sulla cucina si può disegnare un rettangolo con vertici in pixel (136, 88), (360, 88), (360, 152) e (136, 152), con l’etichetta **Palco simulato**. Il rettangolo misura 1,4 × 0,4 m ed è un esempio di interazione. I file originali e i raster allegati rappresentano soltanto ciò che è presente nei dati pubblicati.

### Riproduzione e licenza

Con Python 3 e Pillow 11.3.0, eseguire dalla directory del progetto:

```sh
python3 examples/datasets/floorplanqa/render.py
```

Il comando rigenera i quattro PNG e il manifesto dai JSON inclusi, anche offline.

Gli autori di *FloorplanQA: A Benchmark for Spatial Reasoning in LLMs Using Structured Representations* sono Fedor Rodionov, Abdelrahman Eldesokey, Michael Birsak, John Femiani, Bernard Ghanem e Peter Wonka. I JSON sono distribuiti dagli autori con licenza **CC BY 4.0**. I PNG sono rasterizzazioni realizzate per questo progetto e distribuite con la stessa licenza. [Articolo](https://arxiv.org/abs/2507.07644) · [Licenza](https://creativecommons.org/licenses/by/4.0/) · [Progetto HSSD](https://huggingface.co/hssd)

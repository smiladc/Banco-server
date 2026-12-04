# Il Banco dei Peccati — Versione Netlify + Render

Versione **multiplayer completa** con backend su **Render** (gratis, no PartyKit, no carta di credito) e frontend su **Netlify**.

Tutto incluso: tabellone 3D con 60 caselle, dado, token animati, chat con media, Big Screen Mode, Patto del Banco.

## Architettura

```
┌──────────────────────────┐         ┌─────────────────────────┐
│  Netlify (PWA static)    │   WSS   │  Render (Node.js + ws)  │
│  - index.html (3D)       │ ◄─────► │  - server.js            │
│  - service worker        │         │  - Stato + chat + pres. │
└──────────────────────────┘         └─────────────────────────┘
        ▲                                       ▲
        │                                       │
   Amici remoti                            Tu (deploy 1 volta)
   (browser)                          (deploy su Render + Netlify)
```

- **Netlify** ospita la PWA statica (gratis, CDN globale)
- **Render** ospita il server WebSocket (gratis, free tier 750h/mese)
- **Sleep behavior**: Render free va in sleep dopo 15 min inattività → primo utente che si connette sveglia il server (~30s)

## Setup completo in 15 minuti

### STEP 1 — Deploy del server su Render (10 min, una volta sola)

#### Via dashboard Render (più semplice):

1. Crea una repo su GitHub con dentro tutta la cartella `banco-render/` (padre)
2. Vai su https://render.com → **New → Web Service**
3. Connetti GitHub → seleziona la repo
4. Configura:
   - **Name**: `banco-dei-peccati`
   - **Runtime**: Node
   - **Build Command**: `cd server-standalone && npm install`
   - **Start Command**: `cd server-standalone && node server.js`
   - **Plan**: Free
5. **Create Web Service** → attendi 2-3 min per il build
6. Ottieni URL: `https://banco-dei-peccati.onrender.com`

#### Via render.yaml (Blueprint, 1-click):

1. Carica la cartella `banco-render/` su GitHub (include `render.yaml` in root)
2. https://render.com → **New → Blueprint** → seleziona la repo
3. Render legge `render.yaml` e configura tutto automaticamente
4. Ottieni URL `https://banco-dei-peccati.onrender.com`

Vedi [server-standalone/README.md](./server-standalone/README.md) per dettagli.

### STEP 2 — Deploy della PWA su Netlify (3 min)

1. Vai su https://app.netlify.com/drop
2. Trascina la cartella `banco-render/` (NON la sottocartella server-standalone/ — trascina la cartella padre che contiene `index.html`)
3. Ottieni URL `https://banco-dei-peccati.netlify.app`

**Alternativa**: puoi deployare la PWA su Cloudflare Pages, Vercel, o anche servirla dal server Render stesso (se preferisci un solo URL).

### STEP 3 — Primo avvio (2 min, una volta per dispositivo)

1. Apri l'URL Netlify
2. Prima schermata: chiede l'host del server
3. Inserisci: `banco-dei-peccati.onrender.com`
4. **🕯️ Accendi il Banco**
5. L'host è salvato in localStorage, non te lo richiederà più
6. Fai "👑 Fonda un Banco" → scegli personaggio → ottieni codice stanza → condividi con amici

> Nota: la PRIMA connessione potrebbe richiedere ~30s se il server è in sleep. Il browser mostra un timeout a 30s — non cancellare, aspetta.

### STEP 4 — Condividi con gli amici

Messaggio tipo:

> 🕯️ *IL BANCO DEI PECCATI* 🃏
> Party game 3D con tabellone, dado, chat e vocali!
>
> 1. Apri: `<URL Netlify>`
> 2. Ti chiede l'host server → incolla: `banco-dei-peccati.onrender.com`
> 3. "📲 Installa l'App" per averla sul telefono
> 4. "🗝️ Entra col Codice" → codice: `K7X2M`
>
> Nota: la prima volta potrebbe volerci ~30s (server si sveglia)

## Caratteristiche

| Feature | Status |
|---|---|
| Multiplayer reale (amici remoti) | ✅ via Render |
| Tabellone 3D con 60 caselle (Three.js) | ✅ |
| Token 3D colorati + movimento animato | ✅ |
| Sistema dado con animazione | ✅ |
| Tutti i tipi casella (V/S/C/D/R/B/X/+/-/I/P/$) | ✅ |
| Camera auto-rotante | ✅ |
| Chat con testo, foto, audio, video, vocali | ✅ |
| Patto del Banco (3 bottoni: tutto/solo regole/non entro) | ✅ |
| Big Screen Mode per host | ✅ |
| PWA installabile (Android/iOS/desktop) | ✅ |
| Service worker offline | ✅ |
| Auto-reconnect WebSocket | ✅ |
| Backend always-on | ❌ (sleep dopo 15 min, wake 30s) |

## Costi

- **Netlify**: 0€ (100 GB bandwidth/mese)
- **Render**: 0€ (750 ore/mese, no carta di credito)
- **Three.js + Google Fonts via CDN**: 0€
- **Totale**: **0€/mese**

## Struttura del pacchetto

```
banco-render/
├── index.html              ← PWA completa (3D + chat + big screen + consenso)
├── manifest.json
├── sw.js                   ← service worker v6
├── icone (192, 512, maskable, apple-touch, favicon)
├── render.yaml             ← Blueprint per deploy 1-click su Render
├── README.md               ← questo file
└── server-standalone/      ← server Node.js da deployare su Render
    ├── server.js           ← HTTP + WebSocket (9 KB)
    ├── package.json        ← dipendenza ws
    ├── start.sh / start.bat ← launcher locale (per test)
    └── README.md           ← istruzioni Render dettagliate
```

## Verifiche tecniche

- ✅ `server.js` legge `PORT` da `process.env` (Render assegna la porta dinamicamente)
- ✅ `server.js` bind su `0.0.0.0` (accessibile da internet)
- ✅ Client: WebSocket nativo con auto-reconnect (gestisce sleep/wake del server)
- ✅ Timeout apertura aumentato a 30s (per wake time del server Render)
- ✅ HTTPS automatico su entrambi (Netlify + Render) → WSS funziona senza mixed content

## Limiti del free tier Render (da tenere a mente)

1. **Sleep dopo 15 min inattività**: il primo utente che si connette sveglia il server (~30s)
2. **750 ore/mese**: ~31 giorni, sufficienti per uso continuo
3. **512 MB RAM**: più che sufficiente per il gioco
4. **Build time**: 2-3 minuti al primo deploy

Per il party game occasionale, è perfetto. Se vuoi un server **always-on senza sleep**:
- Passa a Render paid tier ($7/mese)
- Oppure prova Fly.io (free con carta di credito, always-on)
- Oppure usa un tunnel dal tuo PC (vedi v3/v4)

## Risoluzione problemi

| Problema | Causa | Soluzione |
|---|---|---|
| "Timeout apertura" al primo accesso | Server in sleep | Aspetta 30s — il browser ritenta automaticamente. Dopo il wake, tutto fluido |
| "Connessione fallita" | URL host errato o server non deployato | Verifica URL in ⚙️; verifica deploy su Render |
| WebSocket non connette da HTTPS | Mixed content | Render serve sempre HTTPS/WSS — non dovrebbe succedere |
| Server va in sleep spesso | Free tier | Normale. Per uso prolungato: paid tier o alternativa |
| Build fallito su Render | npm install error | Verifica che `package.json` sia valido; usa Node 20 |
| Latency alta | Server lontano | Render region: scegli Frankfurt per Europa |

## Prossimi step opzionali

- **APK vero** via Capacitor (per amici che non vogliono browser)
- **Video party** via LiveKit
- **Persistenza stato** su Render con storage (DB o file)
- **Custom domain** (gratis su Netlify free, su Render free richiede setup DNS)

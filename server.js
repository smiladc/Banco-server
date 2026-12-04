/**
 * Banco Server — Standalone Node.js
 *
 * Server unico che:
 *   1. Serve i file statici della PWA (HTTP) dalla cartella padre
 *   2. Gestisce WebSocket per il gioco + chat con media
 *
 * Sostituisce completamente PartyKit. Si avvia con:
 *   node server.js
 *
 * Funziona in LAN (http://TUO-IP:8080) o esposto a internet via
 * Cloudflare Tunnel / ngrok (vedi README.md).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const ROOT = path.resolve(__dirname, '..'); // cartella padre (la PWA)

/* ---------------- MIME TYPES ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.mjs':  'text/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt':  'text/plain; charset=utf-8',
  '.md':   'text/plain; charset=utf-8',
};

/* ---------------- HTTP SERVER (file statici) ---------------- */
const httpServer = http.createServer((req, res) => {
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

  // Sicurezza: prevenisci path traversal
  const filePath = path.normalize(path.join(ROOT, urlPath));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found'); return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

/* ---------------- WEBSOCKET SERVER ---------------- */
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

// Stanze in memoria: roomCode -> { state, chat, clients: Map<ws, pid> }
const rooms = new Map();

function getRoom(code) {
  if (!rooms.has(code)) {
    rooms.set(code, { state: null, chat: [], clients: new Map() });
  }
  return rooms.get(code);
}

function broadcast(room, msg, exceptWs = null) {
  const data = JSON.stringify(msg);
  for (const ws of room.clients.keys()) {
    if (ws === exceptWs) continue;
    if (ws.readyState === ws.OPEN) {
      try { ws.send(data); } catch {}
    }
  }
}

function broadcastState(room) {
  broadcast(room, { type: 'state', state: room.state });
}

function applySet(obj, path, value) {
  if (!path) {
    if (value && typeof value === 'object') {
      Object.keys(obj).forEach(k => delete obj[k]);
      Object.assign(obj, value);
    }
    return;
  }
  const parts = path.split('/');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (value == null) delete cur[last];
  else cur[last] = value;
}

wss.on('connection', (ws, req) => {
  let roomCode = null;
  let pid = null;
  const ip = req.socket.remoteAddress;
  console.log(`[ws] nuova connessione da ${ip}`);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    switch (msg.type) {
      case 'hello': {
        // Client comunica room + pid dopo la connessione
        roomCode = msg.room;
        pid = msg.pid;
        if (!roomCode || !pid) {
          ws.send(JSON.stringify({ type: 'error', error: 'missing-room-or-pid' }));
          return;
        }
        const room = getRoom(roomCode);
        // Se questo ws era già in un'altra stanza, rimuovilo
        // (in caso di reuse — raro ma possibile)
        // rimuovi vecchie associazioni
        for (const r of rooms.values()) {
          if (r.clients.has(ws)) r.clients.delete(ws);
        }
        room.clients.set(ws, pid);
        // Invia stato + storico chat
        ws.send(JSON.stringify({ type: 'state', state: room.state }));
        ws.send(JSON.stringify({ type: 'history', messages: room.chat.slice(-100) }));
        console.log(`[ws] ${pid} join room ${roomCode} (state ${room.state ? 'OK' : 'nuova'})`);
        break;
      }

      case 'replace': {
        if (!roomCode) return;
        const r = getRoom(roomCode);
        r.state = msg.state || null;
        broadcastState(r);
        break;
      }

      case 'update': {
        if (!roomCode) return;
        const r = getRoom(roomCode);
        if (!r.state) r.state = {};
        for (const [p, v] of Object.entries(msg.updates || {})) {
          applySet(r.state, p, v);
        }
        broadcastState(r);
        break;
      }

      case 'set': {
        if (!roomCode) return;
        const r = getRoom(roomCode);
        if (!r.state) r.state = {};
        applySet(r.state, msg.path || '', msg.value);
        broadcastState(r);
        break;
      }

      case 'chat': {
        if (!roomCode) return;
        const r = getRoom(roomCode);
        const cm = msg.msg;
        if (!cm || !cm.id || !cm.pid) return;
        const size = JSON.stringify(cm).length;
        if (size > 600 * 1024) {
          ws.send(JSON.stringify({ type: 'error', error: 'msg-too-large' }));
          return;
        }
        r.chat.push(cm);
        if (r.chat.length > 100) r.chat = r.chat.slice(-100);
        broadcast(r, { type: 'chat', msg: cm });
        console.log(`[ws] chat in ${roomCode}: pid=${cm.pid} media=${cm.media ? cm.media.type : 'text'} size=${size}`);
        break;
      }

      case 'clear-chat': {
        if (!roomCode) return;
        const r = getRoom(roomCode);
        const senderPid = r.clients.get(ws);
        if (r.state && r.state.hostId === senderPid) {
          r.chat = [];
          broadcast(r, { type: 'history', messages: [] });
        }
        break;
      }

      case 'ping':
        ws.send(JSON.stringify({ type: 'pong' }));
        break;
    }
  });

  ws.on('close', () => {
    if (!roomCode) return;
    const room = getRoom(roomCode);
    const closedPid = room.clients.get(ws);
    room.clients.delete(ws);
    console.log(`[ws] ${closedPid} disconnesso da ${roomCode}`);
    if (closedPid && room.state && room.state.players && room.state.players[closedPid]) {
      // Verifica se altre connessioni dello stesso pid sono ancora attive
      const stillOnline = [...room.clients.values()].includes(closedPid);
      if (!stillOnline) {
        room.state.players[closedPid].online = false;
        room.state.players[closedPid].lastSeen = Date.now();
        broadcastState(room);
      }
    }
    // Pulizia: se la stanza è vuota da un po', potremmo eliminarla.
    // Per un party game lasceremo che resti in memoria (le sessioni sono brevi).
  });

  ws.on('error', (err) => {
    console.warn('[ws] errore:', err.message);
  });
});

/* ---------------- AVVIO ---------------- */
httpServer.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  const lan = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        lan.push(net.address);
      }
    }
  }

  console.log('');
  console.log('  ╔══════════════════════════════════════════════════╗');
  console.log('  ║                                                  ║');
  console.log('  ║   🕯️  IL BANCO DEI PECCATI — Server              ║');
  console.log('  ║                                                  ║');
  console.log('  ╚══════════════════════════════════════════════════╝');
  console.log('');
  console.log('  ▶  PWA (da aprire nel browser):');
  console.log('');
  console.log('     · http://localhost:' + PORT + '            (tu, sul portatile)');
  if (lan.length) {
    lan.forEach(ip => {
      console.log('     · http://' + ip + ':' + PORT + '   (giocatori nella tua LAN)');
    });
  }
  console.log('');
  console.log('  ▶  Per amici REMOTI: avvia un tunnel (vedi README.md):');
  console.log('');
  console.log('     cloudflared tunnel --url http://localhost:' + PORT);
  console.log('     → ti dà un URL https://*.trycloudflare.com da condividere');
  console.log('');
  console.log('  ▶  Endpoint WebSocket: ws://<host>:' + PORT + '/ws');
  console.log('');
  console.log('  Premi Ctrl+C per fermare il server.');
  console.log('');
});

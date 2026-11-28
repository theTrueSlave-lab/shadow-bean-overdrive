'use strict';
// Zero-dependency static host and two-person RFC 6455 room relay.
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const MAX_MESSAGE = 512 * 1024;

function startServer(port = Number(process.env.PORT) || 3000, hostname = '0.0.0.0') {
  const rooms = new Map();
  const peers = new Set();
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    if (pathname !== '/' && pathname !== '/index.html') { res.writeHead(404).end('Not found'); return; }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    fs.readFile(__dirname + '/index.html', (error, data) => {
      if (error) { res.writeHead(500).end('Unable to read index.html'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
  function frame(socket, opcode, data = Buffer.alloc(0)) {
    if (socket.destroyed) return;
    data = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (socket.writableLength > 2 * MAX_MESSAGE) { socket.destroy(); return; }
    const head = Buffer.alloc(data.length < 126 ? 2 : data.length < 65536 ? 4 : 10);
    head[0] = 0x80 | opcode;
    if (head.length === 2) head[1] = data.length;
    else if (head.length === 4) { head[1] = 126; head.writeUInt16BE(data.length, 2); }
    else { head[1] = 127; head.writeBigUInt64BE(BigInt(data.length), 2); }
    socket.write(Buffer.concat([head, data]));
  }
  const send = (p, value) => frame(p.socket, 1, JSON.stringify(value));
  function leave(p) {
    if (!peers.delete(p)) return;
    if (!p.room) return;
    const room = rooms.get(p.room);
    if (!room) return;
    // End the session for both peers; a fresh join cannot inherit a running match.
    rooms.delete(p.room);
    for (const member of [room.host, room.guest]) if (member && member !== p) {
      member.room = null; send(member, { type: 'peer-left' });
    }
    p.room = null;
  }
  function message(p, text) {
    let m;
    try { m = JSON.parse(text); } catch { throw Error('Invalid JSON'); }
    if (!m || typeof m !== 'object') throw Error('Invalid message');
    if (m.type === 'host' || m.type === 'join') {
      if (p.room) { send(p, { type: 'error', message: 'Leave this room before creating another.' }); return; }
      if (m.type === 'host') {
        if (rooms.size >= 256) { send(p, { type: 'error', message: 'Server is full.' }); return; }
        let code;
        do { code = Array.from(crypto.randomBytes(4), n => String.fromCharCode(65 + n % 26)).join(''); } while (rooms.has(code));
        p.room = code; p.role = 'host'; rooms.set(code, { host: p, guest: null });
        send(p, { type: 'room', code, role: 'host' });
      } else {
        const code = String(m.code || '').toUpperCase();
        const room = /^[A-Z]{4}$/.test(code) && rooms.get(code);
        if (!room || room.guest) { send(p, { type: 'error', message: 'Room not found or already full.' }); return; }
        p.room = code; p.role = 'guest'; room.guest = p;
        send(p, { type: 'room', code, role: 'guest' });
        send(room.host, { type: 'peer-ready' }); send(p, { type: 'peer-ready' });
      }
      return;
    }
    const room = rooms.get(p.room);
    if (!room) return;
    const other = p.role === 'host' ? room.guest : room.host;
    const allowed = p.role === 'host' ? ['match', 'snapshot', 'end'] : ['input'];
    if (other && allowed.includes(m.type)) send(other, m);
  }
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});
    const key = req.headers['sec-websocket-key'];
    if (req.url !== '/room' || req.headers.upgrade?.toLowerCase() !== 'websocket' ||
        !req.headers.connection?.toLowerCase().split(/\s*,\s*/).includes('upgrade') ||
        req.headers['sec-websocket-version'] !== '13' || typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key) || peers.size >= 512) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); return;
    }
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    const p = { socket, room: null, buffer: Buffer.alloc(0), fragments: [], size: 0, fragmentOpcode: 0, lastPong: Date.now(), rateStart: Date.now(), count: 0 };
    peers.add(p);
    socket.setNoDelay(true);
    socket.on('close', () => leave(p));
    function close(code = 1002) { const data = Buffer.alloc(2); data.writeUInt16BE(code); frame(socket, 8, data); socket.end(); leave(p); }
    function consume(chunk) {
      p.buffer = Buffer.concat([p.buffer, chunk]);
      if (p.buffer.length > MAX_MESSAGE + 65536) { close(1009); return; }
      try {
        while (p.buffer.length >= 2) {
          const b = p.buffer, fin = !!(b[0] & 128), opcode = b[0] & 15;
          let length = b[1] & 127, offset = 2;
          if ((b[0] & 112) || !(b[1] & 128) || ![0, 1, 8, 9, 10].includes(opcode)) { close(); return; }
          if (length === 126) { if (b.length < 4) return; length = b.readUInt16BE(2); offset = 4; if (length < 126) { close(); return; } }
          else if (length === 127) { if (b.length < 10) return; const big = b.readBigUInt64BE(2); if (big > BigInt(MAX_MESSAGE)) { close(1009); return; } length = Number(big); offset = 10; if (length < 65536) { close(); return; } }
          if (length > MAX_MESSAGE || (opcode >= 8 && (!fin || length > 125))) { close(1009); return; }
          if (b.length < offset + 4 + length) return;
          const mask = b.subarray(offset, offset + 4), data = Buffer.from(b.subarray(offset + 4, offset + 4 + length));
          p.buffer = b.subarray(offset + 4 + length);
          for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
          if (opcode === 8) { frame(socket, 8, data); socket.end(); leave(p); return; }
          if (opcode === 9) { frame(socket, 10, data); continue; }
          if (opcode === 10) { p.lastPong = Date.now(); continue; }
          if ((opcode === 0) !== !!p.fragmentOpcode) { close(); return; }
          if (opcode === 1) p.fragmentOpcode = 1;
          p.size += data.length; if (p.size > MAX_MESSAGE) { close(1009); return; }
          p.fragments.push(data);
          if (fin) {
            if (Date.now() - p.rateStart > 1000) { p.rateStart = Date.now(); p.count = 0; }
            if (++p.count > 150) { close(1008); return; }
            const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(p.fragments));
            p.fragments = []; p.size = 0; p.fragmentOpcode = 0;
            message(p, text);
          }
        }
      } catch { close(1007); }
    }
    socket.on('data', consume);
    if (head.length) consume(head);
  });
  const heartbeat = setInterval(() => {
    for (const p of peers) {
      if (Date.now() - p.lastPong > 45000) { p.socket.destroy(); leave(p); }
      else frame(p.socket, 9);
    }
  }, 15000);
  heartbeat.unref();
  server.on('close', () => { clearInterval(heartbeat); for (const p of peers) p.socket.destroy(); });
  server.listen(port, hostname, () => {
    const actualPort = server.address().port;
    console.log(`Shadow Bean LAN lobby: http://localhost:${actualPort}`);
    for (const adapters of Object.values(os.networkInterfaces())) for (const info of adapters || []) {
      if (info.family === 'IPv4' && !info.internal) console.log(`Wi-Fi / Hotspot: http://${info.address}:${actualPort}`);
    }
    console.log('Open the same URL on both devices. Multiplayer Lobby → Wireless → LAN: host or join the 4-letter room.');
  });
  return server;
}
module.exports = { startServer };
if (require.main === module) startServer();

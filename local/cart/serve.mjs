import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Live } from './live.js';

const clients = new Set();
const seen = new Set();
const frame = (type, value) => 'event: ' + type + '\ndata: ' + JSON.stringify(value) + '\n\n';
const live = new Live(event => {
  if (seen.has(event.id)) return;
  seen.add(event.id);
  if (seen.size > 4096) seen.delete(seen.values().next().value);
  const value = {type:event.type, viewer:{id:event.user,name:event.name,photoUrl:event.photo},
    text:event.message, count:event.amount, coins:event.coins, giftName:event.giftName, giftId:event.giftId};
  for (const client of clients) client.write(frame('interaction',value));
}, () => {});
const status = () => ({status:live.status, handle:live.handle, error:live.error || ''});
let previous = '';
setInterval(() => {
  const next = frame('room', status());
  if (next !== previous) for (const client of clients) client.write(next);
  previous = next;
}, 250).unref();

const game = '/games/119-myas-ice-cream-cart/';
const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const server = createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url, 'http://127.0.0.1'); }
  catch { res.writeHead(400).end(); return; }
  if (!['127.0.0.1:8765','localhost:8765'].includes(req.headers.host)) return res.writeHead(403).end();
  if (url.pathname === '/room' && req.method === 'POST') {
    if (req.headers.origin !== 'http://' + req.headers.host || req.headers['content-type'] !== 'application/json')
      return res.writeHead(403).end();
    try {
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 512) return res.writeHead(413).end(); }
      const {handle} = JSON.parse(body);
      if (handle === '') live.stop();
      else if (typeof handle === 'string' && /^[a-zA-Z0-9_.]{2,24}$/.test(handle)) live.start(handle);
      else return res.writeHead(400).end('Enter a valid TikTok username.');
      return res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify(status()));
    } catch { return res.writeHead(400).end('Unable to update room.'); }
  }
  if (url.pathname === '/room/events' && req.method === 'GET') {
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
    clients.add(res);
    res.write(frame('room',status()));
    res.on('close',() => clients.delete(res));
    return;
  }
  if (url.pathname === '/') {
    res.writeHead(302, { Location: game + (url.search || '?host=1') }).end();
    return;
  }
  const path = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
  const ext = path.split('.').pop();
  if (!(path.startsWith(game) || path.startsWith('/engine/')) ||
      !/^[/a-zA-Z0-9_.-]+$/.test(path) || !Object.hasOwn(mime, ext)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const root=path.startsWith('/engine/') &&
      !['/engine/features-ui.css','/engine/features-ui.js','/engine/tiklive.js'].includes(path) ? '../..' : '.';
    const body = await readFile(new URL(root + path, import.meta.url));
    res.writeHead(200, { 'Content-Type': mime[ext] + '; charset=utf-8' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(8765, '127.0.0.1', () => console.log('Game running at http://127.0.0.1:8765/'));

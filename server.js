const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const webpush = require('web-push');

const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
const dataFile = path.join(dataDir, 'state.json');
fs.mkdirSync(dataDir, { recursive: true });
let state = fs.existsSync(dataFile)
  ? JSON.parse(fs.readFileSync(dataFile, 'utf8'))
  : { keys: webpush.generateVAPIDKeys(), subscriptions: {}, rooms: {} };
const save = () => fs.writeFileSync(dataFile, JSON.stringify(state), { mode: 0o600 });
save();
webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hello@example.com', state.keys.publicKey, state.keys.privateKey);

const random = () => crypto.randomBytes(24).toString('base64url');
const json = (res, status, value) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
};
const readBody = req => new Promise((resolve, reject) => {
  let body = '';
  req.on('data', chunk => {
    body += chunk;
    if (body.length > 32768) req.destroy();
  });
  req.on('end', () => {
    try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON')); }
  });
  req.on('error', reject);
});
const cleanName = name => typeof name === 'string' ? name.trim().slice(0, 40) : '';
const cleanProgress = progress => ({
  done: Math.max(0, Math.min(100, Number(progress?.done) || 0)),
  total: Math.max(0, Math.min(100, Number(progress?.total) || 0)),
  streak: Math.max(0, Math.min(10000, Number(progress?.streak) || 0)),
  date: /^\d{4}-\d{2}-\d{2}$/.test(progress?.date) ? progress.date : ''
});

async function api(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/push-key') return json(res, 200, { key: state.keys.publicKey });
  if (req.method === 'POST' && url.pathname === '/api/reminders') {
    const body = await readBody(req);
    if (body.remove && typeof body.id === 'string') {
      delete state.subscriptions[body.id];
      save();
      return json(res, 200, { ok: true });
    }
    let endpoint;
    try { endpoint = new URL(body.subscription?.endpoint); } catch { return json(res, 400, { error: 'Invalid subscription' }); }
    if (endpoint.protocol !== 'https:' || !/(^|\.)(push\.apple\.com|web\.push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com)$/.test(endpoint.hostname) ||
        !body.subscription?.keys?.p256dh || !body.subscription?.keys?.auth ||
        !Array.isArray(body.schedule) || body.schedule.length > 10) return json(res, 400, { error: 'Invalid subscription or schedule' });
    try { new Intl.DateTimeFormat('en', { timeZone: body.timezone }); } catch { return json(res, 400, { error: 'Invalid time zone' }); }
    const schedule = body.schedule.filter(item => /^\d{2}:\d{2}$/.test(item.time) &&
      Number(item.time.slice(0, 2)) < 24 && Number(item.time.slice(3)) < 60 && Array.isArray(item.days))
      .map(item => ({ time: item.time, days: item.days.filter(day => Number.isInteger(day) && day >= 0 && day <= 6) }));
    const id = typeof body.id === 'string' && Object.hasOwn(state.subscriptions, body.id) ? body.id : random();
    state.subscriptions[id] = { subscription: body.subscription, schedule, timezone: body.timezone, sent: {} };
    save();
    return json(res, 200, { id });
  }
  if (req.method === 'POST' && url.pathname === '/api/rooms') {
    const body = await readBody(req);
    const name = cleanName(body.name);
    if (!name) return json(res, 400, { error: 'Name required' });
    const room = random(), token = random();
    state.rooms[room] = { members: { [token]: { name, progress: cleanProgress(body.progress) } } };
    save();
    return json(res, 200, { room, token });
  }
  const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9_-]{32})(?:\/(join|progress|leave))?$/);
  if (match && state.rooms[match[1]]) {
    const room = state.rooms[match[1]];
    if (req.method === 'GET' && !match[2]) return json(res, 200, { members: Object.values(room.members) });
    if (req.method === 'POST' && match[2] === 'join') {
      const body = await readBody(req), name = cleanName(body.name);
      if (!name || Object.keys(room.members).length >= 50) return json(res, 400, { error: 'Name required or circle is full' });
      const token = random();
      room.members[token] = { name, progress: cleanProgress(body.progress) };
      save();
      return json(res, 200, { token });
    }
    if (req.method === 'POST' && (match[2] === 'progress' || match[2] === 'leave')) {
      const body = await readBody(req);
      if (!Object.hasOwn(room.members, body.token)) return json(res, 403, { error: 'Invalid member' });
      if (match[2] === 'leave') {
        delete room.members[body.token];
        if (!Object.keys(room.members).length) delete state.rooms[match[1]];
      } else {
        room.members[body.token].progress = cleanProgress(body.progress);
      }
      save();
      return json(res, 200, { ok: true });
    }
  }
  return json(res, 404, { error: 'Not found' });
}

async function sendReminders() {
  for (const [id, entry] of Object.entries(state.subscriptions)) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: entry.timezone, weekday: 'short', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(new Date()).map(part => [part.type, part.value]));
    const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
    const date = `${parts.year}-${parts.month}-${parts.day}`, time = `${parts.hour}:${parts.minute}`;
    if (!entry.schedule.some(item => item.time === time && item.days.includes(day)) || entry.sent[time] === date) continue;
    entry.sent = { [time]: date, ...Object.fromEntries(Object.entries(entry.sent).filter(([, value]) => value === date)) };
    save();
    try {
      await webpush.sendNotification(entry.subscription, JSON.stringify({ title: 'A little reminder ✨', body: 'Your daily promises are waiting for you. You’ve got this!' }));
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) { delete state.subscriptions[id]; save(); }
      else console.error('Push delivery failed:', error.message);
    }
  }
}

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icon.png': ['icon.png', 'image/png'],
  '/icon.svg': ['icon.svg', 'image/svg+xml']
};
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const file = files[url.pathname];
    if (!file || req.method !== 'GET') return json(res, 404, { error: 'Not found' });
    res.writeHead(200, { 'Content-Type': file[1], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    fs.createReadStream(path.join(__dirname, 'public', file[0])).pipe(res);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 400, { error: 'Request could not be processed' });
  }
}).listen(process.env.PORT || 3000, () => console.log(`Happyday listening on port ${process.env.PORT || 3000}`));
setInterval(sendReminders, 30000);

// Test helper: join a room with idle sockets. Use it to test the client UI
// without bots that move, kill or call meetings. Not used in production.
const BASE = process.env.BASE ?? 'http://127.0.0.1:5180';
const code = process.argv[2];
const count = Number(process.argv[3] ?? 3);
const prefix = process.argv[4] ?? 'Idle';

if (!code) {
  console.error('usage: node scripts/idle.mjs ROOM [count] [prefix]');
  process.exit(1);
}

const sockets = [];
for (let i = 1; i <= count; i++) {
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws?room=${code}&name=${prefix}${i}`);
  ws.addEventListener('open', () => console.log(`${prefix}${i} joined ${code}`));
  ws.addEventListener('error', () => console.error(`${prefix}${i} failed`));
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.t === 'error') console.error(`${prefix}${i}:`, message.message);
  });
  sockets.push(ws);
}

setInterval(() => {
  for (const ws of sockets) if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'input', dx: 0, dy: 0 }));
}, 1000);

process.on('SIGINT', () => {
  for (const ws of sockets) ws.close();
  process.exit(0);
});

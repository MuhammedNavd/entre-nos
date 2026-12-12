// End-to-end smoke test. No browser needed.
// Creates a room, joins four players, starts a match, checks roles and tasks,
// runs a sabotage, calls an emergency meeting, votes skip and checks recovery.
// Exit code 1 on the first failed check.
const BASE = process.env.BASE ?? 'http://127.0.0.1:5180';

const log = (...args) => console.log(...args);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fail = (message) => {
  console.error('FAIL:', message);
  process.exit(1);
};

function check(condition, message) {
  if (!condition) fail(message);
  log('ok -', message);
}

const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
check(health.status === 'ok', `health is ok (${health.tps} tps)`);

const map = await fetch(`${BASE}/api/map`).then((r) => r.json());
check(map.areas.length >= 30, `map has ${map.areas.length} areas`);
check(map.tasks.length >= 15, `map has ${map.tasks.length} tasks`);
check(map.sabotages.length === 4, 'map has 4 sabotages');
check(Number.isFinite(map.emergency?.x), 'map has an emergency button');

const { code } = await fetch(`${BASE}/api/rooms`, { method: 'POST' }).then((r) => r.json());
check(/^[A-Z0-9]{6}$/.test(code), `room code is ${code}`);

class Client {
  constructor(name) {
    this.name = name;
    this.messages = [];
    this.cursor = 0;
    this.role = null;
    this.tasks = [];
  }

  async connect() {
    this.ws = new WebSocket(`${BASE.replace('http', 'ws')}/ws?room=${code}&name=${this.name}`);
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      this.messages.push(message);
      if (message.t === 'start') {
        this.role = message.role;
        this.tasks = message.tasks;
      }
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${this.name} could not join`)), 15000);
      this.ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error(`${this.name} socket error`));
      });
    });
    return this;
  }

  send(payload) {
    this.ws.send(JSON.stringify(payload));
  }

  latest(type) {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      if (this.messages[i].t === type) return this.messages[i];
    }
    return null;
  }

  async waitFor(predicate, label, timeout = 20000) {
    const started = Date.now();
    for (;;) {
      while (this.cursor < this.messages.length) {
        const message = this.messages[this.cursor++];
        if (predicate(message)) return message;
      }
      if (Date.now() - started > timeout) {
        const types = [...new Set(this.messages.map((m) => m.t))].join(',') || 'none';
        fail(
          `timed out: ${label} (${this.name}) after ${timeout} ms; ` +
            `${this.messages.length} messages [${types}]; socket state ${this.ws?.readyState}`,
        );
      }
      await sleep(40);
    }
  }

  close() {
    try { this.ws.close(); } catch { /* already closed */ }
  }
}

const players = [];
for (const name of ['Ana', 'Ben', 'Cy', 'Dee']) {
  players.push(await new Client(name).connect());
}
const host = players[0];
await host.waitFor((m) => m.t === 'welcome', 'host welcome');
check(true, 'host got welcome');
await players[3].waitFor((m) => m.t === 'lobby' && m.players.length === 4, 'all four players in lobby');
check(host.latest('lobby').players.length === 4, 'host sees 4 players');

host.send({
  t: 'settings',
  patch: {
    impostors: 0,
    emergencyMeetings: 2,
    emergencyCooldown: 10,
    discussionTime: 15,
    votingTime: 15,
    killCooldown: 10,
    playerSpeed: 1,
    taskBarUpdates: 'always',
  },
});
const configured = await host.waitFor(
  (m) => m.t === 'lobby' && m.settings.emergencyCooldown === 10 && m.players.length === 4,
  'settings applied and 4 players present',
);
check(configured.settings.emergencyMeetings === 2, 'host can set emergency meeting count');
check(configured.settings.discussionTime === 15, 'host can set discussion time');

host.send({ t: 'start' });
const starts = await Promise.all(players.map((p) => p.waitFor((m) => m.t === 'start', `${p.name} start`)));
const impostors = starts.filter((s) => s.role === 'impostor');
const crew = starts.filter((s) => s.role === 'crewmate');
check(impostors.length === 1, '4 players get exactly 1 impostor');
check(crew.length === 3, '4 players get 3 crewmates');
check(crew.every((s) => s.tasks.length === 4), 'each crewmate gets 4 tasks');
check(impostors[0].tasks.every((t) => t.fake), 'impostor tasks are fake');
check(crew.every((s) => s.tasks.every((t) => !t.fake)), 'crewmate tasks are real');

const everyone = await players[0].waitFor(
  (m) => m.t === 'snap' && m.phase === 'play' && m.players.length === 4,
  'play snapshot with 4 players',
);
check(everyone.taskBar.total === 12, '3 crewmates x 4 tasks = 12 total');
check(everyone.lightsOut === false, 'lights are on at start');
check(everyone.emergency.left === 2, 'emergency meetings start at 2');

const impostorClient = players.find((p) => p.role === 'impostor');
const crewClient = players.find((p) => p.role === 'crewmate');

// A task cannot be completed from the other side of the ship.
const farTask = crewClient.tasks[0];
crewClient.send({ t: 'taskDone', id: farTask.id });
await sleep(450);
const distanceSnap = crewClient.latest('snap');
check(
  distanceSnap.you.tasks.find((t) => t.id === farTask.id)?.done === false,
  'a task far from the player is rejected',
);

impostorClient.send({ t: 'sabotage', type: 'lights' });
const sabotageSnap = await crewClient.waitFor(
  (m) => m.t === 'snap' && m.sabotage?.type === 'lights',
  'lights sabotage reaches the crew',
);
check(sabotageSnap.lightsOut === true, 'lights out lowers crew vision');
check(sabotageSnap.you.role === 'crewmate', 'crew snapshot keeps the crew role');

const impSnap = await impostorClient.waitFor(
  (m) => m.t === 'snap' && m.sabotage?.type === 'lights' && m.you.role === 'impostor',
  'impostor sees own sabotage',
);
check(impSnap.you.sabCd > 0, 'sabotage starts a cooldown');

// Walk to the button in the middle of the Cafeteria, then use it.
for (let step = 0; step < 90; step++) {
  const current = crewClient.latest('snap');
  const self = current?.players.find((p) => p.id === current.you.id);
  if (!self) break;
  const dx = current.emergency.x - self.x;
  const dy = current.emergency.y - self.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) break;
  crewClient.send({ t: 'input', dx: dx / length, dy: dy / length });
  await sleep(60);
}
crewClient.send({ t: 'input', dx: 0, dy: 0 });
log('walked to', crewClient.latest('snap')?.players.find((p) => p.id === crewClient.latest('snap')?.you.id));
const ready = await crewClient.waitFor(
  (m) => m.t === 'snap' && m.you.emergencyReady,
  'emergency button ready at the Cafeteria table',
  25000,
);
check(ready.emergency.cooldown === 0, 'emergency button cooldown is over');
crewClient.send({ t: 'emergency' });
const meeting = await crewClient.waitFor(
  (m) => m.t === 'snap' && m.phase === 'meeting',
  'emergency meeting starts',
);
check(meeting.meeting.emergency === true, 'meeting is marked as an emergency');
check(meeting.meeting.reporter === crewClient.name, 'meeting names the caller');
check(meeting.emergency.left === 1, 'emergency meeting count goes down');
check(meeting.sabotage === null, 'a meeting clears active sabotage');

const voting = await crewClient.waitFor(
  (m) => m.t === 'snap' && m.phase === 'meeting' && m.meeting?.voting,
  'voting phase starts',
  35000,
);
check(voting.meeting.endsIn > 0, 'voting has time on the clock');

for (const player of players) player.send({ t: 'vote', target: 'skip' });
const back = await crewClient.waitFor(
  (m) => m.t === 'snap' && m.phase === 'play',
  'the match returns to play after the vote',
  40000,
);
check(back.lastEject === null, 'a skip vote ejects nobody');
check(back.emergency.left === 1, 'emergency meeting count survives the vote');
check(back.you.dead === false, 'the caller is still alive');

log('observed message types:', [...new Set(players.flatMap((p) => p.messages.map((m) => m.t)))].join(', '));
players.forEach((p) => p.close());
await sleep(200);
log('SMOKE OK');
process.exit(0);

import { COLORS, DARK_COLORS, GameMap, Snapshot, TASK_CATEGORY_COLORS } from './types';

export interface RenderInput {
  canvas: HTMLCanvasElement;
  map: GameMap;
  snap: Snapshot;
  positions: Map<string, { x: number; y: number }>;
  time: number;
}

const ROOM_TINT: Record<string, string> = {
  cafeteria: '#1b2a3c',
  weapons: '#202a3c',
  navigation: '#1a2e42',
  medbay: '#17333a',
  o2: '#18303f',
  shields: '#1c2c3c',
  communications: '#1a2a3e',
  storage: '#222b36',
  admin: '#212c3e',
  electrical: '#242c33',
  security: '#1d2b36',
  reactor: '#1c3444',
  'upper-engine': '#20303a',
  'lower-engine': '#20303a',
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 9973;
  return h;
}

export function drawGame({ canvas, map, snap, positions, time }: RenderInput): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  }

  const px = width < 700 ? 24 : width < 1200 ? 29 : 33;
  const me = positions.get(snap.you.id) ?? { x: map.width / 2, y: map.height / 2 };

  let camX = me.x - width / 2 / px;
  let camY = me.y - height / 2 / px;
  camX = Math.max(-2, Math.min(map.width + 2 - width / px, camX));
  camY = Math.max(-2, Math.min(map.height + 2 - height / px, camY));

  const sx = (x: number) => (x - camX) * px;
  const sy = (y: number) => (y - camY) * px;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, 0, width, height);

  // Space dust behind the ship.
  ctx.fillStyle = 'rgba(110,150,220,0.10)';
  for (let i = 0; i < 90; i++) {
    const x = (hash(String(i)) * 97) % Math.max(1, width);
    const y = (hash(String(i + 31)) * 61) % Math.max(1, height);
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // The ship floor.
  for (const area of map.areas) {
    const x = sx(area.x);
    const y = sy(area.y);
    const w = area.w * px;
    const h = area.h * px;
    const room = area.kind === 'room';

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = room ? 26 : 0;
    ctx.shadowOffsetY = room ? 8 : 0;
    roundRect(ctx, x, y, w, h, room ? 18 : 8);
    ctx.fillStyle = room ? ROOM_TINT[area.id] ?? '#1b2433' : '#101722';
    ctx.fill();
    ctx.restore();

    roundRect(ctx, x, y, w, h, room ? 18 : 8);
    ctx.strokeStyle = room ? '#37506f' : '#22314a';
    ctx.lineWidth = room ? 2.5 : 1.5;
    ctx.stroke();

    if (room) {
      // Floor tiles.
      ctx.save();
      roundRect(ctx, x, y, w, h, 18);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      const tile = px * 2;
      for (let gx = x; gx < x + w; gx += tile) {
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx, y + h);
        ctx.stroke();
      }
      for (let gy = y; gy < y + h; gy += tile) {
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + w, gy);
        ctx.stroke();
      }
      ctx.restore();
      drawProps(ctx, area.id, x, y, w, h, px);

      if (area.name) {
        ctx.fillStyle = 'rgba(190,214,246,0.5)';
        ctx.font = `700 ${Math.max(9, px * 0.32)}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(area.name.toUpperCase(), sx(area.x + area.w / 2), y + px * 0.62);
      }
    }
  }

  // Admin table and MedBay scanner are landmarks.
  drawPad(ctx, sx(map.admin.x), sy(map.admin.y), px, '#ffd447', 'ADMIN');
  drawPad(ctx, sx(map.vitals.x), sy(map.vitals.y), px, '#7fd0ff', 'VITALS');

  // Emergency button.
  {
    const x = sx(map.emergency.x);
    const y = sy(map.emergency.y);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + px * 0.32, px * 0.7, px * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#243244';
    roundRect(ctx, x - px * 0.55, y - px * 0.18, px * 1.1, px * 0.5, px * 0.16);
    ctx.fill();
    const pulse = 0.5 + 0.5 * Math.sin(time / 420);
    ctx.fillStyle = `rgba(255,80,90,${0.16 + pulse * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y - px * 0.32, px * (0.62 + pulse * 0.08), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5484d';
    ctx.beginPath();
    ctx.arc(x, y - px * 0.32, px * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffc3c6';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Vents, impostor eyes only.
  if (snap.you.role === 'impostor') {
    for (const network of map.vents) {
      for (const p of network.points) {
        const x = sx(p.x);
        const y = sy(p.y);
        ctx.fillStyle = 'rgba(81,201,255,0.16)';
        ctx.strokeStyle = 'rgba(81,201,255,0.55)';
        ctx.lineWidth = 1.5;
        roundRect(ctx, x - px * 0.42, y - px * 0.3, px * 0.84, px * 0.6, 4);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(170,230,255,0.6)';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(x - px * 0.24, y + i * px * 0.12);
          ctx.lineTo(x + px * 0.24, y + i * px * 0.12);
          ctx.stroke();
        }
      }
    }
  }

  // Sabotage fix points.
  if (snap.sabotage) {
    for (const fix of snap.sabotage.fixes) {
      const x = sx(fix.x);
      const y = sy(fix.y);
      const pulse = 0.5 + 0.5 * Math.sin(time / 260);
      ctx.fillStyle = fix.engaged ? 'rgba(94,224,160,0.22)' : `rgba(255,123,69,${0.14 + pulse * 0.2})`;
      ctx.beginPath();
      ctx.arc(x, y, px * (0.7 + pulse * 0.18), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = fix.engaged ? '#5ee0a0' : '#ff7b45';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, px * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = fix.engaged ? '#5ee0a0' : '#ff7b45';
      ctx.font = `800 ${px * 0.42}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', x, y + 1);
      ctx.textBaseline = 'alphabetic';
    }
  }

  // My unfinished tasks.
  if (!snap.you.dead) {
    for (const task of snap.you.tasks) {
      if (task.done) continue;
      const x = sx(task.x);
      const y = sy(task.y);
      const pulse = 0.5 + 0.5 * Math.sin(time / 330 + task.x);
      const color = TASK_CATEGORY_COLORS[task.category] ?? '#ffd447';
      ctx.fillStyle = `rgba(255,212,71,${0.10 + pulse * 0.14})`;
      ctx.beginPath();
      ctx.arc(x, y, px * (0.58 + pulse * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y - px * 0.23);
      ctx.lineTo(x + px * 0.23, y);
      ctx.lineTo(x, y + px * 0.23);
      ctx.lineTo(x - px * 0.23, y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,9,16,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Bodies.
  for (const body of snap.bodies) {
    const x = sx(body.x);
    const y = sy(body.y);
    ctx.fillStyle = 'rgba(120,12,20,0.55)';
    ctx.beginPath();
    ctx.ellipse(x, y + px * 0.34, px * 0.8, px * 0.42, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x + px * 0.18, y);
    ctx.rotate(Math.PI / 2);
    drawSuit(ctx, 0, 0, px * 0.62, body.color, 0);
    ctx.restore();
    ctx.strokeStyle = '#1a2230';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - px * 0.12, y - px * 0.3);
    ctx.lineTo(x + px * 0.08, y - px * 0.1);
    ctx.moveTo(x + px * 0.08, y - px * 0.3);
    ctx.lineTo(x - px * 0.12, y - px * 0.1);
    ctx.stroke();
  }

  // Players.
  const order = [...snap.players].sort((a, b) => {
    const pa = positions.get(a.id) ?? a;
    const pb = positions.get(b.id) ?? b;
    return pa.y - pb.y;
  });

  for (const p of order) {
    if (p.id === snap.you.id && snap.you.inVent) continue;
    const pos = positions.get(p.id) ?? { x: p.x, y: p.y };
    const x = sx(pos.x);
    const y = sy(pos.y);
    const self = p.id === snap.you.id;
    const alpha = p.dead ? 0.42 : 1;
    const bob = Math.sin(time / 220 + hash(p.id)) * 1.3;

    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(x, y + px * 0.42, px * 0.42, px * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    if (self) {
      ctx.strokeStyle = 'rgba(255,214,74,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, px * 0.78, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawSuit(ctx, x, y + bob, px * 1.05, p.color, self ? 1 : 0.85);

    if (p.imp && (snap.you.role === 'impostor' || snap.you.dead)) {
      ctx.fillStyle = 'rgba(255,90,100,0.9)';
      ctx.font = `800 ${px * 0.28}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('IMP', x, y - px * 0.72);
    }

    const label = p.name;
    ctx.font = `600 ${Math.max(11, px * 0.34)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4,7,12,0.85)';
    ctx.strokeText(label, x, y + px * 1.3);
    ctx.fillStyle = p.dead ? 'rgba(200,215,235,0.65)' : 'rgba(236,243,255,0.94)';
    ctx.fillText(label, x, y + px * 1.3);
    ctx.globalAlpha = 1;
  }

  // Lights out: a hole of vision around the viewer.
  if (snap.lightsOut && !snap.you.dead) {
    const radius = px * 3.4 * (snap.settings.crewVision || 1);
    const gx = sx(me.x);
    const gy = sy(me.y);
    const gradient = ctx.createRadialGradient(gx, gy, radius * 0.18, gx, gy, radius);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(0.72, 'rgba(0,0,0,0.35)');
    gradient.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }

  if (snap.comms) {
    ctx.fillStyle = 'rgba(90,180,220,0.05)';
    for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 1);
  }

  // Soft vignette.
  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.75);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function drawSuit(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha: number) {
  const main = COLORS[color] ?? '#c9d4e6';
  const dark = DARK_COLORS[color] ?? '#7d8a9e';
  const w = size * 0.82;
  const h = size * 1.16;

  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(3,6,11,0.55)';
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.48, w * 0.55, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Backpack.
  ctx.fillStyle = dark;
  roundRect(ctx, x - w * 0.62, y - h * 0.24, w * 0.32, h * 0.5, w * 0.16);
  ctx.fill();

  // Body and head.
  ctx.fillStyle = main;
  roundRect(ctx, x - w * 0.4, y - h * 0.48, w * 0.8, h * 0.92, w * 0.4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - h * 0.44, w * 0.36, Math.PI, Math.PI * 2);
  ctx.fill();

  // Legs.
  ctx.fillStyle = dark;
  roundRect(ctx, x - w * 0.34, y + h * 0.34, w * 0.26, h * 0.2, w * 0.12);
  ctx.fill();
  roundRect(ctx, x + w * 0.08, y + h * 0.34, w * 0.26, h * 0.2, w * 0.12);
  ctx.fill();

  // Visor.
  ctx.fillStyle = '#bfe9ff';
  roundRect(ctx, x + w * 0.02, y - h * 0.42, w * 0.44, h * 0.3, w * 0.22);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, x + w * 0.1, y - h * 0.37, w * 0.2, h * 0.1, w * 0.08);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawPad(ctx: CanvasRenderingContext2D, x: number, y: number, px: number, color: string, label: string) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x - px * 0.6, y - px * 0.35, px * 1.2, px * 0.8, px * 0.16);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.75;
  roundRect(ctx, x - px * 0.5, y - px * 0.28, px * 1, px * 0.56, px * 0.12);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#081018';
  ctx.font = `800 ${px * 0.19}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawProps(ctx: CanvasRenderingContext2D, id: string, x: number, y: number, w: number, h: number, px: number) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#0c1826';
  ctx.strokeStyle = 'rgba(140,180,220,0.18)';
  ctx.lineWidth = 1.5;

  const box = (bx: number, by: number, bw: number, bh: number, color = '#16283c') => {
    ctx.fillStyle = color;
    roundRect(ctx, bx, by, bw, bh, px * 0.15);
    ctx.fill();
    ctx.stroke();
  };

  if (id === 'cafeteria') {
    for (const [cx, cy] of [[0.3, 0.42], [0.7, 0.42], [0.3, 0.75], [0.7, 0.75]]) {
      ctx.fillStyle = '#14283e';
      ctx.beginPath();
      ctx.arc(x + w * cx, y + h * cy, px * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (id === 'medbay') {
    for (let i = 0; i < 3; i++) box(x + px * 0.6, y + px * 1.2 + i * px * 1.1, w * 0.32, px * 0.75, '#173242');
    box(x + w * 0.55, y + h * 0.6, w * 0.3, px * 0.9, '#15354a');
  } else if (id === 'electrical') {
    for (let i = 0; i < 5; i++) box(x + w - px * 0.9, y + px * 1.1 + i * px * 0.9, px * 0.5, px * 0.55, '#2a2f2a');
  } else if (id === 'storage') {
    for (let i = 0; i < 4; i++) box(x + px * 0.7 + (i % 2) * px * 1.1, y + h - px * 2.1 + Math.floor(i / 2) * px * 0.9, px * 0.8, px * 0.7, '#26313f');
  } else if (id === 'reactor') {
    ctx.strokeStyle = 'rgba(120,255,220,0.35)';
    ctx.lineWidth = px * 0.18;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, px * 1.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,255,220,0.14)';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, px * 1.9, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'weapons') {
    box(x + w * 0.15, y + h * 0.36, w * 0.3, px * 1.1, '#2b2a38');
    box(x + w * 0.55, y + h * 0.55, w * 0.3, px * 0.9, '#2b2a38');
  } else if (id === 'navigation') {
    box(x + w * 0.12, y + h * 0.3, w * 0.36, px * 1.2, '#163244');
  } else if (id === 'security') {
    box(x + px * 0.8, y + h * 0.32, w * 0.55, px * 1.2, '#1a2632');
  } else if (id === 'shields') {
    ctx.strokeStyle = 'rgba(110,190,255,0.3)';
    ctx.lineWidth = px * 0.14;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, px * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'upper-engine' || id === 'lower-engine') {
    ctx.strokeStyle = 'rgba(255,150,80,0.25)';
    ctx.lineWidth = px * 0.22;
    ctx.beginPath();
    ctx.arc(x + w * 0.28, y + h * 0.5, px * 1.1, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'o2') {
    for (let i = 0; i < 3; i++) box(x + w - px * 1.1, y + px * 1 + i * px * 1.1, px * 0.55, px * 0.9, '#1e3a44');
  } else if (id === 'communications') {
    box(x + w * 0.2, y + h * 0.5, w * 0.5, px * 0.9, '#152a3c');
  } else if (id === 'admin') {
    for (let i = 0; i < 4; i++) box(x + px * 0.6 + i * px * 0.9, y + px * 1.1, px * 0.65, px * 0.5, '#233042');
  }

  ctx.restore();
}

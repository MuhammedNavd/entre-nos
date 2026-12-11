import { COLORS, DARK_COLORS, GameMap, Snapshot, TASK_CATEGORY_COLORS } from './types';

export interface RenderInput {
  canvas: HTMLCanvasElement;
  map: GameMap;
  snap: Snapshot;
  positions: Map<string, { x: number; y: number }>;
  time: number;
}

const ROOM_TINT: Record<string, string> = {
  cafeteria: '#1d2c40',
  weapons: '#252b40',
  navigation: '#1a3048',
  medbay: '#17383f',
  o2: '#183444',
  shields: '#1d3044',
  communications: '#1d2c44',
  storage: '#252e3a',
  admin: '#243044',
  electrical: '#272f38',
  security: '#1e2e3c',
  reactor: '#1b3a4a',
  'upper-engine': '#243440',
  'lower-engine': '#243440',
};

const ROOM_ACCENT: Record<string, string> = {
  cafeteria: '#ffd447',
  weapons: '#ff8b6b',
  navigation: '#7fb2ff',
  medbay: '#5ee0a0',
  o2: '#7df0bc',
  shields: '#6fc9ff',
  communications: '#b28dff',
  storage: '#ffb86b',
  admin: '#ffd447',
  electrical: '#ffcf5c',
  security: '#9fb4ff',
  reactor: '#62ffd4',
  'upper-engine': '#ff9a5c',
  'lower-engine': '#ff9a5c',
};

function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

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
      const accent = ROOM_ACCENT[area.id] ?? '#7c93b3';
      const light = ctx.createLinearGradient(x, y, x, y + h * 0.6);
      light.addColorStop(0, hexA(accent, 0.1));
      light.addColorStop(1, hexA(accent, 0));
      ctx.fillStyle = light;
      ctx.fillRect(x, y, w, h * 0.6);
      ctx.restore();

      // Wall trim in the room colour.
      ctx.fillStyle = hexA(accent, 0.5);
      roundRect(ctx, x + px * 0.5, y + px * 0.24, w - px, Math.max(1.5, px * 0.07), px * 0.04);
      ctx.fill();
      ctx.fillStyle = hexA(accent, 0.16);
      roundRect(ctx, x + px * 0.5, y + px * 0.24, w - px, px * 0.28, px * 0.06);
      ctx.fill();

      drawProps(ctx, area.id, x, y, w, h, px);

      if (area.name) {
        const label = area.name.toUpperCase();
        ctx.font = `700 ${Math.max(9, px * 0.32)}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(5,10,18,0.62)';
        roundRect(ctx, sx(area.x + area.w / 2) - tw / 2 - px * 0.2, y + px * 0.38, tw + px * 0.4, px * 0.46, px * 0.14);
        ctx.fill();
        ctx.fillStyle = hexA(accent, 0.8);
        ctx.fillText(label, sx(area.x + area.w / 2), y + px * 0.72);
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
  ctx.globalAlpha = 0.95;
  const accent = ROOM_ACCENT[id] ?? '#7c93b3';
  const ink = 'rgba(150,188,232,0.30)';
  ctx.lineWidth = Math.max(1, px * 0.045);
  ctx.strokeStyle = ink;

  const rr = (bx: number, by: number, bw: number, bh: number, fill: string, r = px * 0.14, stroke: string | null = ink) => {
    roundRect(ctx, bx, by, bw, bh, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  };

  const glow = (cx: number, cy: number, r: number, color = accent, alpha = 0.18) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, hexA(color, alpha));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  const screen = (bx: number, by: number, bw: number, bh: number, tint = accent) => {
    rr(bx, by, bw, bh, '#08111c', px * 0.1, hexA(tint, 0.45));
    ctx.fillStyle = hexA(tint, 0.34);
    roundRect(ctx, bx + bw * 0.09, by + bh * 0.12, bw * 0.82, bh * 0.68, px * 0.05);
    ctx.fill();
    ctx.fillStyle = hexA(tint, 0.72);
    ctx.fillRect(bx + bw * 0.17, by + bh * 0.3, bw * 0.48, Math.max(1, bh * 0.08));
    ctx.fillStyle = hexA(tint, 0.38);
    ctx.fillRect(bx + bw * 0.17, by + bh * 0.5, bw * 0.32, Math.max(1, bh * 0.07));
    ctx.fillStyle = '#0b1522';
    ctx.fillRect(bx + bw * 0.44, by + bh, bw * 0.14, px * 0.2);
  };

  const table = (cx: number, cy: number, r: number, seats = 4) => {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.55, r * 1.1, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2 + Math.PI / 4;
      ctx.fillStyle = '#293b50';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 1.5, cy + Math.sin(a) * r * 1.5, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    ctx.fillStyle = '#213349';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexA(accent, 0.45);
    ctx.lineWidth = px * 0.09;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, px * 0.045);
  };

  const crate = (bx: number, by: number, s: number, tint = '#2a3542') => {
    rr(bx, by, s, s, tint, px * 0.06, 'rgba(170,200,235,0.22)');
    ctx.strokeStyle = 'rgba(8,16,26,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx + s * 0.14, by + s * 0.52);
    ctx.lineTo(bx + s * 0.86, by + s * 0.52);
    ctx.moveTo(bx + s * 0.16, by + s * 0.12);
    ctx.lineTo(bx + s * 0.16, by + s * 0.88);
    ctx.stroke();
    ctx.fillStyle = hexA(accent, 0.55);
    ctx.fillRect(bx + s * 0.62, by + s * 0.14, s * 0.16, s * 0.16);
    ctx.lineWidth = Math.max(1, px * 0.045);
  };

  const tank = (bx: number, by: number, bw: number, bh: number, tint: string) => {
    rr(bx, by, bw, bh, '#142432', bw * 0.45);
    ctx.fillStyle = hexA(tint, 0.42);
    ctx.beginPath();
    ctx.arc(bx + bw / 2, by + bh * 0.3, bw * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a1520';
    roundRect(ctx, bx + bw * 0.34, by + bh * 0.52, bw * 0.32, bh * 0.22, 2);
    ctx.fill();
    ctx.fillStyle = hexA(tint, 0.55);
    ctx.fillRect(bx + bw * 0.2, by + bh * 0.8, bw * 0.6, Math.max(1.5, px * 0.06));
  };

  const pipe = (x1: number, y1: number, x2: number, y2: number, width = px * 0.15, color = ink) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = Math.max(1, width * 0.25);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1, px * 0.045);
    ctx.lineCap = 'butt';
  };

  const hazard = (bx: number, by: number, bw: number, bh: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,196,70,0.14)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(255,196,70,0.4)';
    ctx.lineWidth = Math.max(2, px * 0.12);
    for (let i = -bh; i < bw + bh; i += px * 0.5) {
      ctx.beginPath();
      ctx.moveTo(bx + i, by + bh);
      ctx.lineTo(bx + i + bh, by);
      ctx.stroke();
    }
    ctx.restore();
  };

  if (id === 'cafeteria') {
    glow(x + w * 0.5, y + h * 0.42, px * 4.4, '#ffd447', 0.07);
    rr(x + w * 0.06, y + px * 1.02, w * 0.88, px * 0.62, '#1a2b3d', px * 0.22);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(255,212,71,0.34)';
      ctx.beginPath();
      ctx.arc(x + w * (0.16 + i * 0.225), y + px * 1.33, px * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    table(x + w * 0.22, y + h * 0.4, px * 0.72);
    table(x + w * 0.78, y + h * 0.4, px * 0.72);
    table(x + w * 0.22, y + h * 0.74, px * 0.72);
    table(x + w * 0.78, y + h * 0.74, px * 0.72);
    for (const [cx, cy] of [[0.08, 0.86], [0.92, 0.86]]) {
      const bx = x + w * cx;
      const by = y + h * cy;
      rr(bx - px * 0.3, by, px * 0.6, px * 0.45, '#1b2f3d', px * 0.1);
      ctx.fillStyle = 'rgba(94,224,160,0.45)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(bx + (i - 1) * px * 0.18, by - px * 0.25, px * 0.12, px * 0.3, (i - 1) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (id === 'medbay') {
    glow(x + w * 0.62, y + h * 0.5, px * 3.2, '#5ee0a0', 0.1);
    for (let i = 0; i < 3; i++) {
      const by = y + px * 1.35 + i * px * 1.15;
      rr(x + px * 0.55, by, w * 0.34, px * 0.78, '#173242', px * 0.16);
      rr(x + px * 0.62, by + px * 0.08, w * 0.1, px * 0.26, '#2d4d5e', px * 0.1);
      ctx.fillStyle = 'rgba(94,224,160,0.22)';
      ctx.fillRect(x + px * 0.9, by + px * 0.12, w * 0.24, px * 0.08);
    }
    const cx = x + w * 0.72;
    const cy = y + h * 0.55;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = hexA('#5ee0a0', 0.16 + i * 0.1);
      ctx.lineWidth = px * 0.1;
      ctx.beginPath();
      ctx.arc(cx, cy, px * (0.55 + i * 0.35), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(94,224,160,0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, px * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, px * 0.045);
    screen(x + w * 0.58, y + px * 0.95, w * 0.3, px * 0.5, '#5ee0a0');
    rr(x + w * 0.9, y + px * 1.1, px * 0.35, px * 0.9, '#173242');
  } else if (id === 'navigation') {
    glow(x + w * 0.55, y + h * 0.58, px * 3.2, '#7fb2ff', 0.1);
    const cx = x + w * 0.55;
    const cy = y + h * 0.58;
    ctx.fillStyle = 'rgba(127,178,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, px * 1.25, px * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexA('#7fb2ff', 0.45);
    ctx.lineWidth = px * 0.07;
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = hexA('#7fb2ff', 0.25 - i * 0.05);
      ctx.beginPath();
      ctx.ellipse(cx, cy, px * (1.7 + i * 0.45), px * (0.4 + i * 0.2), -0.3 + i * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#bfe0ff';
    ctx.beginPath();
    ctx.arc(cx, cy, px * 0.22, 0, Math.PI * 2);
    ctx.fill();
    screen(x + w * 0.08, y + px * 1.05, w * 0.26, px * 0.55, '#7fb2ff');
    screen(x + w * 0.08, y + px * 1.75, w * 0.26, px * 0.55, '#7fb2ff');
    rr(x + w * 0.55, y + h * 0.86, w * 0.34, px * 0.34, '#152a3d', px * 0.1);
    ctx.lineWidth = Math.max(1, px * 0.045);
  } else if (id === 'weapons') {
    glow(x + w * 0.5, y + h * 0.5, px * 3, '#ff8b6b', 0.09);
    for (const [cx, cy] of [[0.3, 0.38], [0.7, 0.38]]) {
      const bx = x + w * cx;
      const by = y + h * cy;
      rr(bx - px * 0.5, by, px * 1, px * 0.8, '#2b2a38', px * 0.16);
      screen(bx - px * 0.34, by + px * 0.12, px * 0.68, px * 0.35, '#ff8b6b');
      ctx.fillStyle = '#3a3040';
      ctx.beginPath();
      ctx.arc(bx, by + px * 1.15, px * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hexA('#ff8b6b', 0.4);
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      rr(x + w * 0.62 + i * px * 0.55, y + h * 0.72, px * 0.42, px * 1.1, '#202a36', px * 0.14);
    }
    const tx = x + w * 0.28;
    const ty = y + h * 0.76;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = hexA('#ff8b6b', 0.18 + i * 0.08);
      ctx.lineWidth = px * 0.06;
      ctx.beginPath();
      ctx.arc(tx, ty, px * (0.35 + i * 0.28), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff8b6b';
    ctx.beginPath();
    ctx.arc(tx, ty, px * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'o2') {
    glow(x + w * 0.5, y + h * 0.55, px * 2.4, '#7df0bc', 0.1);
    for (let i = 0; i < 3; i++) tank(x + w - px * 0.95, y + px * 1.15 + i * px * 1.1, px * 0.5, px * 0.9, '#7df0bc');
    rr(x + px * 0.5, y + h * 0.5, w * 0.42, px * 0.95, '#172a36', px * 0.18);
    ctx.strokeStyle = hexA('#7df0bc', 0.4);
    ctx.lineWidth = px * 0.08;
    ctx.beginPath();
    ctx.arc(x + px * 0.9, y + h * 0.5 + px * 0.47, px * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    pipe(x + px * 0.55, y + h * 0.5, x + w * 0.9, y + h * 0.5, px * 0.1, hexA('#7df0bc', 0.3));
  } else if (id === 'shields') {
    const cx = x + w * 0.5;
    const cy = y + h * 0.52;
    glow(cx, cy, px * 3.6, '#6fc9ff', 0.12);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = hexA('#6fc9ff', 0.36 - i * 0.08);
      ctx.lineWidth = px * 0.09;
      ctx.beginPath();
      ctx.arc(cx, cy, px * (0.9 + i * 0.55), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.fillStyle = hexA('#6fc9ff', 0.6);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * px * 2, cy + Math.sin(a) * px * 2, px * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    screen(x + px * 0.6, y + h * 0.36, w * 0.2, px * 0.62, '#6fc9ff');
    screen(x + w - px * 2.2, y + h * 0.36, w * 0.2, px * 0.62, '#6fc9ff');
  } else if (id === 'communications') {
    glow(x + w * 0.5, y + h * 0.55, px * 2.8, '#b28dff', 0.1);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = hexA('#b28dff', 0.32 - i * 0.07);
      ctx.lineWidth = px * 0.07;
      ctx.beginPath();
      ctx.arc(x + w * 0.3, y + h * 0.55, px * (0.55 + i * 0.42), -Math.PI * 0.8, Math.PI * 0.2);
      ctx.stroke();
    }
    rr(x + w * 0.18, y + h * 0.62, w * 0.64, px * 0.75, '#152a3c', px * 0.16);
    screen(x + w * 0.22, y + h * 0.47, w * 0.16, px * 0.5, '#b28dff');
    screen(x + w * 0.42, y + h * 0.47, w * 0.16, px * 0.5, '#b28dff');
    screen(x + w * 0.62, y + h * 0.47, w * 0.16, px * 0.5, '#b28dff');
    ctx.fillStyle = '#25333f';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + px * 1.75, px * 0.32, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'storage') {
    glow(x + w * 0.5, y + h * 0.5, px * 3.2, '#ffb86b', 0.07);
    for (let i = 0; i < 4; i++) rr(x + px * 0.55 + i * px * 0.85, y + px * 1.02, px * 0.7, px * 0.5, '#202a34', px * 0.1);
    for (let i = 0; i < 3; i++) crate(x + px * 0.55, y + h - px * 2.35 + i * px * 0.8, px * 0.72);
    crate(x + px * 1.32, y + h - px * 1.55, px * 0.72);
    for (let i = 0; i < 3; i++) {
      const bx = x + w - px * 1.6 + (i % 2) * px * 0.82;
      const by = y + h - px * 2.5 + Math.floor(i / 2) * px * 0.82;
      crate(bx, by, px * 0.74, '#2d3948');
    }
    for (let i = 0; i < 2; i++) {
      const bx = x + w * 0.42 + i * px * 0.75;
      const by = y + px * 1.3;
      rr(bx, by, px * 0.6, px * 0.95, '#2a2a2a', px * 0.2);
      ctx.fillStyle = hexA('#ffb86b', 0.4);
      ctx.fillRect(bx + px * 0.1, by + px * 0.15, px * 0.4, px * 0.08);
    }
  } else if (id === 'admin') {
    glow(x + w * 0.5, y + h * 0.5, px * 3.4, '#ffd447', 0.08);
    for (let i = 0; i < 3; i++) screen(x + w * 0.6 + i * px * 0.85, y + px * 0.95, px * 0.7, px * 0.48, '#ffd447');
    const cx = x + w * 0.42;
    const cy = y + h * 0.58;
    rr(cx - px * 1.5, cy - px * 0.38, px * 3, px * 0.78, '#263447', px * 0.22);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#2c3f55';
      ctx.beginPath();
      ctx.arc(cx - px * 1.1 + i * px * 1.1, cy - px * 0.85, px * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - px * 1.1 + i * px * 1.1, cy + px * 0.85, px * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    rr(x + w - px * 1.05, y + h * 0.5, px * 0.5, px * 0.9, '#1d3044', px * 0.12);
    ctx.fillStyle = hexA('#ffd447', 0.6);
    ctx.fillRect(x + w - px * 0.95, y + h * 0.56, px * 0.3, px * 0.06);
  } else if (id === 'electrical') {
    glow(x + w * 0.55, y + h * 0.5, px * 3.2, '#ffcf5c', 0.07);
    for (let i = 0; i < 3; i++) {
      const bx = x + w - px * 1.1;
      const by = y + px * 1.05 + i * px * 1.5;
      rr(bx, by, px * 0.6, px * 1.2, '#232d2a', px * 0.1);
      for (let s = 0; s < 4; s++) {
        ctx.fillStyle = s % 2 ? 'rgba(255,207,92,0.35)' : 'rgba(120,170,220,0.25)';
        ctx.fillRect(bx + px * 0.12, by + px * 0.2 + s * px * 0.22, px * 0.36, px * 0.08);
      }
    }
    for (let i = 0; i < 2; i++) {
      const bx = x + px * 0.8 + i * px * 1.3;
      ctx.strokeStyle = 'rgba(180,200,220,0.3)';
      ctx.lineWidth = px * 0.09;
      ctx.beginPath();
      ctx.arc(bx, y + h - px * 1.1, px * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, y + h - px * 1.1, px * 0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    hazard(x + px * 0.55, y + px * 0.75, w * 0.3, px * 0.24);
    ctx.lineWidth = Math.max(1, px * 0.045);
  } else if (id === 'security') {
    glow(x + w * 0.5, y + h * 0.5, px * 3, '#9fb4ff', 0.08);
    for (let i = 0; i < 4; i++) screen(x + px * 0.8 + i * px * 0.95, y + px * 0.95, px * 0.78, px * 0.5, '#9fb4ff');
    rr(x + px * 0.9, y + h * 0.55, w * 0.62, px * 0.62, '#1c2a38', px * 0.14);
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = '#26384c';
      ctx.beginPath();
      ctx.arc(x + w * 0.28 + i * px * 1.1, y + h * 0.78, px * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    rr(x + w - px * 0.95, y + px * 1.05, px * 0.4, px * 0.7, '#222d3a', px * 0.1);
  } else if (id === 'reactor') {
    const cx = x + w * 0.52;
    const cy = y + h * 0.52;
    glow(cx, cy, px * 4.2, '#62ffd4', 0.14);
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = hexA('#62ffd4', 0.34 - i * 0.1);
      ctx.lineWidth = px * 0.16;
      ctx.beginPath();
      ctx.arc(cx, cy, px * (1.25 + i * 0.75), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = hexA('#62ffd4', 0.18);
    ctx.beginPath();
    ctx.arc(cx, cy, px * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a9ffe8';
    ctx.beginPath();
    ctx.arc(cx, cy, px * 0.24, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      pipe(cx + Math.cos(a) * px * 2.1, cy + Math.sin(a) * px * 2.1, cx + Math.cos(a) * px * 2.9, cy + Math.sin(a) * px * 2.9, px * 0.12, hexA('#62ffd4', 0.22));
    }
    for (let i = 0; i < 2; i++) tank(x + px * 0.55, y + h * 0.38 + i * px * 1.5, px * 0.55, px * 0.95, '#62ffd4');
  } else if (id === 'upper-engine' || id === 'lower-engine') {
    const cx = x + w * 0.34;
    const cy = y + h * 0.52;
    glow(cx, cy, px * 3.2, '#ff9a5c', 0.12);
    ctx.fillStyle = 'rgba(255,154,92,0.1)';
    ctx.beginPath();
    ctx.arc(cx, cy, px * 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexA('#ff9a5c', 0.45);
    ctx.lineWidth = px * 0.14;
    ctx.beginPath();
    ctx.arc(cx, cy, px * 1.2, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = hexA('#ff9a5c', 0.3);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, px * 1.05, a, a + 0.28);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#202a34';
    ctx.beginPath();
    ctx.arc(cx, cy, px * 0.3, 0, Math.PI * 2);
    ctx.fill();
    pipe(x + w - px * 0.7, y + px * 1.1, x + w - px * 0.7, y + h - px * 0.7, px * 0.2, 'rgba(255,154,92,0.22)');
    rr(x + w - px * 1.8, y + h * 0.45, px * 0.75, px * 1.1, '#28313c', px * 0.14);
    screen(x + w - px * 1.72, y + h * 0.5, px * 0.58, px * 0.48, '#ff9a5c');
  } else {
    rr(x + px * 0.8, y + h * 0.55, px * 1.4, px * 0.6, '#1b2634', px * 0.12);
  }

  ctx.restore();
}

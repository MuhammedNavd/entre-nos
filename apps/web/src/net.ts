export type Handler = (msg: any) => void;

/**
 * Base URL of the game server.
 *
 * Empty in development (Vite proxies /api and /ws) and in the single-container
 * build, where the server also serves this client. Set VITE_API_URL when the
 * client and the server live on different hosts, for example Vercel + Koyeb.
 */
const API_BASE = String(import.meta.env.VITE_API_URL ?? '')
  .trim()
  .replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

function socketUrl(code: string, name: string): string {
  const query = `?room=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}`;
  if (API_BASE) {
    const base = new URL(API_BASE);
    const proto = base.protocol === 'https:' ? 'wss' : 'ws';
    return `${proto}://${base.host}/ws${query}`;
  }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws${query}`;
}

/** Thin WebSocket client. One socket per player, one message shape in and out. */
export class NetClient {
  private ws: WebSocket | null = null;
  private queue: string[] = [];
  private handler: Handler = () => {};

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  onMessage(handler: Handler): void {
    this.handler = handler;
  }

  connect(code: string, name: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(socketUrl(code, name));
      this.ws = ws;

      ws.onopen = () => {
        for (const msg of this.queue) ws.send(msg);
        this.queue = [];
        resolve();
      };
      ws.onerror = () => reject(new Error('Could not reach the game server.'));
      ws.onclose = () => {
        this.handler({ t: 'closed' });
      };
      ws.onmessage = (event) => {
        try {
          this.handler(JSON.parse(event.data));
        } catch {
          /* ignore malformed frame */
        }
      };
    });
  }

  send(payload: Record<string, unknown>): void {
    const data = JSON.stringify(payload);
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(data);
    else this.queue.push(data);
  }

  close(): void {
    this.ws?.close();
    this.ws = null;
  }
}

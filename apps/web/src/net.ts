export type Handler = (msg: any) => void;

/**
 * Base URL of the game server.
 *
 * A moved server must not need a new client build. The deployed client reads
 * `api-host.json` at runtime, and the build-time VITE_API_URL is only a
 * fallback. In development the Vite proxy serves /api and /ws on one origin.
 */
const BUILD_API = String(import.meta.env.VITE_API_URL ?? '')
  .trim()
  .replace(/\/+$/, '');

let apiBase = BUILD_API;

export function apiUrl(path: string): string {
  return `${apiBase}${path}`;
}

export function apiHost(): string {
  return apiBase;
}

/** Find the game server once at start-up. */
export async function initApi(): Promise<string> {
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (local) {
    apiBase = BUILD_API;
    return apiBase;
  }

  try {
    const res = await fetch('/api-host.json', {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = await res.json();
      const url = String(data?.apiUrl ?? '').trim().replace(/\/+$/, '');
      if (url) {
        apiBase = url;
        return apiBase;
      }
    }
  } catch {
    /* the fallback below still applies */
  }

  apiBase = BUILD_API;
  return apiBase;
}

function socketUrl(code: string, name: string): string {
  const query = `?room=${encodeURIComponent(code)}&name=${encodeURIComponent(name)}`;
  if (apiBase) {
    const base = new URL(apiBase);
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

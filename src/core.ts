/**
 * The GUI's connection to the core: the window (nimbi-kernel docs/PROTOCOL.md). Everything the GUI shows or
 * changes goes through here; the GUI has no behaviour of its own (docs/DESIGN.md §10.3).
 */

/** The little of a WebSocket used here (the browser's, or a stand-in in tests). */
export interface Socket {
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  send(data: string): void;
  close(): void;
}

export type Welcome = { core: string; name: string; permissions: string[] };
export type Result = { code: number; lines: string[] };
type Running = { lines: string[]; each?: (line: string) => void; done: (r: Result) => void };

export class Core {
  private ws: Socket | null = null;
  private next = 1;
  private readonly running = new Map<string, Running>();
  private readonly handlers = new Map<string, Set<(data: unknown) => void>>();
  /** Called when the connection is lost (the core stopped or restarted). */
  onLost: (() => void) | null = null;

  constructor(
    private url: string,
    private token: string,
    private readonly connectTo: (url: string) => Socket = (u) => new WebSocket(u) as unknown as Socket,
  ) {}

  /** Connects and says hello. Rejects when refused or unreachable. */
  connect(): Promise<Welcome> {
    return new Promise((resolve, reject) => {
      const ws = this.connectTo(this.url);
      let welcomed = false;
      ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', version: 1, token: this.token }));
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as Record<string, unknown> & { type: string };
        if (m.type === 'welcome') {
          welcomed = true;
          this.ws = ws;
          resolve({ core: String(m.core), name: String(m.name), permissions: (m.permissions as string[]) ?? [] });
        } else if (m.type === 'output') this.output(String(m.id), String(m.line));
        else if (m.type === 'result') this.result(String(m.id), Number(m.code));
        else if (m.type === 'event') for (const h of this.handlers.get(String(m.name)) ?? []) h(m.data);
        else if (m.type === 'error' && !welcomed) reject(new Error(String(m.message)));
        else if (m.type === 'error' && m.id !== undefined) {
          this.output(String(m.id), String(m.message));
          this.result(String(m.id), -1);
        }
      };
      ws.onclose = () => {
        this.ws = null;
        for (const [id, r] of this.running) {
          this.running.delete(id);
          r.done({ code: -1, lines: r.lines });
        }
        if (welcomed) this.onLost?.();
        else reject(new Error('unreachable'));
      };
    });
  }

  close(): void {
    this.ws?.close();
  }

  /**
   * Another core took the place of this one (another character, or the same started again): from now on connect
   * there with this token. The page stays as it is; the lost connection is made again to the new one.
   */
  moveTo(url: string, token: string): void {
    this.url = url;
    this.token = token;
    this.ws?.close();
  }

  /** Runs a command line and waits for it. */
  run(line: string): Promise<Result> {
    return this.follow(line).done;
  }

  /** Runs a command line, each output line to `each` as it comes; `stop` cancels it (for logs -f). */
  follow(line: string, each?: (line: string) => void): { done: Promise<Result>; stop: () => void } {
    const ws = this.ws;
    if (!ws) return { done: Promise.resolve({ code: -1, lines: ['not connected'] }), stop: () => {} };
    const id = String(this.next++);
    const done = new Promise<Result>((d) => {
      this.running.set(id, { lines: [], each, done: d });
      ws.send(JSON.stringify({ type: 'command', id, line }));
    });
    return { done, stop: () => this.ws?.send(JSON.stringify({ type: 'cancel', id })) };
  }

  /** Listens to events by name; call subscribe once the names are all known. */
  on(name: string, h: (data: unknown) => void): void {
    let s = this.handlers.get(name);
    if (!s) this.handlers.set(name, (s = new Set()));
    s.add(h);
  }

  subscribe(): void {
    this.ws?.send(JSON.stringify({ type: 'subscribe', events: [...this.handlers.keys()] }));
  }

  private output(id: string, line: string) {
    const r = this.running.get(id);
    if (!r) return;
    // a followed command (logs -f) hands its lines on; kept too, they would pile up for as long as it runs
    if (r.each) r.each(line);
    else r.lines.push(line);
  }

  private result(id: string, code: number) {
    const r = this.running.get(id);
    if (!r) return;
    this.running.delete(id);
    r.done({ code, lines: r.lines });
  }
}

/** The floors in the vol command's first line: "owner: voice floor -30 dB, quiet floor -42 dB (...)". */
export function parseFloors(line: string): { voice: number; quiet: number; following: boolean } | null {
  const m = /voice floor (-?\d+(?:\.\d+)?) dB, quiet floor (-?\d+(?:\.\d+)?) dB/.exec(line);
  if (!m) return null;
  return { voice: Number(m[1]), quiet: Number(m[2]), following: /following/.test(line) };
}

/** A config get line "path = value" as its value (JSON), or undefined. */
export function configValue(lines: string[], path: string): unknown {
  for (const l of lines) {
    if (l.startsWith(`${path} = `)) {
      try {
        return JSON.parse(l.slice(path.length + 3));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

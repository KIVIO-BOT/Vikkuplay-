import { auth } from '../firebase';
import { PublicRoomSummary, RoomState } from '../types/vikku';

export type ServerEvent =
  | { type: 'auth:ok'; uid: string }
  | { type: 'auth:error'; message: string }
  | { type: 'rooms:list'; rooms: PublicRoomSummary[] }
  | { type: 'room:state'; room: RoomState }
  | { type: 'room:closed'; reason: string }
  | { type: 'room:error'; message: string }
  | { type: 'room:invite'; fromUid: string; fromUsername: string; roomId: string; gameType: string; roomName: string }
  | { type: 'presence:snapshot'; users: Record<string, { online: boolean; roomId?: string; gameType?: string }> }
  | { type: 'presence:update'; uid: string; online: boolean; roomId?: string; gameType?: string }
  | { type: 'webrtc:signal'; fromUid: string; kind: 'offer' | 'answer' | 'ice'; payload: unknown }
  | { type: 'voice:peer_joined'; uid: string }
  | { type: 'voice:peer_left'; uid: string };

type Listener = (ev: ServerEvent) => void;

class VikkuSocketClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private shouldConnect = false;
  private authenticated = false;
  private queue: Record<string, unknown>[] = [];
  private statusListeners = new Set<(connected: boolean) => void>();

  public isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN && this.authenticated;
  }

  public onStatus(cb: (connected: boolean) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.isConnected());
    return () => this.statusListeners.delete(cb);
  }

  public subscribe(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public connect() {
    this.shouldConnect = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = async () => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        const token = await user.getIdToken();
        ws.send(JSON.stringify({ type: 'auth', token }));
      } catch {
        // retry on reconnect
      }
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    ws.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(String(msg.data)) as ServerEvent;
        if (parsed.type === 'auth:ok') {
          this.authenticated = true;
          this.emitStatus(true);
          this.flushQueue();
        }
        this.listeners.forEach((cb) => cb(parsed));
      } catch {
        // ignore malformed frame
      }
    };

    ws.onclose = () => {
      this.authenticated = false;
      this.emitStatus(false);
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.shouldConnect) {
        if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1800);
      }
    };
  }

  public disconnect() {
    this.shouldConnect = false;
    this.authenticated = false;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    if (this.pingTimer) window.clearInterval(this.pingTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.emitStatus(false);
  }

  public send(payload: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN && this.authenticated) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.queue.push(payload);
      if (this.queue.length > 30) this.queue.shift();
    }
  }

  private flushQueue() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.authenticated) return;
    const pending = [...this.queue];
    this.queue = [];
    pending.forEach((item) => this.ws!.send(JSON.stringify(item)));
  }

  private emitStatus(val: boolean) {
    this.statusListeners.forEach((cb) => cb(val));
  }
}

export const socketClient = new VikkuSocketClient();

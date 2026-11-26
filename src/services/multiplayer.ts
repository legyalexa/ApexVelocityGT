import {
  GarageConfig,
  MultiplayerRoom,
  RemoteRacerState,
  TrackId,
  WeatherType,
} from '../types/game';

export interface MultiplayerCallbacks {
  onConnectionChange: (connected: boolean, clientId: string | null) => void;
  onRoomsList: (rooms: MultiplayerRoom[]) => void;
  onRoomJoined: (room: MultiplayerRoom) => void;
  onRoomUpdated: (room: MultiplayerRoom) => void;
  onRoomLeft: () => void;
  onRaceStarted: (room: MultiplayerRoom, gridOrder: string[]) => void;
  onRemoteStates: (states: RemoteRacerState[]) => void;
  onError: (message: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private clientId: string | null = null;
  private callbacks: MultiplayerCallbacks;
  private reconnectTimer: number | null = null;
  private intentionallyClosed = false;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionallyClosed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.requestRoomList();
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'welcome') {
            this.clientId = msg.clientId;
            this.callbacks.onConnectionChange(true, this.clientId);
          } else if (msg.type === 'room:list') {
            this.callbacks.onRoomsList(msg.rooms || []);
          } else if (msg.type === 'room:joined') {
            this.callbacks.onRoomJoined(msg.room);
          } else if (msg.type === 'room:updated') {
            this.callbacks.onRoomUpdated(msg.room);
          } else if (msg.type === 'room:left') {
            this.callbacks.onRoomLeft();
          } else if (msg.type === 'room:started') {
            this.callbacks.onRaceStarted(msg.room, msg.gridOrder || []);
          } else if (msg.type === 'room:states') {
            this.callbacks.onRemoteStates(msg.states || []);
          } else if (msg.type === 'error') {
            this.callbacks.onError(msg.message || 'Multiplayer error');
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        this.callbacks.onConnectionChange(false, null);
        if (!this.intentionallyClosed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
        }
      };

      ws.onerror = () => {
        // Error handled by onclose
      };
    } catch {
      this.callbacks.onConnectionChange(false, null);
    }
  }

  public getClientId(): string | null {
    return this.clientId;
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public requestRoomList(): void {
    this.send({ type: 'room:list' });
  }

  public createRoom(
    roomName: string,
    driverName: string,
    trackId: TrackId,
    weather: WeatherType,
    laps: number,
    carConfig: GarageConfig
  ): void {
    this.send({ type: 'room:create', roomName, driverName, trackId, weather, laps, carConfig });
  }

  public joinRoom(roomId: string, driverName: string, carConfig: GarageConfig): void {
    this.send({ type: 'room:join', roomId, driverName, carConfig });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
  }

  public setReady(ready: boolean, carConfig: GarageConfig): void {
    this.send({ type: 'room:ready', ready, carConfig });
  }

  public startRace(): void {
    this.send({ type: 'room:start' });
  }

  public sendPlayerState(state: {
    x: number;
    y: number;
    z: number;
    heading: number;
    speedMs: number;
    steerAngle: number;
    isBraking: boolean;
    isBoosting: boolean;
    isDrifting: boolean;
    lap: number;
    splineT: number;
    totalProgress: number;
    finished: boolean;
    totalRaceMs: number;
    bestLapMs: number | null;
  }): void {
    this.send({ type: 'player:state', state });
  }

  public disconnect(): void {
    this.intentionallyClosed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}

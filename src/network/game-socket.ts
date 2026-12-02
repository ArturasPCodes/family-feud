import type { ClientMessage, GameAction, ServerMessage } from "../game/protocol";
import { isThemeId } from "../game/types";

export type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

interface GameSocketHandlers {
  onMessage(message: ServerMessage): void;
  onStatus(status: ConnectionStatus): void;
  onError(message: string): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRevealedAnswer(value: unknown): boolean {
  return (
    isRecord(value) &&
    Number.isInteger(value.index) &&
    typeof value.text === "string" &&
    typeof value.points === "number"
  );
}

function isStringPair(value: unknown): value is [string, string] {
  return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === "string");
}

function isNumberPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === "number");
}

function isBoardSnapshot(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.round)) {
    return false;
  }

  return (
    isThemeId(value.theme) &&
    typeof value.round.number === "number" &&
    typeof value.round.category === "string" &&
    typeof value.round.question === "string" &&
    typeof value.round.answerCount === "number" &&
    Array.isArray(value.revealedAnswers) &&
    value.revealedAnswers.every(isRevealedAnswer) &&
    typeof value.roundScore === "number" &&
    isStringPair(value.teamNames) &&
    isNumberPair(value.teamScores) &&
    typeof value.misses === "number" &&
    typeof value.pointsAwarded === "boolean"
  );
}

function isHostSnapshot(value: unknown): boolean {
  return (
    isRecord(value) &&
    isBoardSnapshot(value.board) &&
    Array.isArray(value.answerKey) &&
    value.answerKey.every(
      (answer) => isRevealedAnswer(answer) && isRecord(answer) && typeof answer.revealed === "boolean",
    )
  );
}

function isServerMessage(value: unknown): value is ServerMessage {
  if (!isRecord(value) || typeof value.type !== "string") {
    return false;
  }

  if (value.type === "server-error") {
    return (
      (value.code === "unauthorized" || value.code === "invalid-message" || value.code === "forbidden") &&
      typeof value.message === "string"
    );
  }

  if (value.type === "board-snapshot" || value.type === "board-update") {
    return isBoardSnapshot(value.snapshot);
  }

  if (value.type === "host-snapshot" || value.type === "host-update") {
    return isHostSnapshot(value.snapshot);
  }

  return false;
}

export class GameSocket {
  private socket: WebSocket | undefined;
  private reconnectTimer: number | undefined;
  private shouldReconnect = true;

  constructor(
    private readonly role: "board" | "host",
    private readonly token: string | undefined,
    private readonly handlers: GameSocketHandlers,
  ) {}

  start(): void {
    this.connect();
  }

  stop(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== undefined) {
      window.clearTimeout(this.reconnectTimer);
    }
    this.socket?.close();
  }

  send(action: GameAction): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.handlers.onError("Not connected to the game server. Please wait and try again.");
      return false;
    }

    this.socket.send(JSON.stringify(action));
    return true;
  }

  private connect(): void {
    this.handlers.onStatus("connecting");
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
    this.socket = socket;

    socket.addEventListener("open", () => {
      const joinMessage: ClientMessage =
        this.role === "host"
          ? { type: "join-host", token: this.token ?? "" }
          : { type: "join-board" };
      socket.send(JSON.stringify(joinMessage));
    });

    socket.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (typeof event.data !== "string") {
        this.handlers.onError("Received an invalid response from the game server.");
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(event.data);
      } catch {
        this.handlers.onError("Received an invalid response from the game server.");
        return;
      }

      if (!isServerMessage(parsed)) {
        this.handlers.onError("Received an invalid response from the game server.");
        return;
      }

      if (parsed.type === "server-error") {
        this.handlers.onError(parsed.message);
        if (parsed.code === "unauthorized") {
          this.shouldReconnect = false;
          this.handlers.onStatus("error");
          socket.close();
        }
        return;
      }

      this.handlers.onStatus("connected");
      this.handlers.onMessage(parsed);
    });

    socket.addEventListener("close", () => {
      if (!this.shouldReconnect) {
        return;
      }

      this.handlers.onStatus("disconnected");
      this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
    });

    socket.addEventListener("error", () => {
      this.handlers.onStatus("disconnected");
    });
  }
}

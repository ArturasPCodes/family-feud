import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { timingSafeEqual } from "node:crypto";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import type { ClientMessage, HostSnapshot, SavedGameSummary, ServerMessage } from "../src/game/protocol";
import { isThemeId, type AnswerCountFilter, type RoundMultiplier, type ThemeId } from "../src/game/types";
import { GameSession } from "./game-session";
import {
  archiveGame,
  listArchivedGames,
  loadArchivedGame,
  loadSavedGame,
  loadTheme,
  saveGame,
  saveTheme,
} from "./game-store";
import { getOrCreateHostToken } from "./host-token";
import { loadQuestionBank } from "./question-bank";
import { UndoHistory } from "./undo-history";

const port = 3001;
const hostToken = getOrCreateHostToken();
const hostTokenBytes = Buffer.from(hostToken);
const savedGame = loadSavedGame();
const questionBank = loadQuestionBank();
let session = new GameSession(questionBank, 8, savedGame?.game);
let currentTheme: ThemeId = loadTheme();
const undoHistory = new UndoHistory(savedGame?.undoHistory);
undoHistory.getAll().forEach((previousGame) => new GameSession(questionBank, 8, previousGame));
let previousGames: SavedGameSummary[] = listArchivedGames();
saveGame(session.getSavedGame(), undoHistory.getAll());
const connections = new Set<ClientConnection>();

interface ClientConnection {
  socket: WebSocket;
  role?: "board" | "host";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTeamIndex(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

function isRoundMultiplier(value: unknown): value is RoundMultiplier {
  return value === 1 || value === 2 || value === 3;
}

function isAnswerCountFilter(value: unknown): value is AnswerCountFilter {
  return value === "any" || value === 4 || value === 5 || value === 6 || value === 7 || value === 8;
}

function parseClientMessage(data: RawData): ClientMessage | undefined {
  let value: unknown;
  try {
    value = JSON.parse(data.toString());
  } catch {
    return undefined;
  }

  if (!isRecord(value) || typeof value.type !== "string") {
    return undefined;
  }

  switch (value.type) {
    case "join-board":
    case "reset-round":
    case "next-question":
    case "change-question":
    case "undo-last-action":
    case "new-game":
      return { type: value.type };
    case "load-saved-game":
      return typeof value.id === "string" ? { type: value.type, id: value.id } : undefined;
    case "join-host":
      return typeof value.token === "string" ? { type: value.type, token: value.token } : undefined;
    case "toggle-answer":
      return Number.isInteger(value.index) ? { type: value.type, index: Number(value.index) } : undefined;
    case "award-points":
      return isTeamIndex(value.team) ? { type: value.type, team: value.team } : undefined;
    case "set-misses":
      return Number.isInteger(value.misses) ? { type: value.type, misses: Number(value.misses) } : undefined;
    case "set-round-multiplier":
      return isRoundMultiplier(value.multiplier)
        ? { type: value.type, multiplier: value.multiplier }
        : undefined;
    case "set-theme":
      return isThemeId(value.theme) ? { type: value.type, theme: value.theme } : undefined;
    case "set-answer-count-filter":
      return isAnswerCountFilter(value.answerCount)
        ? { type: value.type, answerCount: value.answerCount }
        : undefined;
    case "set-team-name":
      return isTeamIndex(value.team) && typeof value.name === "string"
        ? { type: value.type, team: value.team, name: value.name }
        : undefined;
    default:
      return undefined;
  }
}

function getHostSnapshot(): HostSnapshot {
  return session.getHostSnapshot(previousGames, undoHistory.canUndo, currentTheme);
}

function getBoardSnapshot() {
  return session.getBoardSnapshot(currentTheme);
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

function sendError(
  socket: WebSocket,
  code: "unauthorized" | "invalid-message" | "forbidden",
  message: string,
): void {
  send(socket, { type: "server-error", code, message });
}

function broadcastSnapshots(): void {
  const boardSnapshot = getBoardSnapshot();
  const hostSnapshot = getHostSnapshot();

  for (const connection of connections) {
    if (connection.role === "board") {
      send(connection.socket, { type: "board-update", snapshot: boardSnapshot });
    } else if (connection.role === "host") {
      send(connection.socket, { type: "host-update", snapshot: hostSnapshot });
    }
  }
}

function hasValidHostToken(token: string): boolean {
  const provided = Buffer.from(token);
  return provided.length === hostTokenBytes.length && timingSafeEqual(provided, hostTokenBytes);
}

function handleMessage(connection: ClientConnection, message: ClientMessage): void {
  if (message.type === "join-board" || message.type === "join-host") {
    if (connection.role) {
      sendError(connection.socket, "forbidden", "This connection is already joined.");
      return;
    }

    if (message.type === "join-board") {
      connection.role = "board";
      send(connection.socket, { type: "board-snapshot", snapshot: getBoardSnapshot() });
      return;
    }

    if (!hasValidHostToken(message.token)) {
      sendError(connection.socket, "unauthorized", "The host link is invalid. Use the current private host link.");
      setTimeout(() => connection.socket.close(1008, "Invalid host link"), 0);
      return;
    }

    connection.role = "host";
    send(connection.socket, { type: "host-snapshot", snapshot: getHostSnapshot() });
    return;
  }

  if (connection.role !== "host") {
    sendError(connection.socket, "forbidden", "Only the host can change the game.");
    return;
  }

  if (message.type === "set-theme") {
    try {
      saveTheme(message.theme);
      currentTheme = message.theme;
      broadcastSnapshots();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "The theme could not be saved.";
      console.error("Unable to save the selected theme:", error);
      sendError(connection.socket, "invalid-message", errorMessage);
    }
    return;
  }

  const previousGame = session.getSavedGame();
  try {
    switch (message.type) {
      case "toggle-answer":
        session.toggleAnswer(message.index);
        break;
      case "award-points":
        session.award(message.team);
        break;
      case "set-misses":
        session.updateMisses(message.misses);
        break;
      case "set-round-multiplier":
        session.updateRoundMultiplier(message.multiplier);
        break;
      case "set-answer-count-filter":
        session.updateAnswerCountFilter(message.answerCount);
        break;
      case "set-team-name":
        session.updateTeamName(message.team, message.name);
        break;
      case "reset-round":
        session.resetCurrentRound();
        break;
      case "next-question":
        session.nextQuestion();
        break;
      case "change-question":
        session.changeQuestion();
        break;
      case "undo-last-action": {
        const previous = undoHistory.peek();
        if (!previous) {
          throw new RangeError("There is no action to undo.");
        }
        session = new GameSession(questionBank, 8, previous);
        undoHistory.removeLast();
        break;
      }
      case "new-game":
        archiveGame(previousGame);
        session = new GameSession(questionBank);
        break;
      case "load-saved-game": {
        const archivedGame = loadArchivedGame(message.id);
        const restoredSession = new GameSession(questionBank, 8, archivedGame);
        archiveGame(previousGame);
        session = restoredSession;
        break;
      }
    }
    const currentGame = session.getSavedGame();
    const stateChanged = JSON.stringify(currentGame) !== JSON.stringify(previousGame);
    if (message.type === "load-saved-game") {
      if (stateChanged) {
        undoHistory.clear();
        undoHistory.record(previousGame);
      }
    } else if (message.type !== "undo-last-action" && stateChanged) {
      undoHistory.record(previousGame);
    }

    saveGame(currentGame, undoHistory.getAll());
    previousGames = listArchivedGames();
  } catch (error) {
    const message = error instanceof Error ? error.message : "The game action could not be completed.";
    console.error("Unable to apply a host action:", error);
    sendError(connection.socket, "invalid-message", message);
    return;
  }

  broadcastSnapshots();
}

const httpServer = createServer((_request, response) => {
  response.writeHead(404, { "Content-Type": "text/plain" });
  response.end("WebSocket endpoint only");
});
const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

httpServer.on("upgrade", (request, socket, head) => {
  const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  if (requestUrl.pathname !== "/ws") {
    socket.destroy();
    return;
  }

  webSocketServer.handleUpgrade(request, socket, head, (clientSocket) => {
    webSocketServer.emit("connection", clientSocket, request);
  });
});

webSocketServer.on("connection", (socket) => {
  const connection: ClientConnection = { socket };
  connections.add(connection);

  socket.on("message", (data) => {
    const message = parseClientMessage(data);
    if (!message) {
      sendError(socket, "invalid-message", "The game server received an invalid message.");
      return;
    }
    handleMessage(connection, message);
  });

  socket.on("close", () => connections.delete(connection));
  socket.on("error", (error) => console.error("Game client connection error:", error));
});

function isPrivateIPv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  return (
    octets.length === 4 &&
    (octets[0] === 10 ||
      (octets[0] === 172 && octets[1] !== undefined && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168))
  );
}

function getLanAddresses(): { adapter: string; address: string }[] {
  const addresses = Object.entries(networkInterfaces()).flatMap(([adapter, networkInterface]) =>
    (networkInterface ?? [])
      .filter((address) => address.family === "IPv4" && !address.internal && isPrivateIPv4(address.address))
      .map((address) => ({ adapter, address: address.address })),
  );

  return [...new Map(addresses.map((entry) => [entry.address, entry])).values()];
}

httpServer.on("error", (error) => {
  console.error(`Unable to start the game server on port ${port}:`, error);
  process.exitCode = 1;
});

httpServer.listen(port, "127.0.0.1", () => {
  const addresses = getLanAddresses();
  console.log("Family Feud game server is ready.");
  console.log(
    savedGame
      ? `Resumed the saved game at round ${session.getBoardSnapshot().round.number}.`
      : "Started a new game.",
  );
  if (addresses.length === 0) {
    console.log("No private network address was found. The board is available on this PC at http://localhost:5173/");
  }

  for (const { adapter, address } of addresses) {
    console.log(`Public board (${adapter}): http://${address}:5173/`);
    console.log(`Private host (${adapter}): http://${address}:5173/host.html?token=${hostToken}`);
  }
  console.log("Keep this terminal open while playing; both devices must be on the same local network.");
});

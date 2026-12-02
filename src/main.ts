import "./styles.css";
import { GameSocket } from "./network/game-socket";
import { setConnectionStatus } from "./ui/connection-status";
import { renderGame } from "./ui/render-game";
import type { BoardSnapshot, ServerMessage } from "./game/protocol";

let latestSnapshot: BoardSnapshot | undefined;

const connection = new GameSocket("board", undefined, {
  onMessage(message: ServerMessage) {
    if (message.type === "board-snapshot" || message.type === "board-update") {
      latestSnapshot = message.snapshot;
      renderGame(latestSnapshot);
    }
  },
  onStatus(status) {
    setConnectionStatus(status);
  },
  onError(message) {
    setConnectionStatus("error", message);
  },
});

connection.start();

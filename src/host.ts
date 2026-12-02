import "./styles.css";
import "./host.css";
import { GameSocket } from "./network/game-socket";
import type { GameAction, HostSnapshot, ServerMessage } from "./game/protocol";
import { getSoundCues } from "./game/sound-cues";
import { isThemeId, type TeamIndex } from "./game/types";
import { setConnectionStatus } from "./ui/connection-status";
import { GameSounds } from "./ui/game-sounds";
import { clearConnectionError, renderHost, showConnectionError } from "./ui/render-host";

function getRequiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required host element "${selector}" was not found.`);
  }
  return element;
}

const token = new URLSearchParams(window.location.search).get("token");
const answerList = getRequiredElement<HTMLDivElement>("#host-answer-list");
const teamNameInputs: readonly { input: HTMLInputElement; team: TeamIndex }[] = [
  { input: getRequiredElement<HTMLInputElement>("#team-one-name"), team: 0 },
  { input: getRequiredElement<HTMLInputElement>("#team-two-name"), team: 1 },
] as const;
const awardActions = [
  { button: getRequiredElement<HTMLButtonElement>("#award-one"), team: 0 },
  { button: getRequiredElement<HTMLButtonElement>("#award-two"), team: 1 },
] as const;
const resetRoundButton = getRequiredElement<HTMLButtonElement>("#reset-round");
const nextQuestionButton = getRequiredElement<HTMLButtonElement>("#next-question");
const changeQuestionButton = getRequiredElement<HTMLButtonElement>("#change-question");
const undoLastActionButton = getRequiredElement<HTMLButtonElement>("#undo-last-action");
const decreaseMultiplierButton = getRequiredElement<HTMLButtonElement>("#decrease-multiplier");
const increaseMultiplierButton = getRequiredElement<HTMLButtonElement>("#increase-multiplier");
const answerCountDots = getRequiredElement<HTMLDivElement>("#answer-count-dots");
const previousGameSelect = getRequiredElement<HTMLSelectElement>("#previous-game-select");
const loadSavedGameButton = getRequiredElement<HTMLButtonElement>("#load-saved-game");
const newGameButton = getRequiredElement<HTMLButtonElement>("#new-game");
const themeSelect = getRequiredElement<HTMLSelectElement>("#theme-select");
const soundToggleButton = getRequiredElement<HTMLButtonElement>("#toggle-host-sound");
const soundStatus = getRequiredElement<HTMLElement>("#host-sound-status");
const strikeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-miss-level]"));
const gameSounds = new GameSounds();

let snapshot: HostSnapshot | undefined;
let connected = false;

function render(): void {
  renderHost(snapshot, connected);
  const enabled = gameSounds.isEnabled;
  soundToggleButton.textContent = enabled ? "Sound on" : "Sound off";
  soundToggleButton.setAttribute("aria-label", enabled ? "Turn host sounds off" : "Turn host sounds on");
  soundToggleButton.setAttribute("aria-pressed", String(enabled));
}

function send(action: GameAction): void {
  connection.send(action);
}

const connection = new GameSocket("host", token ?? undefined, {
  onMessage(message: ServerMessage) {
    if (message.type === "host-snapshot" || message.type === "host-update") {
      const previousSnapshot = snapshot;
      snapshot = message.snapshot;
      if (previousSnapshot && gameSounds.isEnabled) {
        getSoundCues(previousSnapshot.board, snapshot.board).forEach((cue) => gameSounds.play(cue));
      }
      connected = true;
      clearConnectionError();
      render();
    }
  },
  onStatus(status) {
    connected = status === "connected" && snapshot !== undefined;
    setConnectionStatus(status);
    render();
  },
  onError(message) {
    showConnectionError(message);
    if (message.toLowerCase().includes("host link")) {
      setConnectionStatus("error", "INVALID HOST LINK");
    }
  },
});

answerList.addEventListener("click", (event: MouseEvent) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  const button = event.target.closest<HTMLButtonElement>("button[data-answer-index]");
  if (!button) {
    return;
  }

  const answerIndex = Number(button.dataset.answerIndex);
  if (!Number.isInteger(answerIndex)) {
    throw new Error("The selected answer is missing a valid index.");
  }
  send({ type: "toggle-answer", index: answerIndex });
});

awardActions.forEach(({ button, team }) => {
  button.addEventListener("click", () => send({ type: "award-points", team }));
});

strikeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const misses = Number(button.dataset.missLevel);
    if (!Number.isInteger(misses)) {
      throw new Error("The selected miss button is missing a valid level.");
    }
    send({ type: "set-misses", misses });
  });
});

teamNameInputs.forEach(({ input, team }) => {
  input.addEventListener("change", () => {
    if (!input.value.trim()) {
      input.value = snapshot?.board.teamNames[team] ?? "";
      return;
    }
    send({ type: "set-team-name", team, name: input.value });
  });
});

resetRoundButton.addEventListener("click", () => send({ type: "reset-round" }));
nextQuestionButton.addEventListener("click", () => send({ type: "next-question" }));
changeQuestionButton.addEventListener("click", () => send({ type: "change-question" }));
undoLastActionButton.addEventListener("click", () => send({ type: "undo-last-action" }));

previousGameSelect.addEventListener("change", () => {
  loadSavedGameButton.disabled = !connected || !snapshot || !previousGameSelect.value;
});

loadSavedGameButton.addEventListener("click", () => {
  const savedGame = snapshot?.previousGames.find((game) => game.id === previousGameSelect.value);
  if (!savedGame) {
    throw new Error("Select a previous game to load.");
  }
  if (
    window.confirm(
      `Load the saved game from ${new Date(savedGame.savedAt).toLocaleString()}? Your current game will also be saved.`,
    )
  ) {
    send({ type: "load-saved-game", id: savedGame.id });
  }
});

function adjustMultiplier(direction: -1 | 1): void {
  const currentMultiplier = snapshot?.board.roundMultiplier;
  if (!currentMultiplier) {
    throw new Error("The current round multiplier is not available.");
  }

  const multiplier =
    currentMultiplier === 1
      ? direction === 1
        ? 2
        : 1
      : currentMultiplier === 2
        ? direction === 1
          ? 3
          : 1
        : direction === 1
          ? 3
          : 2;
  if (multiplier !== currentMultiplier) {
    send({ type: "set-round-multiplier", multiplier });
  }
}

decreaseMultiplierButton.addEventListener("click", () => adjustMultiplier(-1));
increaseMultiplierButton.addEventListener("click", () => adjustMultiplier(1));

answerCountDots.addEventListener("click", (event: MouseEvent) => {
  if (!(event.target instanceof Element)) {
    return;
  }
  const button = event.target.closest<HTMLButtonElement>("button[data-answer-count]");
  if (!button) {
    return;
  }

  const value = Number(button.dataset.answerCount);
  if (value !== 4 && value !== 5 && value !== 6 && value !== 7 && value !== 8) {
    throw new Error("The selected answer count must be from 4 to 8.");
  }
  const answerCount = snapshot?.answerCountFilter === value ? "any" : value;
  send({ type: "set-answer-count-filter", answerCount });
});

newGameButton.addEventListener("click", () => {
  if (window.confirm("Start a new game? The current game will be saved in Previous games.")) {
    send({ type: "new-game" });
  }
});

themeSelect.addEventListener("change", () => {
  if (!isThemeId(themeSelect.value)) {
    throw new Error("The selected theme is not supported.");
  }
  send({ type: "set-theme", theme: themeSelect.value });
});

soundToggleButton.addEventListener("click", async () => {
  soundStatus.textContent = "";
  if (gameSounds.isEnabled) {
    gameSounds.disable();
    render();
    return;
  }
  try {
    await gameSounds.enable();
    render();
  } catch (error) {
    soundStatus.textContent = error instanceof Error ? error.message : "Game sounds could not be enabled.";
  }
});

if (!token) {
  setConnectionStatus("error", "HOST LINK REQUIRED");
  showConnectionError("Open the private host URL printed in the server terminal.");
} else {
  connection.start();
}

render();

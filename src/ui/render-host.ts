import { MAX_MISSES } from "../game/game-state";
import type { HostSnapshot } from "../game/protocol";

function getRequiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required host element "${selector}" was not found.`);
  }
  return element;
}

const questionHeading = getRequiredElement<HTMLHeadingElement>("#question");
const roundNumber = getRequiredElement<HTMLSpanElement>("#round-number");
const roundCategory = getRequiredElement<HTMLSpanElement>("#round-category");
const answerList = getRequiredElement<HTMLDivElement>("#host-answer-list");
const answerCount = getRequiredElement<HTMLElement>("#host-answer-count");
const missCount = getRequiredElement<HTMLElement>("#miss-count");
const teamNameInputs = [
  getRequiredElement<HTMLInputElement>("#team-one-name"),
  getRequiredElement<HTMLInputElement>("#team-two-name"),
] as const;
const teamScoreElements = [
  getRequiredElement<HTMLElement>("#team-one-score"),
  getRequiredElement<HTMLElement>("#team-two-score"),
] as const;
const awardButtons = [
  getRequiredElement<HTMLButtonElement>("#award-one"),
  getRequiredElement<HTMLButtonElement>("#award-two"),
] as const;
const nextQuestionButton = getRequiredElement<HTMLButtonElement>("#next-question");
const changeQuestionButton = getRequiredElement<HTMLButtonElement>("#change-question");
const undoLastActionButton = getRequiredElement<HTMLButtonElement>("#undo-last-action");
const multiplierValue = getRequiredElement<HTMLOutputElement>("#round-multiplier");
const decreaseMultiplierButton = getRequiredElement<HTMLButtonElement>("#decrease-multiplier");
const increaseMultiplierButton = getRequiredElement<HTMLButtonElement>("#increase-multiplier");
const answerCountButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-answer-count]"),
);
const previousGameSelect = getRequiredElement<HTMLSelectElement>("#previous-game-select");
const loadSavedGameButton = getRequiredElement<HTMLButtonElement>("#load-saved-game");
const themeSelect = getRequiredElement<HTMLSelectElement>("#theme-select");
const questionPoolStatus = getRequiredElement<HTMLElement>("#question-pool-status");
const strikeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-miss-level]"));
const hostControls = Array.from(
  document.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>("[data-host-control]"),
);
const connectionMessage = getRequiredElement<HTMLElement>("#connection-message");

if (strikeButtons.length !== MAX_MISSES) {
  throw new Error(`Expected ${MAX_MISSES} miss buttons, found ${strikeButtons.length}.`);
}

function createAnswerRow(
  answer: HostSnapshot["answerKey"][number],
): HTMLDivElement {
  const row = document.createElement("div");
  row.className = `host-answer-row${answer.revealed ? " is-revealed" : ""}`;
  row.setAttribute("role", "listitem");

  const number = document.createElement("span");
  number.className = "answer-number";
  number.textContent = String(answer.index + 1);

  const answerText = document.createElement("span");
  answerText.className = "host-answer-text";
  answerText.textContent = answer.text;

  const points = document.createElement("span");
  points.className = "answer-points";
  points.textContent = String(answer.points);

  const revealButton = document.createElement("button");
  revealButton.type = "button";
  revealButton.className = "host-reveal-button";
  revealButton.dataset.answerIndex = String(answer.index);
  revealButton.textContent = answer.revealed ? "Undo" : "Reveal";
  revealButton.setAttribute(
    "aria-label",
    answer.revealed ? `Unreveal ${answer.text}` : `Reveal ${answer.text}`,
  );

  row.append(number, answerText, points, revealButton);
  return row;
}

export function showConnectionError(message: string): void {
  connectionMessage.hidden = false;
  connectionMessage.textContent = message;
}

export function clearConnectionError(): void {
  connectionMessage.hidden = true;
  connectionMessage.textContent = "";
}

export function renderHost(snapshot: HostSnapshot | undefined, connected: boolean): void {
  hostControls.forEach((control) => {
    control.disabled = !connected || !snapshot;
  });
  nextQuestionButton.disabled = !connected || !snapshot || snapshot.remainingQuestions === 0;
  changeQuestionButton.disabled = !connected || !snapshot || snapshot.remainingQuestions === 0;
  undoLastActionButton.disabled = !connected || !snapshot || !snapshot.canUndo;
  loadSavedGameButton.disabled =
    !connected || !snapshot || snapshot.previousGames.length === 0 || !previousGameSelect.value;
  decreaseMultiplierButton.disabled =
    !connected || !snapshot || snapshot.board.roundMultiplier === 1;
  increaseMultiplierButton.disabled =
    !connected || !snapshot || snapshot.board.roundMultiplier === 3;

  if (!snapshot) {
    return;
  }

  questionHeading.textContent = snapshot.board.round.question;
  document.documentElement.dataset.theme = snapshot.board.theme;
  themeSelect.value = snapshot.board.theme;
  roundNumber.textContent = `ROUND ${String(snapshot.board.round.number).padStart(2, "0")}`;
  roundCategory.textContent = snapshot.board.round.category;
  multiplierValue.value = `${snapshot.board.roundMultiplier}x`;
  answerCountButtons.forEach((button) => {
    const isSelected = Number(button.dataset.answerCount) === snapshot.answerCountFilter;
    button.setAttribute("aria-pressed", String(isSelected));
    button.classList.toggle("is-selected", isSelected);
  });
  const selectedGameId = previousGameSelect.value;
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = snapshot.previousGames.length ? "Choose a saved game" : "No previous games saved";
  const gameOptions = snapshot.previousGames.map((game) => {
    const option = document.createElement("option");
    option.value = game.id;
    option.textContent = `${new Date(game.savedAt).toLocaleString()} - Round ${game.roundNumber} - ${game.teamNames[0]} ${game.teamScores[0]} : ${game.teamScores[1]} ${game.teamNames[1]}`;
    return option;
  });
  previousGameSelect.replaceChildren(placeholder, ...gameOptions);
  previousGameSelect.value = snapshot.previousGames.some((game) => game.id === selectedGameId)
    ? selectedGameId
    : "";
  loadSavedGameButton.disabled = !connected || previousGameSelect.value.length === 0;
  questionPoolStatus.textContent = `${snapshot.remainingQuestions} unused question${
    snapshot.remainingQuestions === 1 ? "" : "s"
  } match this selection.`;
  answerCount.textContent = `${snapshot.board.revealedAnswers.length} / ${snapshot.answerKey.length}`;
  missCount.textContent = String(snapshot.board.misses);
  answerList.replaceChildren(...snapshot.answerKey.map(createAnswerRow));

  teamNameInputs.forEach((input, index) => {
    if (document.activeElement !== input) {
      input.value = snapshot.board.teamNames[index];
    }
  });
  teamScoreElements.forEach((element, index) => {
    element.textContent = String(snapshot.board.teamScores[index]);
  });
  awardButtons.forEach((button) => {
    button.disabled = !connected || snapshot.board.roundScore === 0 || snapshot.board.pointsAwarded;
  });
  strikeButtons.forEach((button, index) => {
    button.classList.toggle("is-used", index < snapshot.board.misses);
  });
}

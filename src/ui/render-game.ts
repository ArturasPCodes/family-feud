import type { BoardSnapshot } from "../game/protocol";

function getRequiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required game element "${selector}" was not found.`);
  }
  return element;
}

const answerBoard = getRequiredElement<HTMLDivElement>("#answer-board");
const questionHeading = getRequiredElement<HTMLHeadingElement>("#question");
const roundNumber = getRequiredElement<HTMLSpanElement>("#round-number");
const roundCategory = getRequiredElement<HTMLSpanElement>("#round-category");
const roundScoreElement = getRequiredElement<HTMLElement>("#round-score");
const roundPointsLabel = getRequiredElement<HTMLElement>("#round-points-label");
const revealedCountElement = getRequiredElement<HTMLElement>("#revealed-count");
const answerCountElement = getRequiredElement<HTMLElement>("#answer-count");
const teamNameElements = [
  getRequiredElement<HTMLElement>("#team-one-name"),
  getRequiredElement<HTMLElement>("#team-two-name"),
] as const;
const teamScoreElements = [
  getRequiredElement<HTMLElement>("#team-one-score"),
  getRequiredElement<HTMLElement>("#team-two-score"),
] as const;
const strikeIndicators = Array.from(document.querySelectorAll<HTMLElement>(".strike"));

function createAnswerCard(index: number, answer: BoardSnapshot["revealedAnswers"][number] | undefined) {
  const card = document.createElement("div");
  card.className = `answer-card${answer ? " is-revealed" : " is-hidden"}`;
  card.setAttribute("role", "listitem");
  card.setAttribute(
    "aria-label",
    answer
      ? `Answer ${index + 1}: ${answer.text}, ${answer.points} points`
      : `Answer ${index + 1}, not revealed`,
  );

  const number = document.createElement("span");
  number.className = "answer-number";
  number.textContent = String(index + 1);

  const copy = document.createElement("span");
  copy.className = "answer-copy";
  const text = document.createElement("span");
  text.className = "answer-text";
  text.textContent = answer?.text ?? "•••";
  copy.append(text);

  if (answer) {
    const points = document.createElement("span");
    points.className = "answer-points";
    points.textContent = String(answer.points);
    copy.append(points);
  }

  card.append(number, copy);
  return card;
}

export function renderGame(snapshot: BoardSnapshot): void {
  document.documentElement.dataset.theme = snapshot.theme;
  const revealedByIndex = new Map(
    snapshot.revealedAnswers.map((answer) => [answer.index, answer] as const),
  );
  answerBoard.replaceChildren(
    ...Array.from({ length: snapshot.round.answerCount }, (_, index) =>
      createAnswerCard(index, revealedByIndex.get(index)),
    ),
  );
  questionHeading.textContent = snapshot.round.question;
  roundNumber.textContent = `ROUND ${String(snapshot.round.number).padStart(2, "0")}`;
  roundCategory.textContent = snapshot.round.category;
  roundScoreElement.textContent = String(snapshot.roundScore);
  roundPointsLabel.textContent = `ROUND POINTS (${snapshot.roundMultiplier}X)`;
  revealedCountElement.textContent = String(snapshot.revealedAnswers.length);
  answerCountElement.textContent = String(snapshot.round.answerCount);

  teamNameElements.forEach((element, index) => {
    element.textContent = snapshot.teamNames[index];
  });
  teamScoreElements.forEach((element, index) => {
    element.textContent = String(snapshot.teamScores[index]);
  });
  strikeIndicators.forEach((indicator, index) => {
    indicator.classList.toggle("is-used", index < snapshot.misses);
  });
}

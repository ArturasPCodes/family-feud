import type { BoardSnapshot } from "./protocol";

export type SoundCue = "answer" | "miss";

export function getSoundCues(
  previous: BoardSnapshot | undefined,
  next: BoardSnapshot,
): SoundCue[] {
  if (
    !previous ||
    previous.round.number !== next.round.number ||
    previous.round.question !== next.round.question
  ) {
    return [];
  }

  const newMisses = Math.max(0, next.misses - previous.misses);
  if (newMisses > 0) {
    return ["miss"];
  }

  const previousAnswers = new Set(previous.revealedAnswers.map((answer) => answer.index));
  return next.revealedAnswers.some((answer) => !previousAnswers.has(answer.index)) ? ["answer"] : [];
}

import { describe, expect, it } from "vitest";
import type { BoardSnapshot } from "./protocol";
import { getSoundCues } from "./sound-cues";

const initialSnapshot: BoardSnapshot = {
  theme: "midnight",
  round: { number: 1, category: "Test", question: "Test question", answerCount: 2 },
  revealedAnswers: [],
  roundScore: 0,
  roundMultiplier: 1,
  teamNames: ["Team One", "Team Two"],
  teamScores: [0, 0],
  misses: 0,
  pointsAwarded: false,
};

describe("public board sound cues", () => {
  it("plays no cue for the first snapshot or unchanged state", () => {
    expect(getSoundCues(undefined, initialSnapshot)).toEqual([]);
    expect(getSoundCues(initialSnapshot, initialSnapshot)).toEqual([]);
  });

  it("plays an answer cue when a correct answer is revealed", () => {
    const updated = {
      ...initialSnapshot,
      revealedAnswers: [{ index: 0, text: "First answer", points: 10 }],
      roundScore: 10,
    };

    expect(getSoundCues(initialSnapshot, updated)).toEqual(["answer"]);
  });

  it("plays one buzzer when new miss marks are added", () => {
    const updated = { ...initialSnapshot, misses: 2 };

    expect(getSoundCues(initialSnapshot, updated)).toEqual(["miss"]);
    expect(getSoundCues(updated, initialSnapshot)).toEqual([]);
  });

  it("does not mistake the next question for a new answer", () => {
    const nextQuestion = {
      ...initialSnapshot,
      round: { ...initialSnapshot.round, number: 2, question: "Another question" },
    };

    expect(getSoundCues(initialSnapshot, nextQuestion)).toEqual([]);
  });
});

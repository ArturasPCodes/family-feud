import { describe, expect, it } from "vitest";
import { sampleRound } from "../../server/data/sample-round";
import {
  awardRoundPoints,
  calculateRoundScore,
  createInitialGameState,
  resetRound,
  revealAnswer,
  setMisses,
  setRoundMultiplier,
  setTeamName,
  unrevealAnswer,
} from "./game-state";

describe("game state", () => {
  it("calculates points for revealed answers without counting a reveal twice", () => {
    const firstReveal = revealAnswer(createInitialGameState(), 0, sampleRound);
    const secondReveal = revealAnswer(firstReveal, 1, sampleRound);
    const repeatedReveal = revealAnswer(secondReveal, 1, sampleRound);

    expect(calculateRoundScore(sampleRound, secondReveal.revealedAnswerIndexes)).toBe(55);
    expect(repeatedReveal).toBe(secondReveal);
  });

  it("awards the round total to one team only once", () => {
    const revealed = revealAnswer(createInitialGameState(), 0, sampleRound);
    const awarded = awardRoundPoints(revealed, sampleRound, 1);
    const attemptedSecondAward = awardRoundPoints(awarded, sampleRound, 0);

    expect(awarded.teamScores).toEqual([0, 31]);
    expect(attemptedSecondAward).toBe(awarded);
  });

  it("reconciles an awarded team's score when answers are revealed or unrevealed", () => {
    const revealed = revealAnswer(createInitialGameState(), 0, sampleRound);
    const awarded = awardRoundPoints(revealed, sampleRound, 1);
    const expanded = revealAnswer(awarded, 1, sampleRound);
    const corrected = unrevealAnswer(expanded, 0, sampleRound);

    expect(expanded.teamScores).toEqual([0, 55]);
    expect(corrected.teamScores).toEqual([0, 24]);
    expect(calculateRoundScore(sampleRound, corrected.revealedAnswerIndexes)).toBe(24);
  });

  it("applies the selected multiplier to awards and later score corrections", () => {
    const revealed = revealAnswer(createInitialGameState(), 0, sampleRound);
    const doubled = setRoundMultiplier(revealed, 2, sampleRound);
    const awarded = awardRoundPoints(doubled, sampleRound, 1);
    const tripled = setRoundMultiplier(awarded, 3, sampleRound);
    const expanded = revealAnswer(tripled, 1, sampleRound);
    const corrected = unrevealAnswer(expanded, 0, sampleRound);

    expect(awarded.teamScores).toEqual([0, 62]);
    expect(tripled.teamScores).toEqual([0, 93]);
    expect(expanded.teamScores).toEqual([0, 165]);
    expect(corrected.teamScores).toEqual([0, 72]);
  });

  it("resets round state while keeping team scores", () => {
    const revealed = revealAnswer(createInitialGameState(), 0, sampleRound);
    const withMiss = setMisses(revealed, 1);
    const awarded = awardRoundPoints(withMiss, sampleRound, 0);
    const nextRound = resetRound(awarded);

    expect(nextRound.teamScores).toEqual([31, 0]);
    expect(nextRound.revealedAnswerIndexes.size).toBe(0);
    expect(nextRound.misses).toBe(0);
    expect(nextRound.pointsAwarded).toBe(false);
    expect(nextRound.awardedTeam).toBeNull();
    expect(nextRound.roundMultiplier).toBe(1);
  });

  it("rejects answer indexes outside the round", () => {
    expect(() => revealAnswer(createInitialGameState(), 6, sampleRound)).toThrow(RangeError);
  });

  it("trims team names and rejects blank names", () => {
    const state = setTeamName(createInitialGameState(), 0, "  Comets  ");

    expect(state.teamNames[0]).toBe("Comets");
    expect(() => setTeamName(state, 1, "   ")).toThrow(RangeError);
  });
});

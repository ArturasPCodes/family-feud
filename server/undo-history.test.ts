import { describe, expect, it } from "vitest";
import { sampleRound } from "./data/sample-round";
import { GameSession } from "./game-session";
import { MAX_UNDO_HISTORY } from "./game-store";
import { UndoHistory } from "./undo-history";

describe("undo history", () => {
  it("restores the state from immediately before the last action", () => {
    const session = new GameSession(sampleRound, "any");
    const history = new UndoHistory();

    history.record(session.getSavedGame());
    session.reveal(0);
    history.record(session.getSavedGame());
    session.updateRoundMultiplier(2);
    history.record(session.getSavedGame());
    session.award(1);

    const previous = history.peek();
    if (!previous) {
      throw new Error("An undo checkpoint was not recorded.");
    }
    const restored = new GameSession(sampleRound, "any", previous);
    expect(restored.getBoardSnapshot()).toMatchObject({
      revealedAnswers: [{ index: 0, text: "Brush their teeth", points: 31 }],
      roundMultiplier: 2,
      teamScores: [0, 0],
      pointsAwarded: false,
    });

    history.removeLast();
    expect(history.canUndo).toBe(true);
    expect(history.getAll()).toHaveLength(2);
  });

  it("keeps the most recent bounded number of actions", () => {
    const session = new GameSession(sampleRound, "any");
    const initial = session.getSavedGame();
    const history = new UndoHistory();

    for (let roundNumber = 1; roundNumber <= MAX_UNDO_HISTORY + 2; roundNumber += 1) {
      history.record({ ...initial, roundNumber });
    }

    expect(history.getAll()).toHaveLength(MAX_UNDO_HISTORY);
    expect(history.peek()?.roundNumber).toBe(MAX_UNDO_HISTORY + 2);
  });
});

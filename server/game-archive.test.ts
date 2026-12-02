import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sampleRound } from "./data/sample-round";
import { GameSession } from "./game-session";
import { archiveGame, listArchivedGames, loadArchivedGame } from "./game-store";

describe("archived games", () => {
  const directories: string[] = [];

  afterEach(() => {
    for (const directory of directories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  function createArchiveDirectory(): string {
    const directory = mkdtempSync(join(tmpdir(), "family-feud-archives-"));
    directories.push(directory);
    return directory;
  }

  it("archives, lists, and restores a saved game", () => {
    const directory = createArchiveDirectory();
    const game = new GameSession(sampleRound, "any").getSavedGame();

    const summary = archiveGame(game, directory);

    expect(listArchivedGames(directory)).toEqual([summary]);
    expect(loadArchivedGame(summary.id, directory)).toEqual(game);
  });

  it("does not create duplicate archives for an unchanged game", () => {
    const directory = createArchiveDirectory();
    const game = new GameSession(sampleRound, "any").getSavedGame();

    const first = archiveGame(game, directory);
    const second = archiveGame(game, directory);

    expect(second.id).toBe(first.id);
    expect(listArchivedGames(directory)).toHaveLength(1);
  });

  it("keeps only the 10 most recent saved games", () => {
    const directory = createArchiveDirectory();
    const game = new GameSession(sampleRound, "any").getSavedGame();

    for (let index = 1; index <= 11; index += 1) {
      const teamScores: [number, number] = [index, 0];
      archiveGame(
        {
          ...game,
          roundNumber: index,
          state: { ...game.state, teamScores },
        },
        directory,
      );
    }

    expect(listArchivedGames(directory)).toHaveLength(10);
  });
});

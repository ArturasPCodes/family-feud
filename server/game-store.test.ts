import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sampleRound } from "./data/sample-round";
import { GameSession } from "./game-session";
import {
  loadSavedGame,
  loadTheme,
  saveGame,
  saveTheme,
} from "./game-store";

describe("saved game store", () => {
  const directories: string[] = [];

  afterEach(() => {
    for (const directory of directories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  function createSavePath(): string {
    const directory = mkdtempSync(join(tmpdir(), "family-feud-save-"));
    directories.push(directory);
    return join(directory, "game-session.json");
  }

  it("loads no save when the game file does not exist", () => {
    expect(loadSavedGame(createSavePath())).toBeUndefined();
  });

  it("atomically saves and reloads the latest game state", () => {
    const filepath = createSavePath();
    const session = new GameSession(sampleRound, "any");
    const firstSave = session.getSavedGame();
    saveGame(firstSave, [], filepath);

    const updatedSave = { ...firstSave, roundNumber: 2 };
    saveGame(updatedSave, [firstSave], filepath);

    expect(loadSavedGame(filepath)).toEqual({
      game: updatedSave,
      undoHistory: [firstSave],
    });
  });

  it("loads a legacy single-game save without undo history", () => {
    const filepath = createSavePath();
    const legacyGame = new GameSession(sampleRound, "any").getSavedGame();
    writeFileSync(filepath, JSON.stringify(legacyGame));

    expect(loadSavedGame(filepath)).toEqual({ game: legacyGame, undoHistory: [] });
  });

  it("reports invalid saved game files instead of silently starting over", () => {
    const filepath = createSavePath();
    writeFileSync(filepath, "not json");

    expect(() => loadSavedGame(filepath)).toThrow("not valid JSON");
  });

  it("uses the default theme until a selection is saved", () => {
    expect(loadTheme(createSavePath())).toBe("midnight");
  });

  it("persists a selected theme", () => {
    const filepath = createSavePath();
    saveTheme("classic-show", filepath);

    expect(loadTheme(filepath)).toBe("classic-show");
  });

  it("rejects unsupported saved themes", () => {
    const filepath = createSavePath();
    writeFileSync(filepath, JSON.stringify({ theme: "unknown" }));

    expect(() => loadTheme(filepath)).toThrow("unsupported theme");
  });

});

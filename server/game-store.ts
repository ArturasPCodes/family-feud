import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import {
  DEFAULT_THEME,
  isThemeId,
  type AnswerCountFilter,
  type RoundMultiplier,
  type TeamIndex,
  type ThemeId,
} from "../src/game/types";
import type { SavedGameSummary } from "../src/game/protocol";
import type { SavedGameSession } from "./game-session";

const defaultSavePath = join(homedir(), ".family-feud", "game-session.json");
const defaultArchiveDirectory = join(homedir(), ".family-feud", "previous-games");
const defaultThemePath = join(homedir(), ".family-feud", "theme.json");
const MAX_ARCHIVED_GAMES = 10;
export const MAX_UNDO_HISTORY = 20;

export interface LoadedSavedGame {
  game: SavedGameSession;
  undoHistory: SavedGameSession[];
}

interface ArchivedGame {
  version: 1;
  id: string;
  savedAt: string;
  game: SavedGameSession;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((item) => typeof item === "number");
}

function isStringPair(value: unknown): value is [string, string] {
  return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === "string");
}

function isNumberPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === "number");
}

function isAnswerCountFilter(value: unknown): value is AnswerCountFilter {
  return value === "any" || value === 4 || value === 5 || value === 6 || value === 7 || value === 8;
}

function isRoundMultiplier(value: unknown): value is RoundMultiplier {
  return value === 1 || value === 2 || value === 3;
}

function isTeamIndex(value: unknown): value is TeamIndex | null {
  return value === null || value === 0 || value === 1;
}

function parseSavedGame(value: unknown): SavedGameSession {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isStringArray(value.questionBankIds) ||
    typeof value.currentRoundId !== "string" ||
    !isStringArray(value.remainingRoundIds) ||
    typeof value.roundNumber !== "number" ||
    !Number.isInteger(value.roundNumber) ||
    !isAnswerCountFilter(value.answerCountFilter) ||
    !isRecord(value.state)
  ) {
    throw new TypeError("The saved game file has an invalid format.");
  }

  const state = value.state;
  if (
    !isNumberArray(state.revealedAnswerIndexes) ||
    !isNumberPair(state.teamScores) ||
    !isStringPair(state.teamNames) ||
    typeof state.misses !== "number" ||
    !Number.isInteger(state.misses) ||
    !isRoundMultiplier(state.roundMultiplier) ||
    typeof state.pointsAwarded !== "boolean" ||
    !isTeamIndex(state.awardedTeam)
  ) {
    throw new TypeError("The saved game state has an invalid format.");
  }

  return {
    version: 1,
    questionBankIds: value.questionBankIds,
    currentRoundId: value.currentRoundId,
    remainingRoundIds: value.remainingRoundIds,
    roundNumber: value.roundNumber,
    answerCountFilter: value.answerCountFilter,
    state: {
      revealedAnswerIndexes: state.revealedAnswerIndexes,
      teamScores: state.teamScores,
      teamNames: state.teamNames,
      misses: state.misses,
      roundMultiplier: state.roundMultiplier,
      pointsAwarded: state.pointsAwarded,
      awardedTeam: state.awardedTeam,
    },
  };
}

function parseArchivedGame(value: unknown, expectedId: string): ArchivedGame {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    value.id !== expectedId ||
    typeof value.savedAt !== "string" ||
    !Number.isFinite(Date.parse(value.savedAt))
  ) {
    throw new TypeError("The archived game file has an invalid format.");
  }

  return {
    version: 1,
    id: expectedId,
    savedAt: value.savedAt,
    game: parseSavedGame(value.game),
  };
}

function hasErrorCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function toSummary(archivedGame: ArchivedGame): SavedGameSummary {
  return {
    id: archivedGame.id,
    savedAt: archivedGame.savedAt,
    roundNumber: archivedGame.game.roundNumber,
    teamNames: [...archivedGame.game.state.teamNames],
    teamScores: [...archivedGame.game.state.teamScores],
  };
}

function isArchiveId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

function readArchivedGame(filepath: string, id: string): ArchivedGame {
  let contents: string;
  try {
    contents = readFileSync(filepath, "utf8");
  } catch (error) {
    throw new Error(`Unable to read archived game ${id} at ${filepath}.`, { cause: error });
  }

  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch (error) {
    throw new Error(`Archived game ${id} at ${filepath} is not valid JSON.`, { cause: error });
  }

  try {
    return parseArchivedGame(value, id);
  } catch (error) {
    throw new Error(`Archived game ${id} at ${filepath} is invalid.`, { cause: error });
  }
}

function writeJsonAtomically(filepath: string, value: unknown, description: string): void {
  const directory = dirname(filepath);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const temporaryPath = join(directory, `${basename(filepath)}.${randomUUID()}.tmp`);

  try {
    writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
    renameSync(temporaryPath, filepath);
  } catch (error) {
    try {
      unlinkSync(temporaryPath);
    } catch (cleanupError) {
      if (!hasErrorCode(cleanupError, "ENOENT")) {
        throw new AggregateError([error, cleanupError], `Unable to save ${description} at ${filepath}.`);
      }
    }
    throw new Error(`Unable to save ${description} at ${filepath}.`, { cause: error });
  }
}

export function loadSavedGame(filepath = defaultSavePath): LoadedSavedGame | undefined {
  let contents: string;
  try {
    contents = readFileSync(filepath, "utf8");
  } catch (error) {
    if (hasErrorCode(error, "ENOENT")) {
      return undefined;
    }
    throw new Error(`Unable to read the saved game at ${filepath}.`, { cause: error });
  }

  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch (error) {
    throw new Error(
      `The saved game at ${filepath} is not valid JSON. Remove the file to start a new game.`,
      { cause: error },
    );
  }

  try {
    if (isRecord(value) && value.storageVersion === 2) {
      if (!Array.isArray(value.undoHistory) || value.undoHistory.length > MAX_UNDO_HISTORY) {
        throw new TypeError("The saved undo history has an invalid format.");
      }

      return {
        game: parseSavedGame(value.game),
        undoHistory: value.undoHistory.map(parseSavedGame),
      };
    }

    return { game: parseSavedGame(value), undoHistory: [] };
  } catch (error) {
    throw new Error(
      `The saved game at ${filepath} is invalid. Remove the file to start a new game.`,
      { cause: error },
    );
  }
}

export function saveGame(
  savedGame: SavedGameSession,
  undoHistory: readonly SavedGameSession[] = [],
  filepath = defaultSavePath,
): void {
  if (undoHistory.length > MAX_UNDO_HISTORY) {
    throw new RangeError(`Undo history cannot exceed ${MAX_UNDO_HISTORY} actions.`);
  }
  writeJsonAtomically(
    filepath,
    { storageVersion: 2, game: savedGame, undoHistory },
    "game",
  );
}

export function loadTheme(filepath = defaultThemePath): ThemeId {
  let contents: string;
  try {
    contents = readFileSync(filepath, "utf8");
  } catch (error) {
    if (hasErrorCode(error, "ENOENT")) {
      return DEFAULT_THEME;
    }
    throw new Error(`Unable to read the saved theme at ${filepath}.`, { cause: error });
  }

  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch (error) {
    throw new Error(`The saved theme at ${filepath} is not valid JSON.`, { cause: error });
  }

  if (!isRecord(value) || !isThemeId(value.theme)) {
    throw new TypeError(`The saved theme at ${filepath} contains an unsupported theme.`);
  }
  return value.theme;
}

export function saveTheme(theme: ThemeId, filepath = defaultThemePath): void {
  if (!isThemeId(theme)) {
    throw new RangeError("The selected theme is not supported.");
  }
  writeJsonAtomically(filepath, { theme }, "theme setting");
}

export function listArchivedGames(directory = defaultArchiveDirectory): SavedGameSummary[] {
  let filenames: string[];
  try {
    filenames = readdirSync(directory).filter((filename) => filename.endsWith(".json"));
  } catch (error) {
    if (hasErrorCode(error, "ENOENT")) {
      return [];
    }
    throw new Error(`Unable to list archived games in ${directory}.`, { cause: error });
  }

  return filenames
    .map((filename) => {
      const id = basename(filename, ".json");
      if (!isArchiveId(id)) {
        throw new Error(`Archived game filename "${filename}" does not contain a valid ID.`);
      }
      return toSummary(readArchivedGame(join(directory, filename), id));
    })
    .sort((left, right) => Date.parse(right.savedAt) - Date.parse(left.savedAt));
}

export function loadArchivedGame(id: string, directory = defaultArchiveDirectory): SavedGameSession {
  if (!isArchiveId(id)) {
    throw new RangeError("The selected saved game ID is invalid.");
  }
  return readArchivedGame(join(directory, `${id}.json`), id).game;
}

export function archiveGame(
  game: SavedGameSession,
  directory = defaultArchiveDirectory,
): SavedGameSummary {
  for (const summary of listArchivedGames(directory)) {
    const archivedGame = loadArchivedGame(summary.id, directory);
    if (JSON.stringify(archivedGame) === JSON.stringify(game)) {
      return summary;
    }
  }

  const archivedGame: ArchivedGame = {
    version: 1,
    id: randomUUID(),
    savedAt: new Date().toISOString(),
    game,
  };
  writeJsonAtomically(join(directory, `${archivedGame.id}.json`), archivedGame, "archived game");

  const archivedGames = listArchivedGames(directory);
  for (const obsoleteGame of archivedGames.slice(MAX_ARCHIVED_GAMES)) {
    unlinkSync(join(directory, `${obsoleteGame.id}.json`));
  }

  return toSummary(archivedGame);
}

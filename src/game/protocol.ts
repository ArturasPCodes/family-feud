import type { AnswerCountFilter, RoundMultiplier, TeamIndex, ThemeId } from "./types";

export interface RevealedAnswer {
  index: number;
  text: string;
  points: number;
}

export interface BoardSnapshot {
  theme: ThemeId;
  round: {
    number: number;
    category: string;
    question: string;
    answerCount: number;
  };
  revealedAnswers: readonly RevealedAnswer[];
  roundScore: number;
  roundMultiplier: RoundMultiplier;
  teamNames: readonly [string, string];
  teamScores: readonly [number, number];
  misses: number;
  pointsAwarded: boolean;
}

export interface HostSnapshot {
  board: BoardSnapshot;
  remainingQuestions: number;
  answerCountFilter: AnswerCountFilter;
  canUndo: boolean;
  previousGames: readonly SavedGameSummary[];
  answerKey: readonly (RevealedAnswer & { revealed: boolean })[];
}

export interface SavedGameSummary {
  id: string;
  savedAt: string;
  roundNumber: number;
  teamNames: readonly [string, string];
  teamScores: readonly [number, number];
}

export type ClientMessage =
  | { type: "join-board" }
  | { type: "join-host"; token: string }
  | { type: "toggle-answer"; index: number }
  | { type: "award-points"; team: TeamIndex }
  | { type: "set-misses"; misses: number }
  | { type: "set-round-multiplier"; multiplier: RoundMultiplier }
  | { type: "set-theme"; theme: ThemeId }
  | { type: "set-answer-count-filter"; answerCount: AnswerCountFilter }
  | { type: "set-team-name"; team: TeamIndex; name: string }
  | { type: "reset-round" }
  | { type: "next-question" }
  | { type: "change-question" }
  | { type: "load-saved-game"; id: string }
  | { type: "undo-last-action" }
  | { type: "new-game" };

export type GameAction = Exclude<ClientMessage, { type: "join-board" | "join-host" }>;

export type ServerMessage =
  | { type: "board-snapshot"; snapshot: BoardSnapshot }
  | { type: "host-snapshot"; snapshot: HostSnapshot }
  | { type: "board-update"; snapshot: BoardSnapshot }
  | { type: "host-update"; snapshot: HostSnapshot }
  | {
      type: "server-error";
      code: "unauthorized" | "invalid-message" | "forbidden";
      message: string;
    };

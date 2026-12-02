import {
  MAX_MISSES,
  MAX_TEAM_NAME_LENGTH,
  awardRoundPoints,
  createInitialGameState,
  discardCurrentRound,
  resetRound,
  revealAnswer,
  setMisses,
  setRoundMultiplier,
  setTeamName,
  unrevealAnswer,
  type GameState,
} from "../src/game/game-state";
import type { BoardSnapshot, HostSnapshot, SavedGameSummary } from "../src/game/protocol";
import {
  DEFAULT_THEME,
  type AnswerCountFilter,
  type Round,
  type RoundMultiplier,
  type TeamIndex,
  type ThemeId,
} from "../src/game/types";

export interface SavedGameSession {
  version: 1;
  questionBankIds: string[];
  currentRoundId: string;
  remainingRoundIds: string[];
  roundNumber: number;
  answerCountFilter: AnswerCountFilter;
  state: {
    revealedAnswerIndexes: number[];
    teamScores: [number, number];
    teamNames: [string, string];
    misses: number;
    roundMultiplier: RoundMultiplier;
    pointsAwarded: boolean;
    awardedTeam: TeamIndex | null;
  };
}

export class GameSession {
  private state: GameState = createInitialGameState();
  private readonly questionBank: readonly Round[];
  private remainingRounds!: Round[];
  private round!: Round;
  private roundNumber = 0;
  private answerCountFilter!: AnswerCountFilter;
  private readonly initialAnswerCountFilter: AnswerCountFilter;

  constructor(
    rounds: Round | readonly Round[],
    initialAnswerCountFilter: AnswerCountFilter = 8,
    savedGame?: SavedGameSession,
  ) {
    this.questionBank = Array.isArray(rounds) ? rounds : [rounds];
    if (this.questionBank.length === 0) {
      throw new RangeError("A game session requires at least one question.");
    }
    if (new Set(this.questionBank.map((round) => round.id)).size !== this.questionBank.length) {
      throw new RangeError("Question IDs must be unique.");
    }

    this.validateAnswerCountFilter(initialAnswerCountFilter);
    this.initialAnswerCountFilter = initialAnswerCountFilter;
    if (savedGame) {
      this.restoreSavedGame(savedGame);
    } else {
      this.answerCountFilter = initialAnswerCountFilter;
      this.remainingRounds = this.shuffleRounds([...this.questionBank]);
      this.round = this.takeNextRound(1);
    }
  }

  private restoreSavedGame(savedGame: SavedGameSession): void {
    if (savedGame.version !== 1) {
      throw new Error(`Saved game version ${String(savedGame.version)} is not supported.`);
    }
    if (!Number.isInteger(savedGame.roundNumber) || savedGame.roundNumber < 1) {
      throw new Error("The saved game has an invalid round number.");
    }
    this.validateAnswerCountFilter(savedGame.answerCountFilter);

    const roundsById = new Map(this.questionBank.map((round) => [round.id, round] as const));
    const savedBankIds = new Set(savedGame.questionBankIds);
    if (savedBankIds.size !== savedGame.questionBankIds.length) {
      throw new Error("The saved game contains duplicate question IDs.");
    }

    const currentRound = roundsById.get(savedGame.currentRoundId);
    if (!currentRound || !savedBankIds.has(savedGame.currentRoundId)) {
      throw new Error(
        "The saved current question is missing from the question bank. Remove the saved game file to start a new game.",
      );
    }

    const remainingIds = new Set<string>();
    const remainingRounds = savedGame.remainingRoundIds.map((id) => {
      if (id === savedGame.currentRoundId || remainingIds.has(id) || !savedBankIds.has(id)) {
        throw new Error("The saved game contains an invalid remaining-question list.");
      }
      remainingIds.add(id);

      const round = roundsById.get(id);
      if (!round) {
        throw new Error(
          "A saved unused question is missing from the question bank. Remove the saved game file to start a new game.",
        );
      }
      return round;
    });

    const addedQuestions = this.questionBank.filter((round) => !savedBankIds.has(round.id));
    const state = savedGame.state;
    if (
      state.revealedAnswerIndexes.some(
        (index) => !Number.isInteger(index) || index < 0 || index >= currentRound.answers.length,
      ) ||
      new Set(state.revealedAnswerIndexes).size !== state.revealedAnswerIndexes.length ||
      state.teamScores.some((score) => !Number.isFinite(score) || score < 0) ||
      state.teamNames.some((name) => !name.trim() || name.length > MAX_TEAM_NAME_LENGTH) ||
      !Number.isInteger(state.misses) ||
      state.misses < 0 ||
      state.misses > MAX_MISSES ||
      (state.roundMultiplier !== 1 && state.roundMultiplier !== 2 && state.roundMultiplier !== 3) ||
      state.pointsAwarded !== (state.awardedTeam !== null) ||
      (state.awardedTeam !== null && state.awardedTeam !== 0 && state.awardedTeam !== 1)
    ) {
      throw new Error("The saved game state is invalid.");
    }

    this.answerCountFilter = savedGame.answerCountFilter;
    this.remainingRounds = [...remainingRounds, ...this.shuffleRounds(addedQuestions)];
    this.roundNumber = savedGame.roundNumber;
    this.round = { ...currentRound, number: savedGame.roundNumber };
    this.state = {
      revealedAnswerIndexes: new Set(state.revealedAnswerIndexes),
      teamScores: [...state.teamScores],
      teamNames: [...state.teamNames],
      misses: state.misses,
      roundMultiplier: state.roundMultiplier,
      pointsAwarded: state.pointsAwarded,
      awardedTeam: state.awardedTeam,
    };
  }

  private validateAnswerCountFilter(answerCount: AnswerCountFilter): void {
    if (
      answerCount !== "any" &&
      answerCount !== 4 &&
      answerCount !== 5 &&
      answerCount !== 6 &&
      answerCount !== 7 &&
      answerCount !== 8
    ) {
      throw new RangeError("The answer count must be any, 4, 5, 6, 7, or 8.");
    }
  }

  private shuffleRounds(rounds: Round[]): Round[] {
    for (let index = rounds.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [rounds[index], rounds[swapIndex]] = [rounds[swapIndex]!, rounds[index]!];
    }
    return rounds;
  }

  private takeNextRound(number: number): Round {
    const candidates = this.remainingRounds
      .map((round, index) => ({ round, index }))
      .filter(
        ({ round }) => this.answerCountFilter === "any" || round.answers.length === this.answerCountFilter,
      );
    if (candidates.length === 0) {
      throw new RangeError("There are no unused questions left for the selected answer count.");
    }

    const selected = candidates[Math.floor(Math.random() * candidates.length)]!;
    const [nextRound] = this.remainingRounds.splice(selected.index, 1);
    if (!nextRound) {
      throw new RangeError("The selected question is no longer available.");
    }
    this.roundNumber = number;
    return { ...nextRound, number };
  }

  private getRemainingQuestionCount(): number {
    return this.remainingRounds.filter(
      (round) => this.answerCountFilter === "any" || round.answers.length === this.answerCountFilter,
    ).length;
  }

  getBoardSnapshot(theme: ThemeId = DEFAULT_THEME): BoardSnapshot {
    const revealedAnswers = [...this.state.revealedAnswerIndexes]
      .sort((left, right) => left - right)
      .map((index) => {
        const answer = this.round.answers[index];
        if (!answer) {
          throw new RangeError(`No answer exists at index ${index}.`);
        }

        return { index, text: answer.text, points: answer.points };
      });

    return {
      theme,
      round: {
        number: this.round.number,
        category: this.round.category,
        question: this.round.question,
        answerCount: this.round.answers.length,
      },
      revealedAnswers,
      roundScore: revealedAnswers.reduce((total, answer) => total + answer.points, 0) * this.state.roundMultiplier,
      roundMultiplier: this.state.roundMultiplier,
      teamNames: [...this.state.teamNames],
      teamScores: [...this.state.teamScores],
      misses: this.state.misses,
      pointsAwarded: this.state.pointsAwarded,
    };
  }

  getHostSnapshot(
    previousGames: readonly SavedGameSummary[] = [],
    canUndo = false,
    theme: ThemeId = DEFAULT_THEME,
  ): HostSnapshot {
    return {
      board: this.getBoardSnapshot(theme),
      remainingQuestions: this.getRemainingQuestionCount(),
      answerCountFilter: this.answerCountFilter,
      canUndo,
      previousGames,
      answerKey: this.round.answers.map((answer, index) => ({
        ...answer,
        index,
        revealed: this.state.revealedAnswerIndexes.has(index),
      })),
    };
  }

  getSavedGame(): SavedGameSession {
    const teamScores: [number, number] = [...this.state.teamScores];
    const teamNames: [string, string] = [...this.state.teamNames];
    return {
      version: 1,
      questionBankIds: this.questionBank.map((round) => round.id),
      currentRoundId: this.round.id,
      remainingRoundIds: this.remainingRounds.map((round) => round.id),
      roundNumber: this.roundNumber,
      answerCountFilter: this.answerCountFilter,
      state: {
        revealedAnswerIndexes: [...this.state.revealedAnswerIndexes],
        teamScores,
        teamNames,
        misses: this.state.misses,
        roundMultiplier: this.state.roundMultiplier,
        pointsAwarded: this.state.pointsAwarded,
        awardedTeam: this.state.awardedTeam,
      },
    };
  }

  reveal(index: number): void {
    this.state = revealAnswer(this.state, index, this.round);
  }

  toggleAnswer(index: number): void {
    this.state = this.state.revealedAnswerIndexes.has(index)
      ? unrevealAnswer(this.state, index, this.round)
      : revealAnswer(this.state, index, this.round);
  }

  award(team: TeamIndex): void {
    this.state = awardRoundPoints(this.state, this.round, team);
  }

  updateMisses(misses: number): void {
    this.state = setMisses(this.state, misses);
  }

  updateRoundMultiplier(multiplier: RoundMultiplier): void {
    this.state = setRoundMultiplier(this.state, multiplier, this.round);
  }

  updateAnswerCountFilter(answerCount: AnswerCountFilter): void {
    this.validateAnswerCountFilter(answerCount);
    this.answerCountFilter = answerCount;
  }

  updateTeamName(team: TeamIndex, name: string): void {
    this.state = setTeamName(this.state, team, name);
  }

  resetCurrentRound(): void {
    this.state = resetRound(this.state);
  }

  nextQuestion(): void {
    const nextRound = this.takeNextRound(this.roundNumber + 1);
    this.state = resetRound(this.state);
    this.round = nextRound;
  }

  changeQuestion(): void {
    const replacementRound = this.takeNextRound(this.roundNumber);
    this.state = discardCurrentRound(this.state, this.round);
    this.round = replacementRound;
  }

  startNewGame(): void {
    this.state = createInitialGameState();
    this.answerCountFilter = this.initialAnswerCountFilter;
    this.remainingRounds = this.shuffleRounds([...this.questionBank]);
    this.roundNumber = 0;
    this.round = this.takeNextRound(1);
  }
}

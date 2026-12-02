import type { Round, RoundMultiplier, TeamIndex } from "./types";

export const MAX_MISSES = 3;
export const MAX_TEAM_NAME_LENGTH = 24;

export interface GameState {
  revealedAnswerIndexes: ReadonlySet<number>;
  teamScores: readonly [number, number];
  teamNames: readonly [string, string];
  misses: number;
  roundMultiplier: RoundMultiplier;
  pointsAwarded: boolean;
  awardedTeam: TeamIndex | null;
}

export function createInitialGameState(): GameState {
  return {
    revealedAnswerIndexes: new Set(),
    teamScores: [0, 0],
    teamNames: ["The Bright Sparks", "The Quick Thinkers"],
    misses: 0,
    roundMultiplier: 1,
    pointsAwarded: false,
    awardedTeam: null,
  };
}

function validateAnswerIndex(index: number, round: Round): void {
  if (!Number.isInteger(index) || index < 0 || index >= round.answers.length) {
    throw new RangeError(`Answer index ${index} is out of range.`);
  }
}

function updateAwardedTeamScore(state: GameState, points: number): readonly [number, number] {
  if (state.awardedTeam === null) {
    return state.teamScores;
  }

  const teamScores: [number, number] = [...state.teamScores];
  teamScores[state.awardedTeam] += points * state.roundMultiplier;
  return teamScores;
}

export function calculateRoundScore(round: Round, revealedIndexes: ReadonlySet<number>): number {
  return [...revealedIndexes].reduce((total, index) => {
    const answer = round.answers[index];
    if (!answer) {
      throw new RangeError(`No answer exists at index ${index}.`);
    }

    return total + answer.points;
  }, 0);
}

export function revealAnswer(state: GameState, index: number, round: Round): GameState {
  validateAnswerIndex(index, round);
  if (state.revealedAnswerIndexes.has(index)) {
    return state;
  }

  const answer = round.answers[index];
  if (!answer) {
    throw new RangeError(`No answer exists at index ${index}.`);
  }

  const revealedAnswerIndexes = new Set(state.revealedAnswerIndexes);
  revealedAnswerIndexes.add(index);
  return {
    ...state,
    revealedAnswerIndexes,
    teamScores: updateAwardedTeamScore(state, answer.points),
  };
}

export function unrevealAnswer(state: GameState, index: number, round: Round): GameState {
  validateAnswerIndex(index, round);
  if (!state.revealedAnswerIndexes.has(index)) {
    return state;
  }

  const answer = round.answers[index];
  if (!answer) {
    throw new RangeError(`No answer exists at index ${index}.`);
  }

  const revealedAnswerIndexes = new Set(state.revealedAnswerIndexes);
  revealedAnswerIndexes.delete(index);
  return {
    ...state,
    revealedAnswerIndexes,
    teamScores: updateAwardedTeamScore(state, -answer.points),
  };
}

export function setMisses(state: GameState, misses: number): GameState {
  if (!Number.isInteger(misses) || misses < 0 || misses > MAX_MISSES) {
    throw new RangeError(`Misses must be an integer from 0 to ${MAX_MISSES}.`);
  }

  return { ...state, misses };
}

export function setRoundMultiplier(
  state: GameState,
  multiplier: RoundMultiplier,
  round: Round,
): GameState {
  if (multiplier !== 1 && multiplier !== 2 && multiplier !== 3) {
    throw new RangeError("The round multiplier must be 1, 2, or 3.");
  }
  if (state.roundMultiplier === multiplier) {
    return state;
  }

  const teamScores: [number, number] = [...state.teamScores];
  if (state.awardedTeam !== null) {
    const roundScore = calculateRoundScore(round, state.revealedAnswerIndexes);
    teamScores[state.awardedTeam] += roundScore * (multiplier - state.roundMultiplier);
  }

  return { ...state, roundMultiplier: multiplier, teamScores };
}

export function setTeamName(state: GameState, team: TeamIndex, name: string): GameState {
  const normalizedName = name.trim();
  if (normalizedName.length === 0 || normalizedName.length > MAX_TEAM_NAME_LENGTH) {
    throw new RangeError(`Team names must be between 1 and ${MAX_TEAM_NAME_LENGTH} characters.`);
  }

  const teamNames: [string, string] = [...state.teamNames];
  teamNames[team] = normalizedName;
  return { ...state, teamNames };
}

export function awardRoundPoints(state: GameState, round: Round, team: TeamIndex): GameState {
  const points = calculateRoundScore(round, state.revealedAnswerIndexes) * state.roundMultiplier;
  if (state.pointsAwarded || points === 0) {
    return state;
  }

  const teamScores: [number, number] = [...state.teamScores];
  teamScores[team] += points;
  return { ...state, teamScores, pointsAwarded: true, awardedTeam: team };
}

export function resetRound(state: GameState): GameState {
  return {
    ...state,
    revealedAnswerIndexes: new Set(),
    misses: 0,
    roundMultiplier: 1,
    pointsAwarded: false,
    awardedTeam: null,
  };
}

export function discardCurrentRound(state: GameState, round: Round): GameState {
  const teamScores: [number, number] = [...state.teamScores];
  if (state.awardedTeam !== null) {
    teamScores[state.awardedTeam] -=
      calculateRoundScore(round, state.revealedAnswerIndexes) * state.roundMultiplier;
  }

  return {
    ...state,
    teamScores,
    revealedAnswerIndexes: new Set(),
    misses: 0,
    roundMultiplier: 1,
    pointsAwarded: false,
    awardedTeam: null,
  };
}

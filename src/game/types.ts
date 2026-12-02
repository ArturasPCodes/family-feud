export interface Answer {
  text: string;
  points: number;
}

export interface Round {
  id: string;
  number: number;
  category: string;
  question: string;
  answers: readonly Answer[];
}

export type RoundMultiplier = 1 | 2 | 3;
export type AnswerCountFilter = "any" | 4 | 5 | 6 | 7 | 8;

export type TeamIndex = 0 | 1;

export const THEMES = [
  { id: "midnight", label: "Midnight" },
  { id: "classic-show", label: "Classic Show" },
  { id: "neon-arcade", label: "Neon Arcade" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "midnight";

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

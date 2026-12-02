import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Round } from "../src/game/types";

const defaultDataDirectory = fileURLToPath(new URL("../data/questions/", import.meta.url));

interface SourceAnswer {
  answer: string;
  points: number;
}

interface SourceQuestion {
  question: string;
  answers: SourceAnswer[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeQuestion(question: string): string {
  return question.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function parseQuestionFile(filename: string, content: string): SourceQuestion[] {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch (error) {
    throw new Error(`Unable to parse question data in ${filename}.`, { cause: error });
  }

  if (!Array.isArray(value)) {
    throw new TypeError(`Question data in ${filename} must be a JSON array.`);
  }

  return value.map((entry, entryIndex) => {
    if (!isRecord(entry) || typeof entry.question !== "string" || !entry.question.trim()) {
      throw new TypeError(`Question ${entryIndex + 1} in ${filename} has no valid question text.`);
    }
    if (!Array.isArray(entry.answers) || entry.answers.length === 0) {
      throw new TypeError(`Question ${entryIndex + 1} in ${filename} has no answers.`);
    }

    const answers = entry.answers.map((answer, answerIndex): SourceAnswer => {
      if (
        !isRecord(answer) ||
        typeof answer.answer !== "string" ||
        !answer.answer.trim() ||
        typeof answer.points !== "number" ||
        !Number.isFinite(answer.points)
      ) {
        throw new TypeError(
          `Answer ${answerIndex + 1} for question ${entryIndex + 1} in ${filename} is invalid.`,
        );
      }

      return { answer: answer.answer.trim(), points: answer.points };
    });

    return { question: entry.question.trim(), answers };
  });
}

export function loadQuestionBank(dataDirectory = defaultDataDirectory): Round[] {
  const filenames = readdirSync(dataDirectory)
    .filter((filename) => filename.toLowerCase().endsWith(".json"))
    .sort();
  const seenQuestions = new Set<string>();
  const rounds: Round[] = [];

  for (const filename of filenames) {
    const filepath = join(dataDirectory, filename);
    const sourceQuestions = parseQuestionFile(filename, readFileSync(filepath, "utf8"));
    const source = basename(filename, ".json").toUpperCase();
    const sourceMatch = /^FEUD(\d+)_(\d+)$/.exec(source);
    const category = sourceMatch
      ? `FEUD ${sourceMatch[1]} - SET ${sourceMatch[2]}`
      : source;

    sourceQuestions.forEach((sourceQuestion, index) => {
      const normalizedQuestion = normalizeQuestion(sourceQuestion.question);
      if (seenQuestions.has(normalizedQuestion)) {
        return;
      }
      seenQuestions.add(normalizedQuestion);

      rounds.push({
        id: `${filename}:${index + 1}`,
        number: rounds.length + 1,
        category,
        question: sourceQuestion.question,
        answers: sourceQuestion.answers
          .map(({ answer, points }) => ({ text: answer, points }))
          .sort((left, right) => right.points - left.points),
      });
    });
  }

  if (rounds.length === 0) {
    throw new Error(`No question data was found in ${dataDirectory}.`);
  }

  return rounds;
}

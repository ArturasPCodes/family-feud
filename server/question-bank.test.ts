import { describe, expect, it } from "vitest";
import { loadQuestionBank } from "./question-bank";

describe("question bank", () => {
  it("loads the scraper questions and deduplicates repeated question text", () => {
    const rounds = loadQuestionBank();
    const normalizedQuestions = rounds.map((round) =>
      round.question.trim().replace(/\s+/g, " ").toLocaleLowerCase(),
    );

    expect(rounds.length).toBeGreaterThan(0);
    expect(new Set(normalizedQuestions).size).toBe(rounds.length);
    expect(rounds.some((round) => round.answers.length === 8)).toBe(true);
    expect(rounds[0]).toMatchObject({
      id: expect.any(String),
      category: expect.any(String),
      question: expect.any(String),
    });
    expect(rounds[0]?.answers.length).toBeGreaterThan(0);
    expect(rounds[0]?.answers[0]).toMatchObject({
      text: expect.any(String),
      points: expect.any(Number),
    });
    expect(
      rounds.every((round) =>
        round.answers.every((answer, index) => index === 0 || round.answers[index - 1]!.points >= answer.points),
      ),
    ).toBe(true);
  });
});

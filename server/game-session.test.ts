import { describe, expect, it } from "vitest";
import { sampleRound } from "./data/sample-round";
import { GameSession } from "./game-session";

describe("game session snapshots", () => {
  it("includes the selected theme in public board snapshots", () => {
    const session = new GameSession(sampleRound, "any");

    expect(session.getBoardSnapshot("neon-arcade").theme).toBe("neon-arcade");
  });

  it("keeps unrevealed answers out of the public board snapshot", () => {
    const session = new GameSession(sampleRound, "any");
    const publicSnapshot = JSON.stringify(session.getBoardSnapshot());

    expect(publicSnapshot).not.toContain("Brush their teeth");
    expect(publicSnapshot).not.toContain('"points":31');
  });

  it("sends the complete answer key only in the host snapshot", () => {
    const session = new GameSession(sampleRound, "any");

    expect(session.getHostSnapshot().answerKey).toHaveLength(6);
    expect(session.getHostSnapshot().answerKey[0]).toMatchObject({
      text: "Brush their teeth",
      points: 31,
      revealed: false,
    });
  });

  it("publishes revealed answers and updated scores to both snapshots", () => {
    const session = new GameSession(sampleRound, "any");
    session.reveal(0);
    session.award(1);

    expect(session.getBoardSnapshot()).toMatchObject({
      revealedAnswers: [{ index: 0, text: "Brush their teeth", points: 31 }],
      teamScores: [0, 31],
      roundScore: 31,
    });
    expect(session.getHostSnapshot().answerKey[0]?.revealed).toBe(true);
  });

  it("unreveals an answer and removes its previously awarded points", () => {
    const session = new GameSession(sampleRound, "any");
    session.reveal(0);
    session.award(1);
    session.toggleAnswer(0);

    expect(session.getBoardSnapshot()).toMatchObject({
      revealedAnswers: [],
      teamScores: [0, 0],
      roundScore: 0,
    });
    expect(session.getHostSnapshot().answerKey[0]?.revealed).toBe(false);
  });

  it("uses each question once, keeps scores when advancing, and reports when the pool is empty", () => {
    const rounds = [
      { ...sampleRound, id: "round-one", question: "First question" },
      { ...sampleRound, id: "round-two", question: "Second question" },
      { ...sampleRound, id: "round-three", question: "Third question" },
    ];
    const session = new GameSession(rounds, "any");
    const questions = new Set([session.getBoardSnapshot().round.question]);

    session.reveal(0);
    session.award(0);
    expect(session.getHostSnapshot().remainingQuestions).toBe(2);
    expect(session.getBoardSnapshot().round.number).toBe(1);

    session.nextQuestion();
    questions.add(session.getBoardSnapshot().round.question);
    expect(session.getBoardSnapshot().teamScores).toEqual([31, 0]);
    expect(session.getBoardSnapshot().round.number).toBe(2);
    expect(session.getBoardSnapshot().revealedAnswers).toHaveLength(0);

    session.nextQuestion();
    questions.add(session.getBoardSnapshot().round.question);
    expect(session.getBoardSnapshot().round.number).toBe(3);
    expect(questions.size).toBe(3);
    expect(session.getHostSnapshot().remainingQuestions).toBe(0);
    expect(() => session.nextQuestion()).toThrow("There are no unused questions left");
  });

  it("replaces a question without advancing the round and removes its awarded points", () => {
    const rounds = [
      { ...sampleRound, id: "round-one", question: "First question" },
      { ...sampleRound, id: "round-two", question: "Second question" },
      { ...sampleRound, id: "round-three", question: "Third question" },
    ];
    const session = new GameSession(rounds, "any");
    const firstQuestion = session.getBoardSnapshot().round.question;

    session.updateRoundMultiplier(2);
    session.reveal(0);
    session.award(0);
    expect(session.getBoardSnapshot().teamScores).toEqual([62, 0]);

    session.changeQuestion();
    const replacementQuestion = session.getBoardSnapshot().round.question;
    expect(replacementQuestion).not.toBe(firstQuestion);
    expect(session.getBoardSnapshot()).toMatchObject({
      round: { number: 1 },
      revealedAnswers: [],
      roundMultiplier: 1,
      teamScores: [0, 0],
    });

    session.nextQuestion();
    expect(session.getBoardSnapshot().round.number).toBe(2);
    expect(session.getBoardSnapshot().round.question).not.toBe(firstQuestion);
    expect(session.getBoardSnapshot().round.question).not.toBe(replacementQuestion);
  });

  it("starts a new game with a reshuffled pool and reset scores", () => {
    const rounds = [
      { ...sampleRound, id: "round-one", question: "First question" },
      { ...sampleRound, id: "round-two", question: "Second question" },
    ];
    const session = new GameSession(rounds, "any");
    session.reveal(0);
    session.award(1);
    session.nextQuestion();
    session.startNewGame();

    expect(session.getBoardSnapshot().round.number).toBe(1);
    expect(session.getBoardSnapshot().teamScores).toEqual([0, 0]);
    expect(session.getHostSnapshot().remainingQuestions).toBe(1);
  });

  it("filters upcoming questions by answer count without repeating used questions", () => {
    const rounds = [4, 5, 6, 7, 8].map((answerCount) => ({
      ...sampleRound,
      id: `round-${answerCount}`,
      question: `Question with ${answerCount} answers`,
      answers: Array.from({ length: answerCount }, (_, index) => ({
        text: `Answer ${index + 1}`,
        points: answerCount - index,
      })),
    }));
    const answerCounts = [4, 5, 6, 7, 8] as const;
    const session = new GameSession(rounds);
    const initialAnswerCount = session.getBoardSnapshot().round.answerCount;
    const firstFilteredCount = answerCounts.find((count) => count !== initialAnswerCount)!;

    session.updateAnswerCountFilter(firstFilteredCount);
    expect(session.getHostSnapshot().remainingQuestions).toBe(1);
    expect(session.getHostSnapshot().answerCountFilter).toBe(firstFilteredCount);
    session.nextQuestion();
    expect(session.getBoardSnapshot().round.answerCount).toBe(firstFilteredCount);

    const nextFilteredCount = answerCounts.find(
      (count) => count !== initialAnswerCount && count !== firstFilteredCount,
    )!;
    session.updateAnswerCountFilter(nextFilteredCount);
    session.nextQuestion();
    expect(session.getBoardSnapshot().round.answerCount).toBe(nextFilteredCount);

    session.updateAnswerCountFilter(firstFilteredCount);
    expect(session.getHostSnapshot().remainingQuestions).toBe(0);
    expect(() => session.nextQuestion()).toThrow("There are no unused questions");
  });

  it("updates the round score and awarded team when the multiplier changes", () => {
    const session = new GameSession(sampleRound, "any");
    session.updateRoundMultiplier(2);
    session.reveal(0);

    expect(session.getBoardSnapshot().roundScore).toBe(62);
    expect(session.getBoardSnapshot().roundMultiplier).toBe(2);

    session.award(0);
    session.updateRoundMultiplier(3);

    expect(session.getBoardSnapshot().roundScore).toBe(93);
    expect(session.getBoardSnapshot().teamScores).toEqual([93, 0]);
  });

  it("starts a new game with an eight-answer question", () => {
    const rounds = [4, 5, 6, 7, 8].map((answerCount) => ({
      ...sampleRound,
      id: `round-${answerCount}`,
      question: `Question with ${answerCount} answers`,
      answers: Array.from({ length: answerCount }, (_, index) => ({
        text: `Answer ${index + 1}`,
        points: answerCount - index,
      })),
    }));
    const session = new GameSession(rounds);

    expect(session.getBoardSnapshot().round.answerCount).toBe(8);
    expect(session.getHostSnapshot().answerCountFilter).toBe(8);

    session.updateAnswerCountFilter(4);
    session.nextQuestion();
    expect(session.getBoardSnapshot().round.answerCount).toBe(4);

    session.startNewGame();
    expect(session.getBoardSnapshot().round.number).toBe(1);
    expect(session.getBoardSnapshot().round.answerCount).toBe(8);
    expect(session.getHostSnapshot().answerCountFilter).toBe(8);
  });

  it("restores the current round, score, settings, and unused questions", () => {
    const rounds = [
      { ...sampleRound, id: "round-one", question: "First question" },
      { ...sampleRound, id: "round-two", question: "Second question" },
      { ...sampleRound, id: "round-three", question: "Third question" },
    ];
    const session = new GameSession(rounds, "any");
    const firstQuestion = session.getBoardSnapshot().round.question;
    session.updateAnswerCountFilter(6);
    session.updateRoundMultiplier(2);
    session.reveal(0);
    session.award(1);
    session.updateTeamName(0, "Comets");

    const resumed = new GameSession(rounds, 8, session.getSavedGame());

    expect(resumed.getBoardSnapshot()).toEqual(session.getBoardSnapshot());
    expect(resumed.getHostSnapshot()).toEqual(session.getHostSnapshot());
    resumed.nextQuestion();
    const secondQuestion = resumed.getBoardSnapshot().round.question;
    expect(secondQuestion).not.toBe(firstQuestion);
    expect(resumed.getBoardSnapshot().teamScores).toEqual([0, 62]);

    resumed.nextQuestion();
    expect(resumed.getBoardSnapshot().round.number).toBe(3);
    expect(resumed.getBoardSnapshot().round.question).not.toBe(firstQuestion);
    expect(resumed.getBoardSnapshot().round.question).not.toBe(secondQuestion);
    expect(resumed.getHostSnapshot().remainingQuestions).toBe(0);
  });
});

import type { Round } from "../../src/game/types";

export const sampleRound: Round = {
  id: "before-bed",
  number: 1,
  category: "THE EVERYDAY",
  question: "Name something people do before going to bed",
  answers: [
    { text: "Brush their teeth", points: 31 },
    { text: "Set an alarm", points: 24 },
    { text: "Get into pajamas", points: 18 },
    { text: "Read a book", points: 12 },
    { text: "Wash their face", points: 9 },
    { text: "Say goodnight", points: 6 },
  ],
};

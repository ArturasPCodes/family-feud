# Family Feud Night

## Run a game on your local network

1. Install dependencies with `npm install`.
2. Start the app with `npm run dev`.
3. Keep the terminal open. It prints a **Public board** URL and a private **Host** URL for each detected local network address.
4. Open the public board URL on the shared display and the host URL on the facilitator's device. Both devices must be on the same Wi-Fi or local network.

The host URL contains a private token and gives access to the answer key. Do not share it with players. The token is saved in your user folder at `.family-feud/host-token`, so a bookmarked host URL keeps working across server restarts. To rotate the token, stop the server, delete that file, and start the app again; the terminal will print the new host URL. Game progress and up to 20 undo steps are saved to `.family-feud/game-session.json` after each host action and restored when the server starts. Use **Undo last action** on the host screen to reverse the latest change. Starting a new game or loading a previous one archives the current game. The host can restore one of the 10 most recent archived games from **Previous games**. If a saved game becomes invalid after changing the question data, stop the server and delete `game-session.json` to start fresh. If Windows Firewall prompts, allow Node.js on the private network.

Choose **Midnight**, **Classic Show**, or **Neon Arcade** from the theme selector in the host header. The selected theme updates both screens and is saved in `.family-feud/theme.json`.

From the host **Misses** panel, click **Sound off** once to enable audio. The same button turns sounds on or off, and effects play on the host device: revealed answers play a fuller chime, while new misses play a longer descending buzzer. This avoids needing a separate audio-unlock click on the public display.

The public board receives only revealed answers; the full answer key stays on the server and is sent only to a host connection with the current token.

Questions and answers live in `data/questions` and are loaded by the server when it starts. Run the scraper with `python scraper/scraper.py` to save or refresh question files in that folder, regardless of the current working directory. Keep this data outside `src`; the answer key should remain server-side rather than being bundled into the browser app. Duplicate question text is included only once, and answers are ordered from highest to lowest points. The host can adjust the current question's multiplier with **+ / −** between 1x and 3x, and filter upcoming questions with five dots for exact answer counts 4-8; click the selected dot again to allow any count. Each new question starts at 1x. The multiplier changes round points and the team's awarded score. A new game always starts at round 1 with an 8-answer question. **Change question** replaces the current question without advancing the round and removes any points awarded for the discarded question. **Next round** advances one unused matching question at a time in shuffled order. **Reset question** clears the current board without changing questions, and **New game** resets scores and reshuffles the pool.

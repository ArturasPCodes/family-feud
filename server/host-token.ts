import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

function hasErrorCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function readHostToken(filepath: string): string {
  const token = readFileSync(filepath, "utf8").trim();
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) {
    throw new Error(`The saved host token in ${filepath} is invalid. Remove the file to generate a new token.`);
  }
  return token;
}

export function getOrCreateHostToken(directory = join(homedir(), ".family-feud")): string {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const filepath = join(directory, "host-token");

  try {
    return readHostToken(filepath);
  } catch (error) {
    if (!hasErrorCode(error, "ENOENT")) {
      throw new Error(`Unable to read the saved host token at ${filepath}.`, { cause: error });
    }
  }

  const token = randomBytes(24).toString("base64url");
  try {
    writeFileSync(filepath, `${token}\n`, { encoding: "utf8", flag: "wx", mode: 0o600 });
  } catch (error) {
    if (hasErrorCode(error, "EEXIST")) {
      return readHostToken(filepath);
    }
    throw new Error(`Unable to save the host token at ${filepath}.`, { cause: error });
  }

  return token;
}

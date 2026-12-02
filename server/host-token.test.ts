import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getOrCreateHostToken } from "./host-token";

describe("persistent host token", () => {
  const directories: string[] = [];

  afterEach(() => {
    for (const directory of directories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  function createTokenDirectory(): string {
    const directory = mkdtempSync(join(tmpdir(), "family-feud-token-"));
    directories.push(directory);
    return directory;
  }

  it("reuses the same private token across server starts", () => {
    const directory = createTokenDirectory();
    const firstToken = getOrCreateHostToken(directory);

    expect(getOrCreateHostToken(directory)).toBe(firstToken);
    expect(readFileSync(join(directory, "host-token"), "utf8").trim()).toBe(firstToken);
    expect(firstToken).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it("rejects a corrupted saved token instead of silently replacing it", () => {
    const directory = createTokenDirectory();
    writeFileSync(join(directory, "host-token"), "invalid-token");

    expect(() => getOrCreateHostToken(directory)).toThrow("saved host token");
  });
});

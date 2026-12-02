import { MAX_UNDO_HISTORY } from "./game-store";
import type { SavedGameSession } from "./game-session";

export class UndoHistory {
  private snapshots: SavedGameSession[];

  constructor(snapshots: readonly SavedGameSession[] = []) {
    if (snapshots.length > MAX_UNDO_HISTORY) {
      throw new RangeError(`Undo history cannot exceed ${MAX_UNDO_HISTORY} actions.`);
    }
    this.snapshots = [...snapshots];
  }

  get canUndo(): boolean {
    return this.snapshots.length > 0;
  }

  getAll(): SavedGameSession[] {
    return [...this.snapshots];
  }

  peek(): SavedGameSession | undefined {
    return this.snapshots.at(-1);
  }

  record(snapshot: SavedGameSession): void {
    this.snapshots = [...this.snapshots, snapshot].slice(-MAX_UNDO_HISTORY);
  }

  removeLast(): void {
    this.snapshots = this.snapshots.slice(0, -1);
  }

  clear(): void {
    this.snapshots = [];
  }
}

import type { HistoryCommand, HistoryEntryMeta } from '../../types';

export interface HistorySnapshot {
  entries: HistoryEntryMeta[];
  cursor: number; // -1 = initial state, 0..entries.length-1 = applied command index
  canUndo: boolean;
  canRedo: boolean;
  totalBytes: number;
}

/**
 * Command-pattern History Manager with memory-budgeted eviction,
 * snapshot jump-to-state, and deterministic resource disposal (.dispose()).
 */
export class HistoryManager {
  private commands: HistoryCommand[] = [];
  private cursor = -1;
  private maxEntries: number;
  private maxBytes: number;
  private listeners = new Set<() => void>();

  constructor(maxEntries = 200, maxBytes = 256 * 1024 * 1024) {
    this.maxEntries = maxEntries;
    this.maxBytes = maxBytes;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  execute(command: HistoryCommand): void {
    // Discard redo branch and dispose its resources
    if (this.cursor < this.commands.length - 1) {
      const discarded = this.commands.splice(this.cursor + 1);
      for (const cmd of discarded) {
        cmd.dispose?.();
      }
    }

    command.execute();
    this.commands.push(command);
    this.cursor = this.commands.length - 1;
    this.enforceBudget();
    this.emit();
  }

  undo(): boolean {
    if (this.cursor < 0) return false;
    const cmd = this.commands[this.cursor];
    if (!cmd) return false;
    cmd.undo();
    this.cursor -= 1;
    this.emit();
    return true;
  }

  redo(): boolean {
    if (this.cursor >= this.commands.length - 1) return false;
    const nextCmd = this.commands[this.cursor + 1];
    if (!nextCmd) return false;
    nextCmd.execute();
    this.cursor += 1;
    this.emit();
    return true;
  }

  /** Jump directly to a given command index (-1 = initial state) */
  jumpTo(targetIndex: number): void {
    const clamped = Math.max(-1, Math.min(this.commands.length - 1, targetIndex));
    while (this.cursor > clamped) {
      const cmd = this.commands[this.cursor];
      cmd?.undo();
      this.cursor -= 1;
    }
    while (this.cursor < clamped) {
      const cmd = this.commands[this.cursor + 1];
      cmd?.execute();
      this.cursor += 1;
    }
    this.emit();
  }

  clear(): void {
    for (const cmd of this.commands) {
      cmd.dispose?.();
    }
    this.commands = [];
    this.cursor = -1;
    this.emit();
  }

  getSnapshot(): HistorySnapshot {
    let totalBytes = 0;
    const entries: HistoryEntryMeta[] = this.commands.map((cmd) => {
      const bytes = cmd.byteSize?.() ?? 256;
      totalBytes += bytes;
      return {
        id: cmd.id,
        label: cmd.label,
        toolId: cmd.toolId,
        timestamp: cmd.timestamp,
        compressed: bytes > 4096,
        byteSize: bytes,
      };
    });

    return {
      entries,
      cursor: this.cursor,
      canUndo: this.cursor >= 0,
      canRedo: this.cursor < this.commands.length - 1,
      totalBytes,
    };
  }

  private enforceBudget(): void {
    while (this.commands.length > this.maxEntries && this.cursor > 0) {
      const evicted = this.commands.shift();
      evicted?.dispose?.();
      this.cursor -= 1;
    }

    let totalBytes = this.commands.reduce((sum, c) => sum + (c.byteSize?.() ?? 256), 0);
    while (totalBytes > this.maxBytes && this.commands.length > 1 && this.cursor > 0) {
      const evicted = this.commands.shift();
      const size = evicted?.byteSize?.() ?? 256;
      evicted?.dispose?.();
      this.cursor -= 1;
      totalBytes -= size;
    }
  }
}

/**
 * Simple RLE compressor for Uint8ClampedArray RGBA regions to shrink history snapshots in RAM.
 */
export function compressRgbaRle(rgba: Uint8ClampedArray): Uint8Array {
  const out: number[] = [];
  const pixelCount = rgba.length >>> 2;
  let i = 0;
  while (i < pixelCount) {
    const base = i * 4;
    const r = rgba[base]!;
    const g = rgba[base + 1]!;
    const b = rgba[base + 2]!;
    const a = rgba[base + 3]!;
    let run = 1;
    while (
      run < 255 &&
      i + run < pixelCount &&
      rgba[(i + run) * 4] === r &&
      rgba[(i + run) * 4 + 1] === g &&
      rgba[(i + run) * 4 + 2] === b &&
      rgba[(i + run) * 4 + 3] === a
    ) {
      run++;
    }
    out.push(run, r, g, b, a);
    i += run;
  }
  return new Uint8Array(out);
}

export function decompressRgbaRle(packed: Uint8Array, byteLength: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(byteLength);
  let outIdx = 0;
  for (let i = 0; i + 4 < packed.length; i += 5) {
    const run = packed[i]!;
    const r = packed[i + 1]!;
    const g = packed[i + 2]!;
    const b = packed[i + 3]!;
    const a = packed[i + 4]!;
    for (let k = 0; k < run && outIdx + 3 < out.length; k++) {
      out[outIdx++] = r;
      out[outIdx++] = g;
      out[outIdx++] = b;
      out[outIdx++] = a;
    }
  }
  return out;
}

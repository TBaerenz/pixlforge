export interface HistoryCommand {
  readonly id: string;
  readonly label: string;
  readonly toolId?: string;
  readonly timestamp: number;
  execute(): void;
  undo(): void;
  /** Release any GPU/ImageBitmap/Offscreen buffers held exclusively by this command */
  dispose?(): void;
  /** Optional estimated memory footprint in bytes for snapshot compression / pruning */
  byteSize?(): number;
}

export interface HistoryEntryMeta {
  id: string;
  label: string;
  toolId?: string;
  timestamp: number;
  compressed: boolean;
  byteSize: number;
}

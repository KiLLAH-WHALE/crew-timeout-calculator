/**
 * TripTypeModule Type Definitions
 */

export interface TripTypeConfig {
  id: string;
  label: string;
  shortBadge: string;
  needsSkd: boolean;
  skdOnly: boolean;
  skdThresholdLabel: string;
  footnote: string;
  maxSkdMinutes?: number;
  maxDutyMinutes?: number;
  addsOneMinuteOver?: boolean;
}

export interface TripTypeAdapter {
  /** Core formula: given SKD minutes (already capped), return max duty minutes */
  calcMaxMins(skdMinutes: number): number;

  /** Validate raw SKD input, returns capped value and optional warning */
  validateSkd(rawSkdMinutes: number): { capped: number; warning?: string };

  /** Validate block + release against duty limit */
  validateBlock(
    blockMinutes: number,
    releaseMinutes: number,
    skdMinutes: number
  ): { valid: boolean; warning?: string };

  /** Metadata for UI */
  getBadge(): string;
  getFootnote(): string | null;
  getSkdHelperText(): string;
  needsSkd(): boolean;
  getSkdThresholdLabel(): string;

  /** Engine flags */
  addsOneMinuteOver(): boolean;
  getMaxSkdMinutes(): number | null;
  getMaxDutyMinutes(): number | null;
}

/** Factory function */
export function createTripTypeAdapter(config: TripTypeConfig): TripTypeAdapter;

/**
 * AlignmentPolicy Type Definitions
 */

export interface AlignmentPolicy {
  /**
   * Given now, check-in (in current TZ), and timeout (in current TZ),
   * return the aligned "now" for remaining-time calculation
   */
  align(
    nowMinutes: number,
    checkinCurrentTzMinutes: number,
    timeoutCurrentTzMinutes: number
  ): number;
}

/** Creates a DayBoundaryPolicy - aligns based on calendar day comparison */
export function createDayBoundaryPolicy(): AlignmentPolicy;

/** Creates a FixedThresholdPolicy - aligns when now is more than threshold minutes before check-in */
export function createFixedThresholdPolicy(
  thresholdMinutes: number
): AlignmentPolicy;

/** Creates a NoAlignmentPolicy - never aligns */
export function createNoAlignmentPolicy(): AlignmentPolicy;

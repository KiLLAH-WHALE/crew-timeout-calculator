/**
 * AlignmentPolicy Module
 * Implements different strategies for aligning "now" with the duty day.
 * Issue #5: Replaces arbitrary 180-minute threshold with day-boundary logic.
 * Pure functions, no dependencies.
 */

(function (globalThis) {
  'use strict';

  /**
   * Creates a DayBoundaryPolicy - aligns based on calendar day comparison.
   * If timeout is on a later calendar day than check-in, AND current clock time
   * is before check-in clock time, add 24h to align "now" with the duty day.
   * This is the correct fix for issue #5.
   * @returns {AlignmentPolicy}
   */
  function createDayBoundaryPolicy() {
    /**
     * Aligns "now" based on day boundary logic.
     * @param {number} nowMinutes - Current time in minutes from midnight (0-1439)
     * @param {number} checkinCurrentTzMinutes - Check-in time in current TZ (can be negative or >1439)
     * @param {number} timeoutCurrentTzMinutes - Timeout time in current TZ (can be negative or >1439)
     * @returns {number} Aligned now minutes
     */
    function align(
      nowMinutes,
      checkinCurrentTzMinutes,
      timeoutCurrentTzMinutes
    ) {
      // Determine calendar day of check-in and timeout in current TZ
      // Using floor division (works for negative values too)
      const checkinDay = Math.floor(checkinCurrentTzMinutes / 1440);
      const timeoutDay = Math.floor(timeoutCurrentTzMinutes / 1440);

      // Normalize check-in to clock face (0-1439)
      const checkinClock = ((checkinCurrentTzMinutes % 1440) + 1440) % 1440;

      let alignedNowMins = nowMinutes;

      // If timeout is on a later calendar day than check-in, and the current
      // clock time is before check-in clock time, then "now" falls on the
      // timeout day (or later) — add 24h to align with the duty day.
      if (timeoutDay > checkinDay && nowMinutes < checkinClock) {
        alignedNowMins += 1440;
      }

      return alignedNowMins;
    }

    return { align };
  }

  /**
   * Creates a FixedThresholdPolicy - aligns when now is more than threshold minutes
   * before check-in. This is the OLD behavior (180-minute cliff) kept for
   * migration/testing purposes.
   * @param {number} thresholdMinutes - Threshold in minutes (e.g., 180 for 3 hours)
   * @returns {AlignmentPolicy}
   */
  function createFixedThresholdPolicy(thresholdMinutes) {
    /**
     * Aligns "now" based on fixed threshold.
     * @param {number} nowMinutes - Current time in minutes from midnight (0-1439)
     * @param {number} checkinCurrentTzMinutes - Check-in time in current TZ
     * @param {number} timeoutCurrentTzMinutes - Timeout time in current TZ (unused)
     * @returns {number} Aligned now minutes
     */
    function align(
      nowMinutes,
      checkinCurrentTzMinutes,
      timeoutCurrentTzMinutes
    ) {
      let alignedNowMins = nowMinutes;

      // Normalize check-in to clock face (0-1439)
      const checkinClock = ((checkinCurrentTzMinutes % 1440) + 1440) % 1440;

      // Old logic: if now is more than threshold minutes before check-in, add 24h
      if (alignedNowMins < checkinClock - thresholdMinutes) {
        alignedNowMins += 1440;
      }

      return alignedNowMins;
    }

    return { align };
  }

  /**
   * Creates a NoAlignmentPolicy - never aligns. Useful for testing.
   * @returns {AlignmentPolicy}
   */
  function createNoAlignmentPolicy() {
    /**
     * Never aligns - returns now as-is.
     * @param {number} nowMinutes - Current time in minutes from midnight
     * @returns {number} Unchanged now minutes
     */
    function align(nowMinutes) {
      return nowMinutes;
    }

    return { align };
  }

  // Export for both browser (globalThis) and Node (module.exports)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      createDayBoundaryPolicy,
      createFixedThresholdPolicy,
      createNoAlignmentPolicy,
    };
  } else {
    globalThis.createDayBoundaryPolicy = createDayBoundaryPolicy;
    globalThis.createFixedThresholdPolicy = createFixedThresholdPolicy;
    globalThis.createNoAlignmentPolicy = createNoAlignmentPolicy;
  }
})(
  typeof globalThis !== 'undefined'
    ? globalThis
    : typeof window !== 'undefined'
      ? window
      : this
);

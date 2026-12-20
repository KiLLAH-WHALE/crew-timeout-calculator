/**
 * Engine Module
 * Core duty clock calculation engine.
 * Takes explicit adapters (TripTypeAdapter, TimeZoneAdapter, AlignmentPolicy)
 * for a clean, testable seam.
 * Pure functions, no DOM dependencies.
 */

(function (globalThis) {
  'use strict';

  /**
   * Formats minutes from midnight to clock string and day offset.
   * @param {number} totalMins - Total minutes (can be negative or >1439)
   * @returns {{clock: string, dayOffset: number}}
   */
  function formatClock24(totalMins) {
    const dayOffset = Math.floor(totalMins / 1440);
    const modMins = ((totalMins % 1440) + 1440) % 1440;
    const h = Math.floor(modMins / 60);
    const m = modMins % 60;
    return {
      clock: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
      dayOffset,
    };
  }

  /**
   * Formats duration in minutes to H:MM string.
   * @param {number} mins - Minutes (can be negative)
   * @returns {string} Formatted duration
   */
  function formatDurationHMM(mins) {
    const abs = Math.abs(Math.round(mins));
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `${h}:${String(m).padStart(2, '0')}`;
  }

  /**
   * Core duty clock computation.
   * @param {EngineInput} input - Engine input with all adapters
   * @returns {EngineResult} Computed duty clock result
   */
  function computeDutyClock(input) {
    const {
      checkInMinutes,
      skdMinutes,
      blockMinutes,
      releaseMinutes,
      originOffsetMinutes,
      currentOffsetMinutes,
      nowMinutes,
      originIana,
      currentIana,
      tripType,
      timeZone,
      alignmentPolicy,
      refDate,
    } = input;

    // 1. Maximum legal duty limit in minutes (+1 minute over if enabled)
    // The tripType adapter handles SKD capping internally
    const maxExtensionMins = tripType.calcMaxMins(skdMinutes);
    const totalDutyLimitMins =
      maxExtensionMins + (tripType.addsOneMinuteOver() ? 1 : 0);

    // 2. Option Off Point in Origin Time Zone:
    //    Check-in + Max Extension + 1 minute over - Last Leg Block - Release
    const originTimeoutTotalMins =
      checkInMinutes + totalDutyLimitMins - blockMinutes - releaseMinutes;
    const originTimeout = formatClock24(originTimeoutTotalMins);

    // 3. Convert to Current Time Zone
    // offsetMinutes are already in minutes
    // shift = currentOffsetMinutes - originOffsetMinutes
    const tzShiftMinutes = currentOffsetMinutes - originOffsetMinutes;
    const finalTimeoutTotalMins = originTimeoutTotalMins + tzShiftMinutes;
    const finalTimeout = formatClock24(finalTimeoutTotalMins);

    // 4. Compare against Current Time (24h) in Current Time Zone
    const checkinInCurrentTzMins = checkInMinutes + tzShiftMinutes;

    // Determine calendar day of check-in and timeout in current TZ
    const checkinDay = Math.floor(checkinInCurrentTzMins / 1440);
    const timeoutDay = Math.floor(finalTimeoutTotalMins / 1440);

    // Normalize check-in to clock face (0-1439)
    const checkinClock = ((checkinInCurrentTzMins % 1440) + 1440) % 1440;

    // Use alignment policy to determine aligned "now"
    const alignedNowMins = alignmentPolicy.align(
      nowMinutes,
      checkinInCurrentTzMins,
      finalTimeoutTotalMins
    );

    const remainingMins = finalTimeoutTotalMins - alignedNowMins;

    // Get time zone codes for display using IANA zones
    const originTzCode = timeZone.getCode(originIana, refDate);
    const currentTzCode = timeZone.getCode(currentIana, refDate);

    return {
      maxExtensionMins,
      totalDutyLimitMins,
      originTimeoutTotalMins,
      originTimeout,
      finalTimeoutTotalMins,
      finalTimeout,
      tzShiftMinutes,
      originTzCode,
      currentTzCode,
      checkinInCurrentTzMins,
      alignedNowMins,
      remainingMins,
    };
  }

  // Export for both browser (globalThis) and Node (module.exports)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { computeDutyClock };
  } else {
    globalThis.computeDutyClock = computeDutyClock;
  }
})(
  typeof globalThis !== 'undefined'
    ? globalThis
    : typeof window !== 'undefined'
      ? window
      : this
);

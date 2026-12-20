/**
 * TripTypeModule
 * Factory for creating TripTypeAdapter instances from declarative config.
 * Pure functions, no DOM dependencies.
 */

(function (globalThis) {
  'use strict';

  /**
   * Creates a TripTypeAdapter from declarative trip type config.
   * @param {Object} config - Trip type configuration
   * @param {string} config.id - Trip type identifier
   * @param {string} config.label - Human-readable label
   * @param {string} config.shortBadge - Badge text for UI
   * @param {boolean} config.needsSkd - Whether SKD input is shown
   * @param {boolean} config.skdOnly - Whether trip type is SKD-only (exception markets)
   * @param {string} config.skdThresholdLabel - Threshold label for SKD helper
   * @param {string} config.footnote - Contractual footnote (may be empty)
   * @param {number} [config.maxSkdMinutes] - Maximum SKD minutes (cap)
   * @param {number} [config.maxDutyMinutes] - Maximum duty minutes (hard cap)
   * @param {boolean} [config.addsOneMinuteOver=true] - Whether to add 1 minute buffer
   * @returns {TripTypeAdapter}
   */
  function createTripTypeAdapter(config) {
    const {
      id,
      label,
      shortBadge,
      needsSkd,
      skdOnly,
      skdThresholdLabel,
      footnote,
      maxSkdMinutes,
      maxDutyMinutes,
      addsOneMinuteOver = true,
    } = config;

    /**
     * Core formula: given SKD minutes (already capped by caller), return max duty minutes.
     * The adapter handles SKD capping internally based on config.maxSkdMinutes.
     * @param {number} skdMinutes - Scheduled duty minutes (raw input)
     * @returns {number} Maximum duty minutes
     */
    function calcMaxMins(skdMinutes) {
      // Apply SKD cap if configured
      const cappedSkd =
        maxSkdMinutes !== undefined && maxSkdMinutes !== null
          ? Math.min(skdMinutes, maxSkdMinutes)
          : skdMinutes;

      let raw;
      if (id === 'single_day') {
        // Max 15:00 or SKD+2:00
        raw = Math.max(15 * 60, cappedSkd + 2 * 60);
      } else if (id === 'multi_day') {
        // Max 15:00 fixed
        raw = 15 * 60;
      } else if (id === 'exception_single') {
        // Max SKD+2:00
        raw = cappedSkd + 2 * 60;
      } else if (id === 'transoceanic') {
        // Max 16:00 or SKD+3:00
        raw = Math.max(16 * 60, cappedSkd + 3 * 60);
      } else if (id === 'transoceanic_ulr') {
        // Max SKD+3:00
        raw = cappedSkd + 3 * 60;
      } else {
        // Unknown trip type - fallback to 15:00
        raw = 15 * 60;
      }

      // Apply max duty cap if configured
      if (maxDutyMinutes !== undefined && maxDutyMinutes !== null) {
        return Math.min(raw, maxDutyMinutes);
      }
      return raw;
    }

    /**
     * Validates raw SKD input, returns capped value and optional warning.
     * @param {number} rawSkdMinutes - Raw SKD minutes from user input
     * @returns {{capped: number, warning?: string}}
     */
    function validateSkd(rawSkdMinutes) {
      if (maxSkdMinutes === undefined || maxSkdMinutes === null) {
        return { capped: rawSkdMinutes };
      }
      if (rawSkdMinutes > maxSkdMinutes) {
        const capH = Math.floor(maxSkdMinutes / 60);
        const capM = maxSkdMinutes % 60;
        return {
          capped: maxSkdMinutes,
          warning: `⚠ SKD capped at ${capH}:${String(capM).padStart(2, '0')} for calculation`,
        };
      }
      return { capped: rawSkdMinutes };
    }

    /**
     * Validates block + release against duty limit.
     * @param {number} blockMinutes - Last leg block minutes
     * @param {number} releaseMinutes - Release minutes
     * @param {number} skdMinutes - SKD minutes (raw, will be capped internally)
     * @returns {{valid: boolean, warning?: string}}
     */
    function validateBlock(blockMinutes, releaseMinutes, skdMinutes) {
      const minBlockMins = 15; // 00:15 minimum
      const maxBlockMins = 17 * 60 + 59; // 17:59 maximum

      if (blockMinutes < minBlockMins) {
        const minH = Math.floor(minBlockMins / 60);
        const minM = minBlockMins % 60;
        return {
          valid: false,
          warning: `⚠ Block time must be at least ${minH}:${String(minM).padStart(2, '0')}`,
        };
      }

      if (blockMinutes > maxBlockMins) {
        const capH = Math.floor(maxBlockMins / 60);
        const capM = maxBlockMins % 60;
        return {
          valid: false,
          warning: `⚠ Block time exceeds ${capH}:${String(capM).padStart(2, '0')} max`,
        };
      }

      // Compute effective max duty minutes using capped SKD
      const validation = validateSkd(skdMinutes);
      const effectiveMaxDutyMins = calcMaxMins(validation.capped);

      if (blockMinutes + releaseMinutes > effectiveMaxDutyMins) {
        const limitH = Math.floor(effectiveMaxDutyMins / 60);
        const limitM = effectiveMaxDutyMins % 60;
        return {
          valid: false,
          warning: `⚠ Block + release exceeds max duty (${limitH}:${String(limitM).padStart(2, '0')})`,
        };
      }

      return { valid: true };
    }

    // Metadata getters
    function getBadge() {
      return shortBadge;
    }
    function getFootnote() {
      return footnote || null;
    }
    function getSkdHelperText() {
      return skdOnly
        ? 'Enter scheduled duty'
        : `Enter scheduled duty day if greater than ${skdThresholdLabel}`;
    }
    function needsSkdFn() {
      return needsSkd;
    }
    function getSkdThresholdLabelFn() {
      return skdThresholdLabel;
    }
    function addsOneMinuteOverFn() {
      return addsOneMinuteOver;
    }
    function getMaxSkdMinutesFn() {
      return maxSkdMinutes ?? null;
    }
    function getMaxDutyMinutesFn() {
      return maxDutyMinutes ?? null;
    }

    return {
      calcMaxMins,
      validateSkd,
      validateBlock,
      getBadge,
      getFootnote,
      getSkdHelperText,
      needsSkd: needsSkdFn,
      getSkdThresholdLabel: getSkdThresholdLabelFn,
      addsOneMinuteOver: addsOneMinuteOverFn,
      getMaxSkdMinutes: getMaxSkdMinutesFn,
      getMaxDutyMinutes: getMaxDutyMinutesFn,
    };
  }

  // Export for both browser (globalThis) and Node (module.exports)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createTripTypeAdapter };
  } else {
    globalThis.createTripTypeAdapter = createTripTypeAdapter;
  }
})(
  typeof globalThis !== 'undefined'
    ? globalThis
    : typeof window !== 'undefined'
      ? window
      : this
);

/**
 * TimeZoneModule
 * Factory for creating TimeZoneAdapter instances.
 * Handles IANA time zones with DST and formatting.
 * Pure functions, no DOM dependencies.
 */

(function (globalThis) {
  'use strict';

  /**
   * Creates a TimeZoneAdapter from a list of known zones.
   * @param {Array<{iana: string, name: string, code: string}>} knownZones
   * @returns {TimeZoneAdapter}
   */
  function createTimeZoneAdapter(knownZones) {
    /**
     * Get the UTC offset in minutes for an IANA time zone at a specific date.
     * @param {string} ianaZone - IANA time zone identifier (e.g., 'America/New_York')
     * @param {Date} refDate - Reference date for DST calculation
     * @returns {number} Offset in minutes (negative for west of UTC)
     */
    function getOffsetMinutes(ianaZone, refDate) {
      try {
        const fmt = new Intl.DateTimeFormat('en-US', {
          timeZone: ianaZone,
          hour12: false,
          hour: 'numeric',
          minute: 'numeric',
          timeZoneName: 'shortOffset',
        });
        const parts = fmt.formatToParts(refDate);
        const offsetPart = parts.find((p) => p.type === 'timeZoneName');
        if (offsetPart) {
          // Parse "GMT-5", "GMT+0", or "GMT+5:30" / "GMT+5:45"
          const match = offsetPart.value.match(
            /GMT([+-])(\d{1,2})(?::(\d{2}))?/
          );
          if (match) {
            const sign = match[1] === '-' ? -1 : 1;
            const hours = parseInt(match[2], 10);
            const minutes = parseInt(match[3] || '0', 10);
            return sign * (hours * 60 + minutes);
          }
        }
        // Fallback: compute from UTC vs local
        const utc = new Date(
          refDate.toLocaleString('en-US', { timeZone: 'UTC' })
        );
        const local = new Date(
          refDate.toLocaleString('en-US', { timeZone: ianaZone })
        );
        return Math.round((local - utc) / (1000 * 60));
      } catch (e) {
        // Fallback to standard offsets if Intl fails
        const fallbacks = {
          'America/New_York': -5 * 60,
          'America/Chicago': -6 * 60,
          'America/Denver': -7 * 60,
          'America/Los_Angeles': -8 * 60,
          'America/Anchorage': -9 * 60,
          'Pacific/Honolulu': -10 * 60,
        };
        return fallbacks[ianaZone] ?? -5 * 60;
      }
    }

    /**
     * Get the display code (e.g., 'EST', 'EDT') for an IANA zone at a reference date.
     * @param {string} ianaZone - IANA time zone identifier
     * @param {Date} refDate - Reference date
     * @returns {string} Time zone code
     */
    function getCode(ianaZone, refDate) {
      try {
        const fmt = new Intl.DateTimeFormat('en-US', {
          timeZone: ianaZone,
          hour12: false,
          hour: 'numeric',
          minute: 'numeric',
          timeZoneName: 'short',
        });
        const parts = fmt.formatToParts(refDate);
        const offsetPart = parts.find((p) => p.type === 'timeZoneName');
        if (offsetPart) {
          // Extract code like "EST", "EDT", "CST", etc.
          const match = offsetPart.value.match(/\b([A-Z]{3,4})\b/);
          if (match) return match[1];
        }
        // Fallback to known zone code
        const known = knownZones.find((z) => z.iana === ianaZone);
        if (known) return known.code;
        return ianaZone.split('/').pop();
      } catch (e) {
        const known = knownZones.find((z) => z.iana === ianaZone);
        if (known) return known.code;
        return ianaZone.split('/').pop();
      }
    }

    /**
     * Format a time zone shift in minutes for display.
     * Issue #7: Handle fractional minutes cleanly.
     * @param {number} shiftMinutes - Shift in minutes (can be negative)
     * @returns {{text: string, isZero: boolean}}
     */
    function formatShift(shiftMinutes) {
      if (shiftMinutes === 0) {
        return { text: 'Same TZ (0h)', isZero: true };
      }

      const absMins = Math.abs(shiftMinutes);
      const hours = Math.floor(absMins / 60);
      const mins = absMins % 60;
      const sign = shiftMinutes > 0 ? '+' : '-';
      const direction = shiftMinutes > 0 ? 'ahead' : 'behind';

      if (mins === 0) {
        return { text: `${sign}${hours}h ${direction}`, isZero: false };
      } else if (hours === 0) {
        return { text: `${sign}${mins}m ${direction}`, isZero: false };
      } else {
        return {
          text: `${sign}${hours}h ${mins}m ${direction}`,
          isZero: false,
        };
      }
    }

    /**
     * Get all known IANA zones for select population.
     * @returns {Array<{iana: string, name: string}>}
     */
    function getKnownZones() {
      return knownZones.map((z) => ({ iana: z.iana, name: z.name }));
    }

    return {
      getOffsetMinutes,
      getCode,
      formatShift,
      getKnownZones,
    };
  }

  // Export for both browser (globalThis) and Node (module.exports)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { createTimeZoneAdapter };
  } else {
    globalThis.createTimeZoneAdapter = createTimeZoneAdapter;
  }
})(
  typeof globalThis !== 'undefined'
    ? globalThis
    : typeof window !== 'undefined'
      ? window
      : this
);

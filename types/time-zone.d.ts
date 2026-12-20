/**
 * TimeZoneModule Type Definitions
 */

export interface KnownZone {
  iana: string;
  name: string;
  code: string;
}

export interface TimeZoneAdapter {
  /** Get the UTC offset in minutes for an IANA time zone at a specific date */
  getOffsetMinutes(ianaZone: string, refDate: Date): number;

  /** Get the display code (e.g., 'EST', 'EDT') for an IANA zone at a reference date */
  getCode(ianaZone: string, refDate: Date): string;

  /** Format a time zone shift in minutes for display */
  formatShift(shiftMinutes: number): { text: string; isZero: boolean };

  /** Get all known IANA zones for select population */
  getKnownZones(): Array<{ iana: string; name: string }>;
}

/** Factory function */
export function createTimeZoneAdapter(knownZones: KnownZone[]): TimeZoneAdapter;

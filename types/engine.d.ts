/**
 * Engine Module Type Definitions
 */

import { TripTypeAdapter } from './trip-type';
import { TimeZoneAdapter } from './time-zone';
import { AlignmentPolicy } from './alignment-policy';

export interface EngineInput {
  checkInMinutes: number;
  skdMinutes: number;
  blockMinutes: number;
  releaseMinutes: number;
  originOffsetMinutes: number;
  currentOffsetMinutes: number;
  originIana: string;
  currentIana: string;
  nowMinutes: number;
  tripType: TripTypeAdapter;
  timeZone: TimeZoneAdapter;
  alignmentPolicy: AlignmentPolicy;
  refDate: Date;
}

export interface EngineResult {
  maxExtensionMins: number;
  totalDutyLimitMins: number;
  originTimeoutTotalMins: number;
  originTimeout: { clock: string; dayOffset: number };
  finalTimeoutTotalMins: number;
  finalTimeout: { clock: string; dayOffset: number };
  tzShiftMinutes: number;
  originTzCode: string;
  currentTzCode: string;
  checkinInCurrentTzMins: number;
  alignedNowMins: number;
  remainingMins: number;
}

/** Core duty clock computation */
export function computeDutyClock(input: EngineInput): EngineResult;

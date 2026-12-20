# Flight Crew Duty & Timeout Calculator

A single-purpose calculator that finds the Option Off Point for flight crew across US time zones. The Option Off Point is the minute a duty period exceeds its contractual limit.

## Calculation inputs and outputs

**Check-In**. The report-station time that anchors the calculation in the origin time zone.

**Duty Limit**. The contractual maximum duty period for a Trip Type, possibly extended by Scheduled Duty (SKD).

**Last Leg Block**. The block time of the final leg, subtracted from the Duty Limit.

**Option Off Point**. The minute a duty period exceeds its contractual limit because of delays. It is the calculator's target output. _Avoid:_ Timeout, cutoff.

**Release**. The post-block release time subtracted from the Duty Limit. An airline may call it something else, such as "Debrief".

**Scheduled Duty (SKD)**. The scheduled duty length used by trip types whose limit is expressed relative to it.

**Time Zone Shift**. The difference between the origin station's offset and the current station's offset, applied to the Option Off Point.

## Trip types

**Trip Type**. A rotation category with its own duty-limit rule, such as single-day, multi-day, exception-market, transoceanic, or ultra-long-range.

## Status and receipt

**Receipt**. The expandable auditable breakdown from Check-In through the Option Off Point. It shows every step of the arithmetic. _Avoid:_ Calculation math, receipt breakdown.

**Status Tier**. The live three-tier state: time remaining, caution, or over max.

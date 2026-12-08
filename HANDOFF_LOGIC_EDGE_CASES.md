# Handoff: Logic/Edge Case Issues #5-10

**Date**: 2026-12-07  
**Previous Agent**: Fixed P0 issues (DST handling, mandatory Check-In validation, minute clamping)  
**Status**: P0 complete, all 33 tests passing  
**Target**: Issues #5-10 from original analysis

---

## Context

The Crew Timeout Calculator is a flight crew duty calculator for airline operations. It computes "Option Off Point" (maximum legal duty timeout) based on:
- Check-in time & origin time zone
- Trip type (determines max duty formula)
- Scheduled duty day (SKD) for certain trip types
- Last leg block time
- Release requirement (Domestic 15min / Passport 30min)
- Current time zone & current time

**Repo**: https://github.com/KiLLAH-WHALE/crew-timeout-calculator  
**Live**: https://killah-whale.github.io/crew-timeout-calculator/  
**Main file**: `index.html` (single-file vanilla JS app, ~1600 lines)  
**Tests**: `test/*.test.js` (33 tests, all passing)

---

## Issues to Address

### #5: 180-Minute Alignment Threshold (Arbitrary)
**File**: `index.html` → `computeDutyClock()` function  
**Lines**: ~1380-1385

**Current Logic**:
```javascript
let alignedNowMins = nowMinutes;
if (alignedNowMins < checkinInCurrentTzMins - 180) {
  alignedNowMins += 1440; // Add 24h
}
```

**Problem**: The 180-minute (3-hour) threshold has no regulatory basis. It creates a discontinuity:
- Now = 08:59 (181 min before 12:00 check-in) → adds 24h → shows huge remaining time
- Now = 09:01 (179 min before 12:00 check-in) → no add → shows correct remaining time

**Suggested Fix**: 
- Use duty day boundary logic instead: if timeout is on next calendar day vs check-in day
- Or: compare `nowMinutes` against `checkinInCurrentTzMins` directly with proper day detection
- Research: How do actual FAR 117 / airline systems handle midnight crossing?

**Test Case to Add**:
```javascript
// Check-in 12:00, timeout 23:00 same day, now 08:59 vs 09:01
// Should NOT have a cliff at exactly 3 hours before check-in
```

---

### #6: Unlimited SKD Values (No Max Cap)
**File**: `index.html` → `parseDurationRightToLeft()` + trip type configs  
**Lines**: ~650 (parser), ~500-550 (trip type configs)

**Current Behavior**:
- User can enter `9999` → parsed as 99:59 = 5999 minutes
- Exception markets: SKD + 2:00 → 99:59 + 2:00 = 101:59 duty limit
- No upper bound validation

**Suggested Fix**:
- Add configurable max duty cap per airline (FAR 117 max is typically 17-19h depending on start time)
- In trip type config, add `maxSkdMinutes` or `maxDutyMinutes` cap
- Show warning when SKD exceeds reasonable limits
- Clamp or reject absurd values in parser

**Example Config Addition**:
```javascript
tripTypes: [
  {
    id: 'single_day',
    // ...existing
    maxSkdMinutes: 16 * 60, // Cap SKD at 16h for this type
    maxDutyMinutes: 17 * 60 // Hard cap per FAR 117
  }
]
```

---

### #7: Fractional Hour TZ Shift Badge
**File**: `index.html` → `tzShiftBadgeView()` in UI namespace  
**Lines**: ~1050-1060

**Current Output**:
```javascript
function tzShiftBadgeView(tzShiftMinutes) {
  const hours = tzShiftMinutes / 60;
  if (hours === 0) return { text: 'Same TZ (0h)' };
  const sign = hours > 0 ? `+${hours}h` : `${hours}h`;
  const direction = hours > 0 ? 'ahead' : 'behind';
  return { text: `${sign} ${direction}` };
}
```

**Problem**: Shows `-0.5h behind` for 30-minute zones. No real time zone uses 30-min offsets in US aviation context.

**Suggested Fix**:
- Only show whole hours (round or validate inputs)
- Or: if fractional, show as `+30m ahead` / `-30m behind`
- Since all US_TIMEZONES are whole hours, this only happens with custom offsets

---

### #8: "1 Minute Over" Logic Verification
**File**: `index.html` → `computeDutyClock()` + badge display  
**Lines**: ~1365 (engine), ~500 (badge text)

**Current Logic**:
```javascript
const maxExtensionMins = maxDutyMinutes(skdMinutes);
const totalDutyLimitMins = maxExtensionMins + 1; // +1 minute over
```

**Badge Text**: "15:01 or SKD+2:01"  
**Math Drawer**: "+ 1 minute over: +0:01"

**Questions to Resolve**:
1. Is the "+1 minute" regulatory (FAR 117) or airline-specific?
2. Does it apply to ALL trip types or only some?
3. For exception markets (SKD+2:00), is it SKD+2:01 or SKD+2:00+1?
4. Current: `totalDutyLimitMins = maxDutyMinutes(skd) + 1` applies universally

**Research Needed**:
- Check FAR 117.11 / 117.13 for "1 minute over" rule
- Verify against Dorito (Delta?) contract language
- May need per-trip-type flag: `addsOneMinuteOver: true/false`

---

### #9: LIVE Button UX - Silent Sync Disable
**File**: `index.html` → `attach24hClockBehavior()` + `syncNowToLiveClock()`  
**Lines**: ~780 (behavior), ~1480 (sync), ~1300 (initialization)

**Current Behavior**:
- User manually edits "Current Time" input → `onManualEdit` fires
- Sets `isLiveClockSynced = false`
- Button changes from green "LIVE" to white "MANUAL" style
- **No tooltip, no label change, no clear indication auto-sync is off**

**Suggested Fix**:
```javascript
// Button should clearly show state:
// LIVE (green) → auto-sync ON
// MANUAL (amber) → auto-sync OFF, click to re-enable
// Add tooltip: "Auto-sync disabled. Click to re-enable live clock."
```

**Code Location**: `syncNowToLiveClock()` and initialization interval (15s)

---

### #10: Last Leg Block Validation
**File**: `index.html` → `recalculate()` + UI  
**Lines**: ~1420 (parser), ~1440 (usage)

**Current Behavior**:
- `lastBlockInput` parsed via `parseDurationRightToLeft()` (empty = 0)
- Can exceed total duty limit → negative remaining time
- Only warning is red "OVER MAX" banner (same as normal expiry)

**Suggested Fix**:
- Validate: block time should not exceed reasonable max (e.g., 18h)
- Warn if block + release > max duty limit
- Distinct warning: "Last leg block exceeds duty limit" vs "Duty expired"
- Consider: block time is usually known from schedule, not free entry

---

## Code Navigation Guide

### Key Functions
| Function | Location | Purpose |
|----------|----------|---------|
| `computeDutyClock()` | ~1340 | Core calculation engine |
| `recalculate()` | ~1415 | DOM adapter, calls engine |
| `parseDurationRightToLeft()` | ~650 | Duration input parser |
| `parseClock24Minutes()` | ~620 | Clock input parser |
| `getTzOffsetHours()` | ~500 | **NEW** DST-aware offset |
| `tzShiftBadgeView()` | ~1050 | TZ shift display |
| `statusView()` | ~1065 | Green/Yellow/Red status |
| `attach24hClockBehavior()` | ~780 | Input behavior (LIVE sync) |

### Trip Type Configs (lines ~500-550)
```javascript
tripTypes: [
  { id: 'single_day', calcMaxMins: (skd) => Math.max(15*60, skd + 2*60), ... },
  { id: 'multi_day', calcMaxMins: () => 15*60, ... },
  { id: 'exception_single', calcMaxMins: (skd) => skd + 2*60, skdOnly: true, ... },
  { id: 'transoceanic', calcMaxMins: (skd) => Math.max(16*60, skd + 3*60), ... },
  { id: 'transoceanic_ulr', calcMaxMins: (skd) => skd + 3*60, skdOnly: true, ... }
]
```

### Test Commands
```bash
cd /home/greeble/crew-timeout-calculator
node --test test/*.test.js          # Run all tests
node --test test/engine.test.js     # Engine tests only
node --test test/ui.test.js         # UI tests only
```

---

## Recommended Approach

1. **Start with #5 (alignment threshold)** - Core logic change, affects all calculations
2. **Then #6 (SKD caps)** - Config-driven, add to trip type objects
3. **Then #8 (1-minute-over)** - Verify regulatory basis, may need per-trip-type flag
4. **Then #7, #9, #10** - UI polish, can be done in parallel

Each fix should:
- Add test case first (TDD)
- Implement fix
- Run full test suite
- Verify manually on live site

---

## Files to Modify
- `index.html` - All logic changes
- `test/engine.test.js` - New edge case tests for #5, #6, #8
- `test/ui.test.js` - UI behavior tests for #7, #9, #10

---

## Notes for Next Agent

- **P0 fixes already done**: DST handling, mandatory Check-In, minute clamping
- **Don't break backward compatibility** - tests must pass
- **IANA time zones** now used throughout - use `getTzOffsetHours(iana, date)` for offsets
- **Legacy offset support** exists in `getTzByOffset()` for engine compatibility
- **Architecture**: Pure functions (engine, UI view models) + thin DOM wiring in `recalculate()`
- **Testing pattern**: Tests load `index.html` via `vm`, extract functions to `globalThis.__test`

---

## Quick Start

```bash
cd /home/greeble/crew-timeout-calculator
node --test test/*.test.js  # Should show 33 pass, 0 fail
# Start implementing fixes...
```
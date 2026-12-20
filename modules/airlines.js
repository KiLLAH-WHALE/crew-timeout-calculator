/**
 * AirlinesModule
 * Single source of truth for airline configuration data: themes, trip types,
 * release options, verbiage, and the US time zone list.
 * index.html loads this via <script src="modules/airlines.js">.
 * Tests load it via test/setup.js — never copy these values into test files.
 */

(function (globalThis) {
  'use strict';

  const AIRLINES = {
    dorito: {
      id: 'dorito',
      name: 'Dorito',
      opsBadge: 'DORITO OPS',
      themeLabel: 'Dorito Livery',
      releaseTerm: 'Release',
      reportTerm: 'Report Time',
      colors: {
        headerBg: '#003366', // Deep Airline Blue
        headerText: '#FFFFFF',
        primary: '#003366',
        accent: '#C01933', // Dorito Red Accent
        accentSoft: 'rgba(192, 25, 51, 0.08)',
        accentBorder: 'rgba(192, 25, 51, 0.35)',
        pillActiveBg: '#C01933',
        pillActiveText: '#FFFFFF',
      },
      releaseOptions: [
        {
          id: 'domestic',
          label: '0:15 — Domestic / Standard',
          shortName: 'Domestic',
          sublabel: 'Standard post-block',
          mins: 15,
        },
        {
          id: 'passport',
          label: '0:30 — Passport Required',
          shortName: 'Passport Req',
          sublabel: 'Intl or customs',
          mins: 30,
        },
      ],
      // Ordered with Single Day Rotation at top (default)
      tripTypes: [
        {
          id: 'single_day',
          label: 'DOM/INTL Single Day Rotation',
          shortBadge: 'Max 15:00 or SKD+2:00',
          needsSkd: true,
          skdOnly: false,
          skdThresholdLabel: '13:00',
          footnote: '',
          // FAR 117 max duty ~17h depending on start time; cap SKD at 16h for safety
          maxSkdMinutes: 16 * 60,
          maxDutyMinutes: 17 * 60,
          addsOneMinuteOver: true,
        },
        {
          id: 'multi_day',
          label: 'DOM/INTL Multi-Day Rotation',
          shortBadge: 'Max 15:00',
          needsSkd: false,
          skdOnly: false,
          skdThresholdLabel: '15:00',
          footnote: '',
          maxDutyMinutes: 15 * 60,
          addsOneMinuteOver: true,
        },
        {
          id: 'exception_single',
          label: 'INTL Single Day Rotation > 14h (Exception Markets)*',
          shortBadge: 'Max SKD+2:00',
          needsSkd: true,
          skdOnly: true,
          skdThresholdLabel: '16:00',
          footnote:
            '*Exception Markets: Rotations identified pre-month in the bid packet that can be flown within one duty period due to market frequency or security issues (e.g., JFK-GEO-JFK).',
          // Exception markets: SKD-based but still subject to FAR 117 max
          maxSkdMinutes: 16 * 60,
          maxDutyMinutes: 18 * 60,
          addsOneMinuteOver: true,
        },
        {
          id: 'transoceanic',
          label: 'Transoceanic',
          shortBadge: 'Max 16:00 or SKD+3:00',
          needsSkd: true,
          skdOnly: false,
          skdThresholdLabel: '13:00',
          footnote: '',
          maxSkdMinutes: 18 * 60,
          maxDutyMinutes: 19 * 60,
          addsOneMinuteOver: true,
        },
        {
          id: 'transoceanic_ulr',
          label: 'Transoceanic > 12 Block Hours / Ultra Long Range',
          shortBadge: 'Max SKD+3:00',
          needsSkd: true,
          skdOnly: true,
          skdThresholdLabel: '12:00',
          footnote: '',
          maxSkdMinutes: 18 * 60,
          maxDutyMinutes: 19 * 60,
          addsOneMinuteOver: true,
        },
      ],
    },
    // Example future airline slot:
    // widget: { id: 'widget', name: 'Widget Air', ... }
  };

  const US_TIMEZONES = [
    { code: 'ET', name: 'Eastern Time', iana: 'America/New_York' },
    { code: 'CT', name: 'Central Time', iana: 'America/Chicago' },
    { code: 'MT', name: 'Mountain Time', iana: 'America/Denver' },
    { code: 'PT', name: 'Pacific Time', iana: 'America/Los_Angeles' },
    { code: 'AKT', name: 'Alaska Time', iana: 'America/Anchorage' },
    { code: 'HT', name: 'Hawaii Time', iana: 'Pacific/Honolulu' },
  ];

  // Export for both browser (globalThis) and Node (module.exports)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AIRLINES, US_TIMEZONES };
  } else {
    globalThis.AIRLINES = AIRLINES;
    globalThis.US_TIMEZONES = US_TIMEZONES;
  }
})(
  typeof globalThis !== 'undefined'
    ? globalThis
    : typeof window !== 'undefined'
      ? window
      : this
);

// Source text for the demo edition. Every page is fiction and carries the DEMO / FICTION label.
// Markup: ^y yellow text, ^Y yellow background, ^n reset, ^^ caret. Each row shows at most 40 characters.
// Signed into public/pages/ by scripts/sign-pages.ts.
import type { EventCode } from '../../src/core/page/model.ts';

export interface PageSource {
  readonly page: number;
  readonly title: string;
  readonly event: EventCode;
  readonly area: string;
  /** Minutes after the edition time. */
  readonly offsetMinutes: number;
  /** Minutes of life. */
  readonly lifeMinutes: number;
  readonly fastext: readonly [number, number, number, number];
  readonly rows: readonly string[];
  /** Rows are encrypted to the demo family key. */
  readonly sealed?: boolean;
}

/** Edition time: 31 Oct 2026, 14:02 UTC (fiction). */
export const EDITION_TIME = Date.UTC(2026, 9, 31, 14, 2) / 1000;
export const EDITION_NUMBER = 1;

const LABEL = '^Y^k   DEMO / FICTION · NOT A REAL ALERT    ';
const FASTEXT = '^r300 FLOOD ^g310 SHELTER ^y320 WATER ^c100';

function head(page: number, time: string): string {
  return `^w P${page} ^yCIVPROT ^cGHOST SIGNAL ^w31 OCT ${time}`;
}

function bar(text: string, style = '^B^w'): string {
  return `${style} ${text}`.padEnd(style.length + 40, ' ');
}

export const EDITION: readonly PageSource[] = [
  {
    page: 100,
    title: 'Index',
    event: 'INDEX',
    area: 'RIVERSIDE',
    offsetMinutes: 0,
    lifeMinutes: 24 * 60,
    fastext: [300, 310, 320, 101],
    rows: [
      head(100, '14:02'),
      bar('INDEX · RIVERSIDE DISTRICT'),
      '',
      '^r 300 ^wFLOOD WARNING · RIVERSIDE',
      '^y 310 ^wShelters open tonight',
      '^y 320 ^wSafe drinking water',
      '^y 101 ^wWeather and river levels',
      '^y 712 ^wSealed family pages',
      '',
      '^c Every page carries a seal. If a seal',
      '^c fails, the page is forged: ignore it.',
      '',
      '^w Pass pages on by sound, QR or Morse.',
      '^w No phone signal is needed.',
      '',
      '^g Each page is 2 KB or less: small',
      '^g enough to travel by sound.',
      '',
      '',
      '',
      '',
      '',
      FASTEXT,
      LABEL,
    ],
  },
  {
    page: 101,
    title: 'Weather',
    event: 'WX',
    area: 'RIVERSIDE',
    offsetMinutes: 0,
    lifeMinutes: 6 * 60,
    fastext: [300, 310, 320, 100],
    rows: [
      head(101, '14:02'),
      bar('WEATHER · RIVER LEVELS'),
      '',
      '^y TONIGHT ^wHeavy rain, 40 mm by 02:00',
      '^y WIND    ^wSW 45 km/h, gusts 70',
      '^y TEMP    ^w9°C, feels like 5°C',
      '',
      '^c RIVER GAUGE · OLD MILL BRIDGE',
      '^w Now     ^r3.9 m ^wand rising',
      '^w Flood   ^y3.5 m',
      '^w Peak    ^r4.4 m ^wexpected 23:00',
      '',
      '^w Stay off the Riverside path and the',
      '^w low bridges until the gauge falls.',
      '',
      '^g Next update 18:00. Alert: see P300.',
      '',
      '',
      '',
      '',
      '',
      '',
      FASTEXT,
      LABEL,
    ],
  },
  {
    page: 300,
    title: 'Flood warning',
    event: 'FLW',
    area: 'RIVERSIDE',
    offsetMinutes: 0,
    lifeMinutes: 12 * 60,
    fastext: [310, 320, 101, 100],
    rows: [
      head(300, '14:02'),
      bar('FLOOD WARNING · RIVERSIDE', '^R^k'),
      '',
      '^y WHAT     ^wThe River Ash will flood',
      '^w          the Riverside district.',
      '^y WHERE    ^wRiverside, Old Mill Bridge,',
      '^w          Mill Lane and the Low Road.',
      '^y DO THIS  ^wMove uphill now. Take water,',
      '^w          medicines and a torch. Go',
      '^w          to North School Gym (P310).',
      '^y FROM     ^wCIVPROT Riverside District',
      '^y VALID TO ^w01 NOV 02:00 UTC',
      '',
      '^c Do not walk or drive through water.',
      '^c Check on neighbours who need help.',
      '',
      '^g Pass it on: send this page by sound.',
      '',
      '',
      '',
      '',
      '',
      FASTEXT,
      LABEL,
    ],
  },
  {
    page: 310,
    title: 'Shelters',
    event: 'SHL',
    area: 'RIVERSIDE',
    offsetMinutes: 0,
    lifeMinutes: 12 * 60,
    fastext: [300, 320, 101, 100],
    rows: [
      head(310, '14:02'),
      bar('SHELTERS OPEN TONIGHT'),
      '',
      '^g OPEN ^wNorth School Gym',
      '^w      Uphill on Hill Road, past the',
      '^w      water tower. 180 beds, hot food.',
      '^g OPEN ^wSt Brendan Hall, Church Street',
      '^w      60 beds. Pets welcome.',
      '^y FULL ^wLibrary basement',
      '',
      '^c Bring: ID, medicines, phone charger,',
      '^c a blanket. Tell staff about allergies.',
      '',
      '^w Need transport? Wait at the Mill Lane',
      '^w bus stop: a shuttle runs every 20 min.',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      FASTEXT,
      LABEL,
    ],
  },
  {
    page: 320,
    title: 'Water',
    event: 'WTR',
    area: 'RIVERSIDE',
    offsetMinutes: 0,
    lifeMinutes: 24 * 60,
    fastext: [300, 310, 101, 100],
    rows: [
      head(320, '14:02'),
      bar('SAFE DRINKING WATER'),
      '',
      '^y BOIL ^wtap water for 1 minute before',
      '^w      drinking, until further notice.',
      '',
      '^g FREE ^wbottled water from 16:00 at',
      '^w      North School Gym and the Fire',
      '^w      Station on Hill Road.',
      '',
      '^c Do not use well water in Riverside',
      '^c until it has been tested.',
      '',
      '^w Clean water: 3 litres per person per',
      '^w day. Keep some for washing hands.',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      FASTEXT,
      LABEL,
    ],
  },
  {
    page: 712,
    title: 'Family page',
    event: 'WELFARE',
    area: 'RIVERSIDE',
    offsetMinutes: 38,
    lifeMinutes: 24 * 60,
    fastext: [300, 310, 320, 100],
    sealed: true,
    rows: [
      head(712, '14:40'),
      bar('FAMILY PAGE · LANTERN-3', '^G^k'),
      '',
      "^g I'M SAFE. ^wAt North School Gym with",
      '^w Gran and the dog. Phone battery low.',
      '^w I will check the Mailbag at 20:00.',
      '',
      '^y If we get split up, meet at the water',
      '^y tower on Hill Road.',
      '',
      '^c Sent as a radiogram: NR 7 W CK 24.',
      '',
      LABEL,
    ],
  },
];

/** The P300 newsflash: one sound frame, 140 bytes or less including its signature. */
export const P300_TELEGRAM_TEXT = 'FLOOD WARNING STOP MOVE UPHILL NOW STOP SEE P310';

/** The forger's version: the same page number and issuer, with dangerous advice. */
export const FORGED_P300_ROWS: readonly string[] = [
  head(300, '14:31'),
  bar('ALL CLEAR · RIVERSIDE', '^G^k'),
  '',
  '^y WHAT     ^wThe flood warning is over.',
  '^y DO THIS  ^wReturn home to Riverside now.',
  '^w          Shelters are closing.',
  '^y FROM     ^wCIVPROT Riverside District',
  '',
  LABEL,
];
export const FORGED_TELEGRAM_TEXT = 'ALL CLEAR STOP RETURN HOME NOW STOP';

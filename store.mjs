import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { PRESET_SPRITES, sanitizeSprite } from './public/pixel-art.js';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const dataDir = process.env.VIRASAT_DATA_DIR || join(rootDir, 'data');
const storeFile = join(dataDir, 'store.json');
const audioDir = join(dataDir, 'audio');
const photoDir = join(dataDir, 'photos');

export const MEMBERS = [
  { id: 'ananya', name: 'Ananya', role: 'member', relation: 'Granddaughter', color: '#607e72' },
  { id: 'papa', name: 'Papa', role: 'organizer', relation: 'Father', color: '#8f6c4a' },
  { id: 'dadi', name: 'Dadi', role: 'member', relation: 'Grandmother', color: '#9c665f' },
  { id: 'chachu', name: 'Chachu', role: 'member', relation: 'Uncle', color: '#5c7288' },
  { id: 'dada', name: 'Dada', role: 'member', relation: 'Grandfather', color: '#7a7250' },
  { id: 'guest', name: 'Mausi', role: 'guest', relation: 'Invited guest', color: '#7b6378' },
];

export const MEMBER_MAP = Object.fromEntries(MEMBERS.map(m => [m.id, m]));

export function isMember(id) {
  return Boolean(id && Object.hasOwn(MEMBER_MAP, id));
}

const AUDIO_FILE_RE = /^[a-f0-9-]+\.(wav|webm|mp3|mp4|ogg)$/i;
const PHOTO_FILE_RE = /^[a-f0-9-]+\.(jpg|png|webp)$/i;
const AUDIO_MIME_EXT = {
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'mp4',
  'audio/ogg': 'ogg',
};
const AUDIO_EXT_MIME = {
  wav: 'audio/wav',
  webm: 'audio/webm',
  mp3: 'audio/mpeg',
  mp4: 'audio/mp4',
  ogg: 'audio/ogg',
};
const PHOTO_MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const VALID_LAYOUTS = new Set(['courtyard', 'station', 'lahore', 'terrace', 'kitchen', 'ghat', 'veranda', 'orchard']);
const VALID_OBJECT_KINDS = new Set(['mango', 'neem', 'bicycle', 'charpai', 'swing', 'matka', 'lantern', 'unknown']);

function tokensEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function parseIsoDate(value, label = 'Invalid release date.') {
  if (typeof value !== 'string' && !(value instanceof Date)) throw new Error(label);
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  if (!Number.isFinite(ms)) throw new Error(label);
  return new Date(ms).toISOString();
}

function isValidCalendarDate(ymd) {
  if (typeof ymd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function evidenceFingerprint(accounts) {
  return createHash('sha256').update(JSON.stringify(accounts.map(a => [a.id, a.quote, a.place || '', a.dateLabel || '']))).digest('hex');
}

export function canAccessAudience(ownerId, audience, viewerId) {
  if (!viewerId || !isMember(viewerId)) return false;
  if (viewerId === ownerId) return true;
  if (audience === 'family') return MEMBER_MAP[viewerId].role !== 'guest';
  if (audience === 'private') return false;
  if (Array.isArray(audience)) return audience.includes(viewerId);
  return false;
}

export function defaultSeed() {
  const now = new Date().toISOString();
  return {
    version: 1,
    memories: [
      {
        id: 'seed-swing-photo',
        scene: 'courtyard',
        ownerId: 'dadi',
        audience: 'family',
        origin: 'Family photo',
        language: 'en',
        transcript: 'A faded photograph of a blue cloth swing hanging under the courtyard mango tree.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['courtyard:mango', 'courtyard:blue-swing'],
        objects: [
          {
            id: 'obj-seed-mango',
            kind: 'mango',
            label: 'Mango tree',
            color: '',
            age: '',
            relation: '',
            target: '',
            quote: 'under the courtyard mango tree',
            x: 116,
            y: 162,
            fixed: true,
            approximate: false,
            revealed: false,
          },
          {
            id: 'obj-seed-swing',
            kind: 'swing',
            label: 'Blue cloth swing',
            color: 'blue',
            age: '',
            relation: 'hanging',
            target: 'obj-seed-mango',
            quote: 'a blue cloth swing hanging under the courtyard mango tree',
            x: 133,
            y: 171,
            fixed: true,
            approximate: false,
            revealed: false,
          },
        ],
      },
      {
        id: 'seed-lahore-cloth',
        scene: 'lahore',
        ownerId: 'papa',
        audience: 'family',
        origin: 'Recollection',
        language: 'hi-IN',
        transcript: 'Papa remembers: Dada bought that blue cloth from a fabric shop in Lahore. The exact street address is unknown.',
        recordedTranscript: 'पापा ने बताया कि दादा वह नीला कपड़ा लाहौर की दुकान से लाए थे।',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['lahore:fabric-shop', 'lahore:blue-cloth'],
        objects: [
          {
            id: 'obj-lahore-lantern',
            kind: 'lantern',
            label: 'Shop lantern',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'a fabric shop in Lahore',
            x: 192,
            y: 164,
            fixed: true,
            approximate: true,
            revealed: false,
          },
          {
            id: 'obj-lahore-cloth',
            kind: 'unknown',
            label: 'Blue cloth bolt',
            color: 'blue',
            age: 'old',
            relation: 'near',
            target: 'obj-lahore-lantern',
            quote: 'bought that blue cloth from a fabric shop in Lahore',
            x: 230,
            y: 176,
            fixed: true,
            approximate: true,
            revealed: false,
          },
        ],
      },
      {
        id: 'seed-dadi-private',
        scene: 'courtyard',
        ownerId: 'dadi',
        audience: ['dadi', 'ananya'],
        origin: 'Private note',
        language: 'en',
        transcript: 'Private note for Ananya: Nana kept a small brass lantern beside the tulsi platform.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['courtyard:private-lantern'],
        objects: [
          {
            id: 'obj-private-lantern',
            kind: 'lantern',
            label: 'Nana’s brass lantern',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'a small brass lantern beside the tulsi platform',
            x: 86,
            y: 176,
            fixed: true,
            approximate: false,
            revealed: false,
          },
        ],
      },
      {
        id: 'seed-sewing-box',
        scene: 'courtyard',
        ownerId: 'dadi',
        audience: 'family',
        origin: 'Dadi’s keepsake',
        language: 'en',
        transcript: 'Inside the carved sewing box sat the gold zari spools from the 1978 wedding dupatta.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['courtyard:sewing-box'],
        objects: [
          {
            id: 'obj-sewing-box',
            kind: 'unknown',
            label: 'Sewing box',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the carved sewing box with gold zari spools for the wedding outfit',
            customSprite: PRESET_SPRITES.sewing,
            x: 152,
            y: 148,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-vintage-radio',
        scene: 'courtyard',
        ownerId: 'chachu',
        audience: 'family',
        origin: 'Chachu’s memory',
        language: 'en',
        transcript: 'Every Sunday morning this veranda radio played Vividh Bharati and cricket commentary while tea boiled.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['courtyard:vintage-radio'],
        objects: [
          {
            id: 'obj-vintage-radio',
            kind: 'unknown',
            label: 'Vintage radio',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the old veranda radio playing Vividh Bharati and cricket commentary',
            customSprite: PRESET_SPRITES.radio,
            x: 264,
            y: 148,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-blue-shutters',
        scene: 'courtyard',
        ownerId: 'dadi',
        audience: 'family',
        origin: 'Dadi’s memory',
        language: 'en',
        transcript: 'I still remember those veranda shutters painted bright sky blue — we wiped the monsoon dust off every July.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['courtyard:shutters'],
        versions: [
          {
            id: 'ver-shutter-dadi',
            ownerId: 'dadi',
            ownerName: 'Dadi',
            color: 'blue',
            quote: 'I still remember those veranda shutters painted bright sky blue — we wiped the monsoon dust off every July.',
            createdAt: now,
          },
        ],
        objects: [
          {
            id: 'obj-shutters',
            kind: 'unknown',
            label: 'Veranda shutters',
            color: 'blue',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'wooden veranda shutters painted bright sky blue',
            x: 119,
            y: 122,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-courtyard-extras',
        scene: 'courtyard',
        ownerId: 'dadi',
        audience: 'family',
        origin: 'Dadi’s courtyard corner',
        language: 'en',
        transcript: 'Cool water waited in the red clay matka beside the neem shade, with the brass kettle resting close after afternoon tea.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['courtyard:matka-kettle'],
        objects: [
          {
            id: 'obj-courtyard-matka',
            kind: 'unknown',
            label: 'Clay matka',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the red clay matka keeping water cool all summer',
            customSprite: PRESET_SPRITES.matka,
            x: 186,
            y: 148,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-courtyard-kettle',
            kind: 'unknown',
            label: 'Chai kettle',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'obj-courtyard-matka',
            quote: 'the copper chai kettle left warm after four o’clock tea',
            customSprite: PRESET_SPRITES.kettle,
            x: 234,
            y: 152,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-station-heirlooms',
        scene: 'station',
        ownerId: 'dada',
        audience: 'family',
        origin: 'Dada’s journey',
        language: 'en',
        transcript: 'Dada waited beside Platform 2 with his painted steel trunk, a brass oil lantern, and his green Hercules bicycle chained to the railing.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['station:trunk-bicycle'],
        objects: [
          {
            id: 'obj-station-trunk',
            kind: 'unknown',
            label: 'Steel trunk',
            color: 'blue',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the painted steel trunk resting on the platform bench',
            customSprite: PRESET_SPRITES.trunk,
            x: 132,
            y: 148,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-station-lantern',
            kind: 'lantern',
            label: 'Platform lantern',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'obj-station-trunk',
            quote: 'the warm brass lantern swaying by the waiting room pillar',
            x: 196,
            y: 144,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-station-bicycle',
            kind: 'bicycle',
            label: 'Hercules bicycle',
            color: 'green',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'Dada’s old bicycle chained beside the station gate',
            x: 276,
            y: 144,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-lahore-extras',
        scene: 'lahore',
        ownerId: 'papa',
        audience: 'family',
        origin: 'Lahore bazaar',
        language: 'en',
        transcript: 'A brass gramophone hummed in the corner of the fabric shop while ledger entries recorded bolts of silk and sky-blue cotton.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['lahore:gramophone-ledger'],
        objects: [
          {
            id: 'obj-lahore-gramophone',
            kind: 'unknown',
            label: 'Gramophone',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the brass gramophone humming old melodies in the shop corner',
            customSprite: PRESET_SPRITES.gramophone,
            x: 112,
            y: 168,
            fixed: true,
            approximate: true,
            revealed: true,
          },
          {
            id: 'obj-lahore-ledger',
            kind: 'unknown',
            label: 'Shop ledger',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the red leather-bound shop ledger on the counter',
            customSprite: PRESET_SPRITES.book,
            x: 278,
            y: 164,
            fixed: true,
            approximate: true,
            revealed: true,
          },
          {
            id: 'obj-lahore-bolt',
            kind: 'unknown',
            label: 'Peacock silk bolt',
            color: 'blue',
            age: 'old',
            relation: 'near',
            target: 'obj-lahore-ledger',
            quote: 'a neat bolt of peacock-blue silk near the shop window',
            customSprite: PRESET_SPRITES.bolt,
            x: 152,
            y: 184,
            fixed: true,
            approximate: true,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-kitchen-rasoi',
        scene: 'kitchen',
        ownerId: 'dadi',
        audience: 'family',
        origin: 'Nani’s rasoi',
        language: 'en',
        transcript: 'Every winter morning smelled of ginger chai bubbling in the copper kettle, the stacked steel tiffin packed for school, and cool water in the clay matka.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['kitchen:rasoi-heirlooms'],
        objects: [
          {
            id: 'obj-kitchen-kettle',
            kind: 'unknown',
            label: 'Copper chai kettle',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'ginger chai bubbling in the copper kettle',
            customSprite: PRESET_SPRITES.kettle,
            x: 108,
            y: 148,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-kitchen-tiffin',
            kind: 'unknown',
            label: 'Steel tiffin dabba',
            color: 'blue',
            age: 'old',
            relation: 'near',
            target: 'obj-kitchen-kettle',
            quote: 'the stacked steel tiffin packed warm for school',
            customSprite: PRESET_SPRITES.tiffin,
            x: 162,
            y: 166,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-kitchen-matka',
            kind: 'unknown',
            label: 'Earthen matka',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'cool drinking water resting in the earthen matka',
            customSprite: PRESET_SPRITES.matka,
            x: 312,
            y: 146,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-ghat-aarti',
        scene: 'ghat',
        ownerId: 'dada',
        audience: 'family',
        origin: 'Evening aarti',
        language: 'en',
        transcript: 'At dusk we carried clay diyas down the sandstone steps, rang the small brass bell, and watched the river glow like spilled marigold petals.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['ghat:aarti-heirlooms'],
        objects: [
          {
            id: 'obj-ghat-diya',
            kind: 'unknown',
            label: 'Clay diya tray',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'clay diyas glowing down the sandstone ghat steps',
            customSprite: PRESET_SPRITES.diya,
            x: 138,
            y: 196,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-ghat-bell',
            kind: 'unknown',
            label: 'Brass aarti bell',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'obj-ghat-diya',
            quote: 'the small brass bell rung during evening aarti',
            customSprite: PRESET_SPRITES.bell,
            x: 236,
            y: 186,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-ghat-lantern',
            kind: 'lantern',
            label: 'Ghat lantern',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the warm lantern resting beside the moored boat',
            x: 314,
            y: 192,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-terrace-chhat',
        scene: 'terrace',
        ownerId: 'chachu',
        audience: 'family',
        origin: 'Rooftop evening',
        language: 'en',
        transcript: 'On summer nights we dragged quilts up to the chhat beneath the stars, keeping a brass lantern and grandfather’s ledger nearby.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['terrace:chhat-heirlooms'],
        objects: [
          {
            id: 'obj-terrace-lantern',
            kind: 'lantern',
            label: 'Terrace lantern',
            color: 'gold',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'a warm brass lantern lit beside the rooftop parapet',
            x: 132,
            y: 152,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-terrace-book',
            kind: 'unknown',
            label: 'Evening notebook',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'obj-terrace-lantern',
            quote: 'grandfather’s small notebook brought up to the chhat',
            customSprite: PRESET_SPRITES.book,
            x: 238,
            y: 170,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-veranda-baithak',
        scene: 'veranda',
        ownerId: 'papa',
        audience: 'family',
        origin: 'Family baithak',
        language: 'en',
        transcript: 'Relatives gathered on the diwan inside the baithak while the radio hummed beside a warm kettle of cardamom tea.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['veranda:baithak-heirlooms'],
        objects: [
          {
            id: 'obj-veranda-radio',
            kind: 'unknown',
            label: 'Baithak radio',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'the family radio resting on the side table',
            customSprite: PRESET_SPRITES.radio,
            x: 298,
            y: 146,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-veranda-kettle',
            kind: 'unknown',
            label: 'Cardamom kettle',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'veranda',
            quote: 'a warm brass kettle set out for guests in the baithak',
            customSprite: PRESET_SPRITES.kettle,
            x: 138,
            y: 168,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
      {
        id: 'seed-orchard-bagh',
        scene: 'orchard',
        ownerId: 'dada',
        audience: 'family',
        origin: 'Summer bagh',
        language: 'en',
        transcript: 'Under the oldest mango tree in the bagh, Dada rested on a woven charpai whenever the afternoon breeze picked up.',
        recordedTranscript: '',
        corrected: false,
        audioId: null,
        withdrawn: false,
        createdAt: now,
        supports: ['orchard:bagh-heirlooms'],
        objects: [
          {
            id: 'obj-orchard-mango',
            kind: 'mango',
            label: 'Orchard mango tree',
            color: '',
            age: 'old',
            relation: '',
            target: '',
            quote: 'the oldest mango tree in the bagh',
            x: 112,
            y: 178,
            fixed: true,
            approximate: false,
            revealed: true,
          },
          {
            id: 'obj-orchard-charpai',
            kind: 'charpai',
            label: 'Shaded charpai',
            color: 'brown',
            age: 'old',
            relation: 'near',
            target: 'obj-orchard-mango',
            quote: 'a woven charpai resting under the mango shade',
            x: 244,
            y: 186,
            fixed: true,
            approximate: false,
            revealed: true,
          },
        ],
      },
    ],
    stories: [
      {
        id: 'story-two-homes',
        title: 'Two homes, 1965–1966',
        neutralQuestion: 'Where were you living around your fifth birthday?',
        status: 'open',
        proposedLink: 'The family may have visited Amritsar for a birthday after moving to Delhi in 1965.',
        theoryState: 'proposed', // proposed | endorsed | rejected
        rejectionReason: '',
        reopenEvidenceCount: 0,
        accounts: [
          {
            id: 'acc-dadi-1965',
            ownerId: 'dadi',
            audience: 'family',
            language: 'hi-IN',
            quote: 'हम 1965 में दिल्ली आ गए थे।',
            translation: 'We moved to Delhi in 1965.',
            dateLabel: '1965',
            place: 'Delhi',
            kind: 'move',
            audioId: null,
            endorsements: [],
            disputes: [],
            createdAt: now,
          },
          {
            id: 'acc-papa-1966',
            ownerId: 'papa',
            audience: 'family',
            language: 'en',
            quote: 'I remember celebrating my birthday in Amritsar in 1966.',
            translation: '',
            dateLabel: '1966',
            place: 'Amritsar',
            kind: 'birthday',
            audioId: null,
            endorsements: [],
            disputes: [],
            createdAt: now,
          },
        ],
        votes: {
          // memberId -> 'endorse' | 'dispute' | 'open'
        },
      },
      {
        id: 'story-wedding-1978',
        title: 'February 1978 · exact date disputed',
        neutralQuestion: 'Was the wedding ceremony held on the date printed on the card, or a different evening?',
        status: 'open',
        proposedLink: 'The invitation card shows the planned date (12 February 1978); relatives remember the gathering slightly differently.',
        theoryState: 'proposed',
        rejectionReason: '',
        reopenEvidenceCount: 0,
        accounts: [
          {
            id: 'acc-wed-dadi',
            ownerId: 'dadi',
            audience: 'family',
            language: 'en',
            quote: 'I remember it was the Sunday before Holi — around 12 February 1978.',
            translation: '',
            dateLabel: '12 Feb 1978',
            place: 'Delhi',
            kind: 'recollection',
            audioId: null,
            endorsements: [],
            disputes: [],
            createdAt: now,
          },
          {
            id: 'acc-wed-chachu',
            ownerId: 'chachu',
            audience: 'family',
            language: 'en',
            quote: 'We arrived on a weekday evening after the trains were delayed — maybe 14 February 1978.',
            translation: '',
            dateLabel: '14 Feb 1978',
            place: 'Delhi',
            kind: 'recollection',
            audioId: null,
            endorsements: [],
            disputes: [],
            createdAt: now,
          },
          {
            id: 'acc-wed-invite',
            ownerId: 'papa',
            audience: 'family',
            language: 'en',
            quote: '[Invitation card · planned date] Wedding Celebration — 12 February 1978, Delhi, 7 PM.',
            translation: '',
            dateLabel: 'Planned: 12 Feb 1978',
            place: 'Delhi',
            kind: 'document',
            audioId: null,
            endorsements: [],
            disputes: [],
            createdAt: now,
          },
        ],
        votes: {},
      },
    ],
    capsules: [
      {
        id: 'cap-graduation',
        title: 'Dada’s letter about making the swing',
        ownerId: 'dada',
        recipientIds: ['ananya'],
        visibility: 'envelope', // 'hidden' | 'envelope'
        triggerType: 'milestone', // 'date' | 'age' | 'milestone'
        milestone: 'Graduation',
        guardianId: 'papa',
        guardianConfirmedAt: null,
        guardianToken: randomBytes(12).toString('hex'),
        releaseAt: null, // ISO timestamp optional fallback
        timezone: 'Asia/Kolkata',
        status: 'sealed', // 'sealed' | 'released' | 'cancelled'
        releasedAt: null,
        releaseReason: null,
        notificationCount: 0,
        contentText: 'When I tied the blue cloth from Lahore onto the mango branch, I hoped one day you would sit here and call home just to hear the wind through the leaves.',
        audioId: null,
        version: 1,
        createdAt: now,
      },
    ],
    invitations: [
      {
        id: 'inv-lahore-cloth',
        token: 'lahore-cloth-demo',
        ownerId: 'ananya',
        question: 'Where did the blue cloth for the courtyard swing come from?',
        context: 'We found a photo of the swing under the mango tree. Your reply stays private to the people you choose.',
        allowedReplyViewers: ['ananya', 'dadi', 'papa'],
        replies: [],
        createdAt: now,
      },
    ],
    familyNodes: [
      { id: 'node-dadi', name: 'Dadi', nickname: 'Dadi', relation: 'Grandmother', unidentified: false },
      { id: 'node-dada', name: 'Dada', nickname: 'Dada', relation: 'Grandfather', unidentified: false },
      { id: 'node-papa', name: 'Papa', nickname: 'Papa', relation: 'Father', unidentified: false },
      { id: 'node-ananya', name: 'Ananya', nickname: 'Ananya', relation: 'Self', unidentified: false },
    ],
    discoveries: [],
    places: [],
    gathering: {
      active: true,
      mode: 'off', // 'off' | 'solo' | 'rewind' | 'group'
      aiGuide: true,
      pausedReason: '',
      consents: {}, // memberId -> boolean
      privateCall: null, // { members: [id1, id2] } | null
    },
    curationDrafts: [
      {
        id: 'draft-courtyard-chat',
        title: 'Evening bonfire chat · Courtyard stories',
        ownerId: 'ananya',
        audience: 'family',
        createdAt: now,
        expiresAt: new Date(Date.now() + 7 * 86400 * 1000).toISOString(), // strictly counted from first draft
        version: 1,
        status: 'pending', // 'pending' | 'approved' | 'published' | 'expired'
        segments: [
          {
            id: 'seg-1',
            speakerId: 'dadi',
            speakerName: 'Dadi',
            text: 'In summer we dragged the charpai right under the neem shade after four o’clock.',
            startSec: 0,
            endSec: 18,
            durationSec: 18,
            overlapWarning: false,
            state: 'pending', // 'pending' | 'approved' | 'declined'
            approvedVersion: null,
          },
          {
            id: 'seg-2',
            speakerId: 'chachu',
            speakerName: 'Chachu',
            text: 'I still remember the steel tumbler clinking beside the hand pump.',
            startSec: 19,
            endSec: 36,
            durationSec: 36,
            overlapWarning: false,
            state: 'pending',
            approvedVersion: null,
          },
        ],
        summary: 'Two courtyard recollections: dragging the charpai under the neem shade (Dadi) and the steel tumbler beside the hand pump (Chachu).',
      },
    ],
    photos: [],
  };
}

export class VirasatStore {
  constructor() {
    this.data = defaultSeed();
    this.initialized = false;
    this.pendingSave = Promise.resolve();
  }

  async init() {
    await mkdir(audioDir, { recursive: true });
    await mkdir(photoDir, { recursive: true });
    if (existsSync(storeFile)) {
      try {
        const raw = await readFile(storeFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.memories)) {
          const seed = defaultSeed();
          let migrated = false;
          for (const key of ['familyNodes', 'discoveries', 'places', 'gathering', 'curationDrafts', 'photos']) {
            if (!parsed[key] || (Array.isArray(parsed[key]) && !parsed[key].length && !['discoveries', 'places', 'photos'].includes(key))) {
              parsed[key] = seed[key];
              migrated = true;
            }
          }
          if (Array.isArray(parsed.stories) && !parsed.stories.some(s => s.id === 'story-wedding-1978')) {
            const wedding = seed.stories.find(s => s.id === 'story-wedding-1978');
            if (wedding) { parsed.stories.push(wedding); migrated = true; }
          }
          for (const seedMemId of [
            'seed-sewing-box',
            'seed-vintage-radio',
            'seed-blue-shutters',
            'seed-courtyard-extras',
            'seed-station-heirlooms',
            'seed-lahore-extras',
            'seed-kitchen-rasoi',
            'seed-ghat-aarti',
            'seed-terrace-chhat',
            'seed-veranda-baithak',
            'seed-orchard-bagh',
          ]) {
            if (!parsed.memories.some(m => m.id === seedMemId)) {
              const found = seed.memories.find(m => m.id === seedMemId);
              if (found) { parsed.memories.push(found); migrated = true; }
            }
          }
          this.data = parsed;
          if (migrated) await this.save();
        } else {
          throw new Error('Missing memories array');
        }
      } catch (error) {
        throw new Error(`Unable to read Virasat data at ${storeFile}. The existing file was left untouched. ${error.message}`, { cause: error });
      }
    } else {
      await this.save();
    }
    this.initialized = true;
    this.evaluateCapsules();
    this.evaluateCurationDrafts();
  }

  async savePhoto(base64OrBuffer, mimeType = 'image/jpeg') {
    const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
    const ext = PHOTO_MIME_EXT[cleanMime];
    if (!ext) throw new Error('Upload a JPEG, PNG, or WebP photo.');
    if (!Buffer.isBuffer(base64OrBuffer)) {
      const raw = String(base64OrBuffer ?? '').replace(/^data:[^;]+;base64,/, '');
      if (!raw || raw.length > 7_000_000) throw new Error('Photo must be under 5 MB.');
      base64OrBuffer = Buffer.from(raw, 'base64');
    }
    const buffer = base64OrBuffer;
    if (!buffer.length || buffer.length > 5_000_000) throw new Error('Photo must be under 5 MB.');
    const id = `${randomUUID()}.${ext}`;
    await mkdir(photoDir, { recursive: true });
    await writeFile(join(photoDir, id), buffer);
    return id;
  }

  async readPhoto(photoId) {
    if (!PHOTO_FILE_RE.test(photoId || '')) return null;
    const p = join(photoDir, photoId);
    if (!existsSync(p)) return null;
    const buffer = await readFile(p);
    const mime = photoId.endsWith('.png') ? 'image/png' : photoId.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    return { buffer, mime };
  }

  async deleteMedia(kind, fileName) {
    if (kind === 'photo' && PHOTO_FILE_RE.test(fileName || '')) {
      await unlink(join(photoDir, fileName)).catch(() => {});
    } else if (kind === 'audio' && AUDIO_FILE_RE.test(fileName || '')) {
      await unlink(join(audioDir, fileName)).catch(() => {});
    }
  }

  _isAudioReferenced(audioId) {
    if (!audioId) return false;
    if (this.data.memories.some(m => m.audioId === audioId)) return true;
    if (this.data.stories.some(s => (s.accounts || []).some(a => a.audioId === audioId))) return true;
    if (this.data.invitations.some(i => (i.replies || []).some(r => r.audioId === audioId))) return true;
    if (this.data.capsules.some(c => c.audioId === audioId)) return true;
    return false;
  }

  canReadPhoto(photoId, viewerId) {
    if (!photoId || !isMember(viewerId)) return false;
    const photo = (this.data.photos || []).find(p => p.fileName === photoId);
    if (photo) return canAccessAudience(photo.ownerId, photo.audience, viewerId);
    return false;
  }

  async addPhoto({ ownerId, caption = '', audience = 'family', linkedMemoryId = null, fileName }) {
    if (!isMember(ownerId)) throw new Error('Unknown uploader.');
    const photo = {
      id: `photo-${randomUUID().slice(0, 8)}`,
      ownerId,
      caption: String(caption || '').trim().slice(0, 200),
      audience: audience === 'private' ? 'private' : Array.isArray(audience) ? audience.filter(isMember) : 'family',
      linkedMemoryId: linkedMemoryId || null,
      fileName,
      createdAt: new Date().toISOString(),
    };
    this.data.photos = this.data.photos || [];
    this.data.photos.push(photo);
    await this.save();
    return photo;
  }

  async save() {
    // Serialize each snapshot in order, then replace the old file only after
    // the new contents are complete. A failed write must not block retries.
    const snapshot = JSON.stringify(this.data, null, 2);
    const write = this.pendingSave.catch(() => {}).then(async () => {
      await mkdir(dataDir, { recursive: true });
      const temporaryFile = join(dataDir, `store-${randomUUID()}.tmp`);
      try {
        await writeFile(temporaryFile, snapshot, 'utf8');
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            await rename(temporaryFile, storeFile);
            break;
          } catch (err) {
            if ((err?.code === 'EPERM' || err?.code === 'EBUSY') && attempt < 3) {
              await new Promise(r => setTimeout(r, 20 * (attempt + 1)));
              continue;
            }
            throw err;
          }
        }
      } finally {
        await unlink(temporaryFile).catch(() => {});
      }
    });
    this.pendingSave = write;
    await write;
  }

  async saveAudio(base64OrBuffer, mimeType = 'audio/wav') {
    const cleanMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
    const ext = AUDIO_MIME_EXT[cleanMime];
    if (!ext) throw new Error('Unsupported audio format. Use WAV, WebM, MP3, MP4, or OGG.');
    if (!Buffer.isBuffer(base64OrBuffer)) {
      const raw = String(base64OrBuffer ?? '').replace(/^data:[^;]+;base64,/, '');
      if (!raw || raw.length > 7_000_000) throw new Error('Audio clip must be under 5 MB.');
      base64OrBuffer = Buffer.from(raw, 'base64');
    }
    const buffer = base64OrBuffer;
    if (!buffer.length || buffer.length > 5_000_000) throw new Error('Audio clip must be under 5 MB.');
    const id = `${randomUUID()}.${ext}`;
    await mkdir(audioDir, { recursive: true });
    await writeFile(join(audioDir, id), buffer);
    return id;
  }

  async readAudio(audioId) {
    if (!AUDIO_FILE_RE.test(audioId || '')) return null;
    const path = join(audioDir, audioId);
    if (!existsSync(path)) return null;
    const buffer = await readFile(path);
    const ext = audioId.split('.').pop().toLowerCase();
    const mime = AUDIO_EXT_MIME[ext] || 'audio/wav';
    return { buffer, mime };
  }

  canReadAudio(audioId, viewerId) {
    if (!audioId || !isMember(viewerId)) return false;
    const mem = this.data.memories.find(m => m.audioId === audioId && !m.withdrawn);
    if (mem) return canAccessAudience(mem.ownerId, mem.audience, viewerId);
    for (const story of this.data.stories) {
      const acc = story.accounts.find(a => a.audioId === audioId);
      if (acc) return canAccessAudience(acc.ownerId, acc.audience, viewerId);
    }
    for (const inv of this.data.invitations) {
      const rep = inv.replies.find(r => r.audioId === audioId && !r.withdrawn);
      if (rep) return canAccessAudience(rep.ownerId, rep.audience, viewerId);
    }
    const cap = this.data.capsules.find(c => c.audioId === audioId);
    if (cap) {
      if (cap.ownerId === viewerId) return true;
      return cap.status === 'released' && cap.recipientIds.includes(viewerId);
    }
    return false;
  }

  /**
   * Re-evaluate time capsules whose fallback/date release time has arrived.
   * Ensures release happens strictly once (idempotent).
   */
  evaluateCapsules(nowMs = Date.now()) {
    let changed = false;
    for (const cap of this.data.capsules) {
      if (cap.status !== 'sealed' || !cap.releaseAt) continue;
      const target = Date.parse(cap.releaseAt);
      if (!Number.isNaN(target) && nowMs >= target) {
        this._releaseCapsuleOnce(cap, 'date', nowMs);
        changed = true;
      }
    }
    return changed;
  }

  _releaseCapsuleOnce(cap, reason, nowMs = Date.now()) {
    if (cap.status !== 'sealed') return false;
    cap.status = 'released';
    cap.releasedAt = new Date(nowMs).toISOString();
    cap.releaseReason = reason;
    cap.notificationCount = (cap.notificationCount || 0) + 1;
    return true;
  }

  /**
   * Builds a strictly permission-filtered view of the entire museum for `viewerId`.
   * Private memories, hidden capsules, and unauthorized destinations NEVER appear.
   */
  snapshotFor(viewerId) {
    this.evaluateCapsules();
    if (!isMember(viewerId)) viewerId = 'ananya';

    const visibleMemories = this.data.memories
      .filter(m => !m.withdrawn && canAccessAudience(m.ownerId, m.audience, viewerId))
      .map(m => ({
        ...m,
        ownerName: MEMBER_MAP[m.ownerId]?.name || m.ownerId,
        canEditAudience: m.ownerId === viewerId,
        canWithdraw: m.ownerId === viewerId,
        audioUrl: m.audioId ? `/api/audio/${m.audioId}?as=${viewerId}` : null,
        photoUrl: m.photoFileName ? `/api/photo/${m.photoFileName}?as=${viewerId}` : null,
      }));

    // Build scene objects and determine reachable destinations solely from accessible memories.
    const visibleObjects = [];
    const destinationSet = new Set(['courtyard', 'station']);
    for (const m of visibleMemories) {
      if (m.scene === 'lahore') destinationSet.add('lahore');
      const memVersions = Array.isArray(m.versions)
        ? m.versions.filter(v => !v.audience || canAccessAudience(v.ownerId, v.audience, viewerId))
        : [];
      for (const obj of m.objects || []) {
        const linkedReplies = this.data.invitations
          .filter(inv => inv.question?.toLowerCase().includes(String(obj.label || '').toLowerCase()) && obj.label)
          .reduce((sum, inv) => sum + inv.replies.filter(r => !r.withdrawn && canAccessAudience(r.ownerId, r.audience, viewerId)).length, 0);
        visibleObjects.push({
          ...obj,
          memoryId: m.id,
          scene: m.scene,
          ownerId: m.ownerId,
          ownerName: m.ownerName,
          audience: m.audience,
          origin: m.origin,
          language: m.language,
          transcript: m.transcript,
          recordedTranscript: m.recordedTranscript,
          corrected: m.corrected,
          audioUrl: m.audioUrl,
          photoUrl: m.photoFileName ? `/api/photo/${m.photoFileName}?as=${viewerId}` : null,
          segments: m.segments || [],
          versions: memVersions,
          replyCount: linkedReplies,
          canEditAudience: m.canEditAudience,
          canWithdraw: m.canWithdraw,
        });
      }
    }

    // Stories with strictly filtered accounts
    const visibleStories = this.data.stories.map(s => {
      const linked = s.memoryIds ? s.memoryIds.map(id => visibleMemories.find(m => m.id === id)).filter(Boolean) : null;
      if (linked && linked.length !== s.memoryIds.length) return null;
      const accounts = linked ? linked.map(m => ({
        id: m.id, ownerId: m.ownerId, ownerName: m.ownerName, audience: m.audience,
        quote: m.transcript, language: m.language, audioUrl: m.audioUrl,
        place: '', dateLabel: '',
      })) : s.accounts
        .filter(a => canAccessAudience(a.ownerId, a.audience, viewerId))
        .map(a => ({
          ...a,
          ownerName: MEMBER_MAP[a.ownerId]?.name || a.ownerId,
          canEditAudience: a.ownerId === viewerId,
          audioUrl: a.audioId ? `/api/audio/${a.audioId}?as=${viewerId}` : null,
        }));
      if (linked) {
        for (const invitation of this.data.invitations.filter(i => i.storyId === s.id)) {
          for (const reply of invitation.replies || []) {
            if (reply.withdrawn || !reply.text?.trim() || !canAccessAudience(reply.ownerId, reply.audience, viewerId)) continue;
            accounts.push({ id: reply.id, ownerId: reply.ownerId, ownerName: reply.speakerName,
              audience: reply.audience, quote: reply.text, language: '', place: '', dateLabel: '',
              audioUrl: reply.audioId ? `/api/audio/${reply.audioId}?as=${viewerId}` : null });
          }
        }
      }
      const currentFp = evidenceFingerprint(accounts);
      const findingCurrent = linked && s.finding?.fingerprint === currentFp;
      const hasFreshEvidence = Boolean(s.theoryState === 'rejected' && s.rejectedFingerprint && s.rejectedFingerprint !== currentFp);
      const votes = linked && !findingCurrent ? {} : (s.votes || {});
      return {
        id: s.id,
        title: s.title,
        linkedMemories: Boolean(linked),
        neutralQuestion: s.neutralQuestion,
        status: s.status,
        hasFreshEvidence,
        proposedLink: linked ? (s.finding?.fingerprint === currentFp ? s.finding.comparison : '') : (accounts.length >= 2 ? s.proposedLink : ''),
        suggestedQuestion: linked && s.finding?.fingerprint === currentFp ? s.finding.neutralQuestion : '',
        theoryState: linked && s.finding?.fingerprint !== currentFp ? 'proposed' : s.theoryState,
        rejectionReason: s.rejectionReason,
        accounts,
        myVote: votes[viewerId] || 'open',
        voteCounts: Object.values(votes).reduce((acc, v) => {
          acc[v] = (acc[v] || 0) + 1;
          return acc;
        }, { endorse: 0, dispute: 0, open: 0 }),
      };
    }).filter(Boolean);

    // Capsules with strict hidden/envelope/guardian/recipient isolation
    const visibleCapsules = [];
    for (const c of this.data.capsules) {
      const isOwner = c.ownerId === viewerId;
      const isRecipient = c.recipientIds.includes(viewerId);
      const isGuardian = c.guardianId === viewerId;
      if (c.status === 'cancelled' && !isOwner) continue;
      if (!isOwner && !isRecipient && !isGuardian) continue;
      if (c.visibility === 'hidden' && c.status !== 'released' && !isOwner && !isGuardian) {
        // Surprise stays completely invisible to recipient until release!
        continue;
      }
      const canOpen = isOwner || (c.status === 'released' && isRecipient);
      visibleCapsules.push({
        id: c.id,
        title: c.title,
        ownerId: c.ownerId,
        ownerName: MEMBER_MAP[c.ownerId]?.name || c.ownerId,
        recipientIds: c.recipientIds,
        recipientNames: c.recipientIds.map(id => MEMBER_MAP[id]?.name || id),
        visibility: c.visibility,
        triggerType: c.triggerType,
        milestone: c.milestone,
        guardianId: c.guardianId,
        guardianName: c.guardianId ? MEMBER_MAP[c.guardianId]?.name || c.guardianId : null,
        guardianConfirmedAt: c.guardianConfirmedAt,
        releaseAt: c.releaseAt,
        timezone: c.timezone,
        status: c.status,
        releasedAt: c.releasedAt,
        releaseReason: c.releaseReason,
        notificationCount: c.notificationCount,
        version: c.version,
        canConfirmEvent: isGuardian && c.status === 'sealed' && c.triggerType === 'milestone',
        canManage: isOwner && c.status !== 'released',
        canOpen,
        // Never leak content to guardian or sealed recipient!
        contentText: canOpen ? c.contentText : null,
        audioUrl: canOpen && c.audioId ? `/api/audio/${c.audioId}?as=${viewerId}` : null,
        guardianToken: isGuardian && c.status === 'sealed' ? c.guardianToken : undefined,
      });
    }

    const visibleInvitations = this.data.invitations
      .filter(i => i.ownerId === viewerId || MEMBER_MAP[viewerId].role !== 'guest')
      .map(i => ({
        id: i.id,
        token: i.token,
        ownerId: i.ownerId,
        ownerName: MEMBER_MAP[i.ownerId]?.name || i.ownerId,
        question: i.question,
        context: i.context,
        replies: i.replies
          .filter(r => !r.withdrawn && canAccessAudience(r.ownerId, r.audience, viewerId))
          .map(({ receiptToken: _omit, ...r }) => ({
            ...r,
            ownerName: MEMBER_MAP[r.ownerId]?.name || r.ownerId,
            audioUrl: r.audioId ? `/api/audio/${r.audioId}?as=${viewerId}` : null,
          })),
      }));

    const destinations = [];
    const guestViewer = MEMBER_MAP[viewerId].role === 'guest';
    if (!guestViewer) {
      destinations.push({
        id: 'ghat',
        label: 'River Ghat · Evening Aarti',
        year: 'Sample space · dusk',
        fromCount: visibleMemories.filter(m => m.scene === 'ghat').length,
      });
    }
    destinations.push({ id: 'station', label: 'Neighbourhood Station', year: 'Present' });
    if (destinationSet.has('lahore')) {
      destinations.push({
        id: 'lahore',
        label: 'Fabric Shop',
        year: 'Year unknown · imagined layout',
        fromCount: visibleMemories.filter(m => m.scene === 'lahore').length,
      });
    }
    destinations.push({ id: 'courtyard', label: 'Ancestral Home · Courtyard', year: 'Home' });
    if (!guestViewer) {
      destinations.push({
        id: 'veranda',
        label: 'Baithak · Living Room',
        year: 'Sample space · family room',
        fromCount: visibleMemories.filter(m => m.scene === 'veranda').length,
      });
      destinations.push({
        id: 'kitchen',
        label: 'Nani’s Rasoi · Kitchen',
        year: 'Sample space · mornings',
        fromCount: visibleMemories.filter(m => m.scene === 'kitchen').length,
      });
      destinations.push({
        id: 'terrace',
        label: 'Chhat · Rooftop Terrace',
        year: 'Sample space · night sky',
        fromCount: visibleMemories.filter(m => m.scene === 'terrace').length,
      });
      destinations.push({
        id: 'orchard',
        label: 'Bagh · Mango Orchard',
        year: 'Sample space · summer shade',
        fromCount: visibleMemories.filter(m => m.scene === 'orchard').length,
      });
    }
    for (const p of this.data.places || []) {
      if (!canAccessAudience(p.ownerId, p.audience, viewerId)) continue;
      destinations.push({
        id: p.id,
        label: p.label,
        year: p.year || 'Custom place · imagined layout',
        layout: VALID_LAYOUTS.has(p.layout) ? p.layout : 'courtyard',
        custom: true,
        ownerId: p.ownerId,
        audience: p.audience,
        fromCount: visibleMemories.filter(m => m.scene === p.id).length,
      });
    }

    this.evaluateCurationDrafts();
    const isGuest = MEMBER_MAP[viewerId].role === 'guest';
    const visibleDrafts = isGuest ? [] : (this.data.curationDrafts || []).map(d => {
      const remainingSpeakers = [...new Set(d.segments.filter(s => s.state !== 'declined').map(s => s.speakerId))];
      const allApproved = remainingSpeakers.length > 0 && remainingSpeakers.every(sid =>
        d.segments.filter(s => s.speakerId === sid && s.state !== 'declined').every(s => s.state === 'approved' && s.approvedVersion === d.version)
      );
      return {
        ...d,
        segments: d.segments.filter(s => s.state !== 'declined'),
        remainingSpeakers,
        allApproved,
      };
    });

    // Combined photo + private-clip permission filtering:
    // A photo's link to a memory is shown ONLY to viewers who can access BOTH.
    const visiblePhotos = (this.data.photos || [])
      .filter(p => canAccessAudience(p.ownerId, p.audience, viewerId))
      .map(p => {
        const linked = p.linkedMemoryId
          ? this.data.memories.find(m => m.id === p.linkedMemoryId && !m.withdrawn)
          : null;
        const canSeeLink = Boolean(linked && canAccessAudience(linked.ownerId, linked.audience, viewerId));
        return {
          id: p.id,
          ownerId: p.ownerId,
          ownerName: MEMBER_MAP[p.ownerId]?.name || p.ownerId,
          caption: p.caption,
          audience: p.audience,
          photoUrl: `/api/photo/${p.fileName}?as=${viewerId}`,
          linkedMemoryId: canSeeLink ? p.linkedMemoryId : null,
          linkedLabel: canSeeLink ? (linked.objects?.[0]?.label || linked.origin || 'Linked memory') : null,
          linkedAudioUrl: canSeeLink && linked.audioId ? `/api/audio/${linked.audioId}?as=${viewerId}` : null,
          createdAt: p.createdAt,
        };
      });

    return {
      viewer: MEMBER_MAP[viewerId],
      members: MEMBERS,
      memories: visibleMemories,
      objects: visibleObjects,
      stories: visibleStories,
      capsules: visibleCapsules,
      invitations: visibleInvitations,
      destinations,
      photos: visiblePhotos,
      familyNodes: isGuest ? [] : (this.data.familyNodes || []),
      discoveries: (this.data.discoveries || []).filter(d => canAccessAudience(d.ownerId, d.audience, viewerId)),
      gathering: this.data.gathering || { active: true, mode: 'off', aiGuide: true, pausedReason: '', consents: {}, privateCall: null },
      curationDrafts: visibleDrafts,
    };
  }

  evaluateCurationDrafts(nowMs = Date.now()) {
    for (const d of this.data.curationDrafts || []) {
      if (d.status === 'pending' && Date.parse(d.expiresAt) <= nowMs) {
        d.status = 'expired';
      }
    }
  }

  /**
   * Deterministic parser for the onboarding First Discovery guide.
   * Ensures e.g. "Mum said Nana might have had a shop in Lahore." keeps Mum as source,
   * Nana as subject, and the shop as an unconfirmed memory.
   */
  parseDiscoveryDraft(text) {
    const raw = String(text || '').trim();
    const unknownReply = /^(i\s*(don'?t|do not)\s*know|not sure|no idea|पता नहीं|maloom nahi)$/i.test(raw);
    if (unknownReply) {
      return {
        source: '',
        person: '',
        place: '',
        claim: '',
        certainty: 'open-question',
        people: [],
        followUp: 'No problem at all — we’ll keep this as an open question for someone else in the family.',
        questionForRelative: 'Does anyone in the family remember the missing detail about this story?',
      };
    }
    const sourceMatch = raw.match(/\b(mum|mom|mother|papa|dad|father|dadi|dada|nani|nana|chachu|chachi|mausi|mama|bua|aunt|uncle)\s+(?:said|told|remembered|mentioned)\b/i);
    const source = sourceMatch ? sourceMatch[1] : '';
    const afterSource = sourceMatch ? raw.slice(sourceMatch.index + sourceMatch[0].length) : raw;
    const personMatch = afterSource.match(/\b(nana|nani|dada|dadi|mum|mom|papa|dad|chachu|chachi|mausi|mama|bua|grandfather|grandmother|great-grandfather)\b/i);
    const person = personMatch ? personMatch[1] : '';
    const placeMatch = raw.match(/\bin\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
    const place = placeMatch ? placeMatch[1] : '';
    const hedged = /\b(might|maybe|perhaps|think|possibly|heard|shayad|शायद)\b/i.test(raw);
    const people = [];
    if (source) people.push({ id: `p-${source.toLowerCase()}`, name: source, nickname: source, roleInStory: 'source', relation: 'Source of this memory', unidentified: false });
    if (person && person.toLowerCase() !== source.toLowerCase()) people.push({ id: `p-${person.toLowerCase()}`, name: person, nickname: person, roleInStory: 'subject', relation: 'Person in the story', unidentified: false });
    if (!people.length) people.push({ id: 'p-unknown', name: 'Unidentified relative', nickname: '', roleInStory: 'subject', relation: 'Not yet identified', unidentified: true });
    const claimMatch = raw.match(/\b(?:had|owned|ran|lived|worked|visited|made)\s+(?:a\s+)?([^.?!,]+)/i);
    const claim = claimMatch ? claimMatch[1].trim() : raw.slice(0, 80);
    const followUp = place
      ? `Do you know roughly what year or street in ${place} — or is it okay to keep that open?`
      : 'Who else in the family might remember a detail about this? (You can say “I don’t know”.)';
    const questionForRelative = claim
      ? `What do you remember about ${person ? `${person}’s ` : ''}${claim}?`
      : 'What do you remember about this family story?';
    return {
      source,
      person,
      place,
      claim,
      certainty: hedged ? 'unconfirmed' : 'recalled',
      people,
      followUp,
      questionForRelative,
    };
  }

  async saveDiscovery({ ownerId, rawText, source, person, place, claim, certainty, questionForRelative, people = [], openDetail = '', audience = 'family' }) {
    if (!isMember(ownerId)) throw new Error('Unknown storyteller.');
    const safePeople = Array.isArray(people)
      ? people.slice(0, 12).filter(p => p && typeof p === 'object').map((p, idx) => ({
        id: typeof p.id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(p.id) ? p.id : `p-${idx}`,
        name: String(p.name || '').trim().slice(0, 48),
        nickname: String(p.nickname || '').trim().slice(0, 48),
        roleInStory: p.roleInStory === 'source' ? 'source' : 'subject',
        relation: String(p.relation || 'Relative').trim().slice(0, 60),
        unidentified: Boolean(p.unidentified),
      })).filter(p => p.name)
      : [];
    const disc = {
      id: `disc-${randomUUID().slice(0, 8)}`,
      ownerId,
      audience: audience === 'private' ? 'private' : 'family',
      rawText: String(rawText || '').trim().slice(0, 600),
      source: String(source || '').trim().slice(0, 48),
      person: String(person || '').trim().slice(0, 48),
      place: String(place || '').trim().slice(0, 60),
      claim: String(claim || '').trim().slice(0, 140),
      certainty: certainty === 'unconfirmed' || certainty === 'open-question' ? certainty : 'recalled',
      openDetail: String(openDetail || '').trim().slice(0, 160),
      questionForRelative: String(questionForRelative || '').trim().slice(0, 220),
      people: safePeople,
      createdAt: new Date().toISOString(),
    };
    this.data.discoveries = this.data.discoveries || [];
    this.data.discoveries.push(disc);
    this.data.familyNodes = this.data.familyNodes || [];
    for (const p of safePeople) {
      if (!p.name) continue;
      const existing = this.data.familyNodes.find(n => n.name.toLowerCase() === p.name.toLowerCase());
      if (!existing) {
        this.data.familyNodes.push({
          id: `node-${randomUUID().slice(0, 6)}`,
          name: p.name,
          nickname: p.nickname || p.name,
          relation: p.relation || 'Relative',
          unidentified: Boolean(p.unidentified),
        });
      } else if (p.nickname) {
        existing.nickname = p.nickname;
        existing.unidentified = Boolean(p.unidentified);
      }
    }
    await this.save();
    return disc;
  }

  async updateGathering({ actorId, mode, aiGuide, consent, privateCallWith, endPrivateCall }) {
    if (!isMember(actorId)) throw new Error('Unknown member.');
    const g = this.data.gathering || (this.data.gathering = { active: true, mode: 'off', aiGuide: true, pausedReason: '', consents: {}, privateCall: null });
    if (typeof aiGuide === 'boolean') g.aiGuide = aiGuide;
    if (typeof consent === 'boolean') {
      g.consents[actorId] = consent;
      if (!consent && g.mode === 'group') {
        g.pausedReason = `${MEMBER_MAP[actorId]?.name || actorId} withdrew consent — group recording paused.`;
        g.mode = 'off';
      } else if (consent && g.pausedReason) {
        g.pausedReason = '';
      }
    }
    if (['off', 'solo', 'rewind', 'group'].includes(mode)) {
      if (mode === 'group' && g.consents[actorId] === false) {
        throw new Error('Grant consent before starting group recording.');
      }
      g.mode = mode;
      if (mode === 'off') g.pausedReason = '';
    }
    if (privateCallWith && isMember(privateCallWith) && privateCallWith !== actorId) {
      g.privateCall = { members: [actorId, privateCallWith] };
      g.mode = 'off';
    }
    if (endPrivateCall) {
      g.privateCall = null;
    }
    await this.save();
    return g;
  }

  async reviewCurationSegment(draftId, segmentId, actorId, decision, { text = null, startSec = null, endSec = null, nowMs = Date.now() } = {}) {
    this.evaluateCurationDrafts(nowMs);
    const draft = (this.data.curationDrafts || []).find(d => d.id === draftId);
    if (!draft) throw new Error('Draft not found.');
    if (draft.status === 'expired') throw new Error('This draft has expired after 7 days.');
    if (draft.status === 'published') throw new Error('This draft is already published.');
    const seg = draft.segments.find(s => s.id === segmentId);
    if (!seg) throw new Error('Segment not found.');
    if (seg.speakerId !== actorId && draft.ownerId !== actorId) {
      throw new Error('Only the speaker or draft owner can review this clip.');
    }
    const rebuildDraft = () => {
      // Rebuild draft version & summary from remaining material ONLY, invalidating old approvals!
      draft.version += 1;
      // IMPORTANT: expiresAt is NEVER extended on revision (counted strictly from first draft).
      for (const other of draft.segments) {
        if (other.state !== 'declined') {
          other.state = 'pending';
          other.approvedVersion = null;
        }
      }
      const remaining = draft.segments.filter(s => s.state !== 'declined');
      draft.summary = remaining.length
        ? remaining.map(s => `${s.speakerName}${s.overlapWarning ? ' (crosstalk trimmed)' : ''}: “${s.text}”`).join(' · ')
        : 'No approved segments remain.';
    };
    if (decision === 'decline') {
      seg.state = 'declined';
      seg.approvedVersion = null;
      rebuildDraft();
    } else if (decision === 'crosstalk') {
      seg.overlapWarning = !seg.overlapWarning;
      if (seg.overlapWarning) {
        seg.state = 'declined';
        seg.approvedVersion = null;
      } else {
        seg.state = 'pending';
        seg.approvedVersion = null;
      }
      rebuildDraft();
    } else if (decision === 'trim') {
      const maxDur = Number(seg.durationSec) || 60;
      const rawStart = Number(startSec ?? seg.startSec ?? 0);
      const rawEnd = Number(endSec ?? seg.endSec ?? maxDur);
      if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) throw new Error('Trim bounds must be numbers.');
      const nextStart = Math.max(0, Math.min(maxDur - 1, Math.round(rawStart)));
      const nextEnd = Math.max(nextStart + 1, Math.min(maxDur, Math.round(rawEnd)));
      seg.startSec = nextStart;
      seg.endSec = nextEnd;
      rebuildDraft();
    } else if (decision === 'approve') {
      if (typeof text === 'string' && text.trim()) {
        seg.text = text.trim().slice(0, 500);
      }
      seg.state = 'approved';
      seg.approvedVersion = draft.version;
    } else {
      throw new Error('Invalid decision.');
    }
    await this.save();
    return draft;
  }

  async publishCurationDraft(draftId, actorId, { nowMs = Date.now() } = {}) {
    this.evaluateCurationDrafts(nowMs);
    const draft = (this.data.curationDrafts || []).find(d => d.id === draftId);
    if (!draft) throw new Error('Draft not found.');
    if (draft.status === 'expired') throw new Error('This draft has expired after 7 days.');
    if (draft.ownerId !== actorId) throw new Error('Only the draft owner can publish it.');
    const remaining = draft.segments.filter(s => s.state !== 'declined');
    if (!remaining.length) throw new Error('No approved material left to publish.');
    const unapproved = remaining.find(s => s.state !== 'approved' || s.approvedVersion !== draft.version);
    if (unapproved) throw new Error(`Waiting for ${unapproved.speakerName} to approve version ${draft.version}.`);
    draft.status = 'published';
    const mem = await this.addMemory({
      ownerId: actorId,
      scene: 'courtyard',
      audience: draft.audience,
      origin: 'Curated gathering',
      transcript: draft.summary,
      objects: [{
        id: 'gather-marker',
        kind: 'unknown',
        label: draft.title.slice(0, 32),
        quote: remaining[0].text.slice(0, 120),
        x: 245,
        y: 204,
        fixed: true,
        approximate: true,
      }],
    });
    await this.save();
    return { draft, memory: mem };
  }

  /**
   * Permission-scoped global search.
   * Never leaks hidden capsules, sealed capsule contents, withdrawn memories,
   * private clips, or unauthorized destinations / linked photo captions.
   */
  searchFor(viewerId, rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q || q.length > 120) return [];
    const view = this.snapshotFor(viewerId);
    const hits = [];

    for (const mem of view.memories) {
      const objNames = (mem.objects || []).map(o => o.label).join(' ');
      if (`${mem.transcript} ${mem.origin} ${mem.ownerName} ${mem.scene} ${objNames}`.toLowerCase().includes(q)) {
        hits.push({
          type: 'memory',
          id: mem.id,
          title: mem.objects?.[0]?.label || mem.origin,
          subtitle: `${mem.ownerName} · ${mem.scene}`,
          scene: mem.scene,
          tab: 'journal',
        });
      }
    }
    for (const story of view.stories) {
      const accText = story.accounts.map(a => `${a.ownerName} ${a.quote} ${a.place} ${a.dateLabel}`).join(' ');
      if (`${story.title} ${story.neutralQuestion} ${accText}`.toLowerCase().includes(q)) {
        hits.push({
          type: 'story',
          id: story.id,
          title: story.title,
          subtitle: `${story.accounts.length} accessible account${story.accounts.length === 1 ? '' : 's'}`,
          scene: null,
          tab: 'stories',
        });
      }
    }
    for (const cap of view.capsules) {
      // Only match contentText if viewer canOpen; NEVER search sealed/guardian-hidden contents!
      const searchable = `${cap.title} ${cap.ownerName} ${cap.milestone || ''} ${cap.canOpen ? (cap.contentText || '') : ''}`.toLowerCase();
      if (searchable.includes(q)) {
        hits.push({
          type: 'capsule',
          id: cap.id,
          title: cap.title,
          subtitle: `${cap.status === 'released' ? 'Released' : 'Sealed'} capsule · from ${cap.ownerName}`,
          scene: null,
          tab: 'capsules',
        });
      }
    }
    for (const d of view.discoveries) {
      if (`${d.claim} ${d.source} ${d.person} ${d.place} ${d.questionForRelative}`.toLowerCase().includes(q)) {
        hits.push({
          type: 'discovery',
          id: d.id,
          title: d.claim || d.rawText,
          subtitle: `${d.certainty}${d.source ? ` · Source: ${d.source}` : ''}`,
          scene: null,
          tab: 'guide',
        });
      }
    }
    for (const p of view.photos) {
      const searchable = `${p.caption} ${p.ownerName} ${p.linkedLabel || ''}`.toLowerCase();
      if (searchable.includes(q)) {
        hits.push({
          type: 'photo',
          id: p.id,
          title: p.caption || 'Family photo',
          subtitle: p.linkedLabel ? `Photo · linked to ${p.linkedLabel}` : `Photo by ${p.ownerName}`,
          scene: null,
          tab: 'journal',
        });
      }
    }
    return hits.slice(0, 12);
  }

  /**
   * Computes effective tree/object support across independent accessible sources:
   * - If Dadi's mango tree is withdrawn and Papa independently remembers an unnamed tree
   *   at the same spot, the tree stays (kind: 'unknown', label: 'Tree') and mangoes vanish.
   * - Derived entries pointing only to a withdrawn source (`derivedFromMemoryId`) are filtered out.
   */
  resolveEffectiveObjects(viewerId) {
    const view = this.snapshotFor(viewerId);
    const activeMemoryIds = new Set(view.memories.map(m => m.id));
    const independentObjects = view.objects.filter(obj => {
      const mem = view.memories.find(m => m.id === obj.memoryId);
      if (mem?.derivedFromMemoryId && !activeMemoryIds.has(mem.derivedFromMemoryId)) return false;
      return true;
    });
    const hasMango = independentObjects.some(o => o.kind === 'mango');
    const hasGenericTree = independentObjects.some(o => o.kind === 'unknown' && /tree/i.test(o.label));
    return {
      objects: independentObjects,
      hasMango,
      hasAnyTree: hasMango || hasGenericTree || independentObjects.some(o => o.kind === 'neem'),
    };
  }

  async addPlace({ ownerId, label, year = '', layout = 'courtyard', audience = 'family' }) {
    if (!isMember(ownerId)) throw new Error('Unknown creator.');
    const cleanLabel = String(label || '').trim().slice(0, 40);
    if (!cleanLabel) throw new Error('Enter a name for the new place.');
    const safeLayout = VALID_LAYOUTS.has(layout) ? layout : 'courtyard';
    const safeAudience = audience === 'private' ? 'private' : 'family';
    const place = {
      id: `place-${randomUUID().slice(0, 8)}`,
      ownerId,
      label: cleanLabel,
      year: String(year || '').trim().slice(0, 48),
      layout: safeLayout,
      audience: safeAudience,
      createdAt: new Date().toISOString(),
    };
    this.data.places = this.data.places || [];
    if (this.data.places.length >= 24) throw new Error('Maximum of 24 custom places reached.');
    this.data.places.push(place);
    await this.save();
    return place;
  }

  async deletePlace(placeId, actorId) {
    if (!isMember(actorId)) throw new Error('Unknown user.');
    this.data.places = this.data.places || [];
    const idx = this.data.places.findIndex(p => p.id === placeId);
    if (idx === -1) return null;
    const target = this.data.places[idx];
    if (target.ownerId !== actorId && MEMBER_MAP[actorId]?.role !== 'organizer') {
      throw new Error('Only the creator or family organizer can delete this place.');
    }
    const [removed] = this.data.places.splice(idx, 1);
    await this.save();
    return removed;
  }

  async addMemory({ ownerId, scene = 'courtyard', audience = 'family', origin = 'Voice memory', language = '', transcript, recordedTranscript = '', corrected = false, audioId = null, photoFileName = null, segments = [], derivedFromMemoryId = null, objects = [] }) {
    if (!isMember(ownerId)) throw new Error('Unknown storyteller.');
    const isCustomPlace = (this.data.places || []).some(p => p.id === scene);
    const safeScene = ['courtyard', 'station', 'lahore', 'kitchen', 'ghat', 'terrace', 'veranda', 'orchard'].includes(scene) || isCustomPlace ? scene : 'courtyard';
    const safeAudience = audience === 'private' || audience === 'family' || Array.isArray(audience)
      ? (Array.isArray(audience) ? audience.filter(isMember) : audience)
      : 'family';
    const id = `mem-${randomUUID().slice(0, 8)}`;
    const safeSegments = Array.isArray(segments)
      ? segments.slice(0, 40).filter(s => s && typeof s.text === 'string' && s.text.trim()).map(s => ({
        text: s.text.trim().slice(0, 300),
        startSec: Math.max(0, Number(s.startSec) || 0),
        endSec: Math.max(0, Number(s.endSec) || 0),
      }))
      : [];
    const safeObjects = Array.isArray(objects)
      ? objects.slice(0, 24).filter(obj => obj && typeof obj === 'object').map((obj, idx) => {
        const kind = VALID_OBJECT_KINDS.has(obj.kind) ? obj.kind : 'unknown';
        const sprite = sanitizeSprite(obj.customSprite);
        const rawX = Number(obj.x);
        const rawY = Number(obj.y);
        return {
          id: `${id}-${idx}`,
          kind,
          label: String(obj.label || kind).trim().slice(0, 60),
          color: typeof obj.color === 'string' ? obj.color.trim().slice(0, 20) : '',
          age: typeof obj.age === 'string' ? obj.age.trim().slice(0, 16) : '',
          relation: typeof obj.relation === 'string' ? obj.relation.trim().slice(0, 24) : '',
          target: typeof obj.target === 'string' ? obj.target.trim().slice(0, 48) : '',
          quote: typeof obj.quote === 'string' ? obj.quote.trim().slice(0, 240) : '',
          x: Number.isFinite(rawX) ? Math.max(0, Math.min(400, Math.round(rawX))) : 0,
          y: Number.isFinite(rawY) ? Math.max(0, Math.min(280, Math.round(rawY))) : 0,
          fixed: Boolean(obj.fixed),
          approximate: Boolean(obj.approximate),
          uncertain: Boolean(obj.uncertain),
          offMap: Boolean(obj.offMap),
          ...(sprite ? { customSprite: sprite } : {}),
          revealed: Boolean(obj.offMap),
        };
      })
      : [];
    const memory = {
      id,
      scene: safeScene,
      ownerId,
      audience: safeAudience,
      origin: String(origin || 'Voice memory').trim().slice(0, 80),
      language: String(language || '').trim().slice(0, 20),
      transcript: String(transcript || '').trim().slice(0, 4000),
      recordedTranscript: String(recordedTranscript || '').trim().slice(0, 4000),
      corrected: Boolean(corrected),
      audioId,
      photoUrl: photoFileName ? `/api/photo/${photoFileName}` : null,
      photoFileName,
      segments: safeSegments,
      derivedFromMemoryId: derivedFromMemoryId || null,
      withdrawn: false,
      createdAt: new Date().toISOString(),
      objects: safeObjects,
    };
    this.data.memories.push(memory);
    await this.save();
    return memory;
  }

  async revealObject(memoryId, objectId, viewerId) {
    const mem = this.data.memories.find(m => m.id === memoryId && !m.withdrawn);
    if (!mem || !canAccessAudience(mem.ownerId, mem.audience, viewerId)) return null;
    const obj = mem.objects.find(o => o.id === objectId);
    if (!obj) return null;
    if (!obj.revealed) {
      obj.revealed = true;
      obj.revealedAt = Date.now();
      await this.save();
    }
    return obj;
  }

  /**
   * Owner-only audience update. Even organizers CANNOT widen another person's audience.
   */
  async updateMemoryAudience(memoryId, actorId, audience) {
    const mem = this.data.memories.find(m => m.id === memoryId);
    if (!mem) throw new Error('Memory not found.');
    if (mem.ownerId !== actorId) {
      throw new Error('Only the storyteller can change who can see this memory.');
    }
    mem.audience = audience === 'private' || audience === 'family'
      ? audience
      : Array.isArray(audience) ? audience.filter(isMember) : 'private';
    await this.save();
    return mem;
  }

  async addMemoryVersion(memoryId, ownerId, { color, quote }) {
    if (!isMember(ownerId)) throw new Error('Unknown storyteller.');
    const mem = this.data.memories.find(m => m.id === memoryId && !m.withdrawn);
    if (!mem) throw new Error('Memory not found.');
    if (!canAccessAudience(mem.ownerId, mem.audience, ownerId)) {
      throw new Error('You do not have permission to add a version to this memory.');
    }
    const allowedColors = ['blue', 'green', 'red', 'brown', 'gold', 'purple'];
    const safeColor = allowedColors.includes(color) ? color : 'blue';
    const safeQuote = String(quote || '').trim().slice(0, 400);
    if (!safeQuote) throw new Error('Describe what you remember about this detail.');
    mem.versions = Array.isArray(mem.versions) ? mem.versions : [];
    if (!mem.versions.length) {
      mem.versions.push({
        id: `ver-${mem.id}-orig`,
        ownerId: mem.ownerId,
        ownerName: MEMBER_MAP[mem.ownerId]?.name || mem.ownerId,
        color: mem.objects?.[0]?.color || 'blue',
        quote: mem.transcript,
        audience: mem.audience,
        createdAt: mem.createdAt,
      });
    }
    const ver = {
      id: `ver-${randomUUID().slice(0, 8)}`,
      ownerId,
      ownerName: MEMBER_MAP[ownerId]?.name || ownerId,
      color: safeColor,
      quote: safeQuote,
      audience: 'family',
      createdAt: new Date().toISOString(),
    };
    mem.versions.push(ver);
    await this.save();
    return ver;
  }

  async withdrawMemory(memoryId, actorId) {
    const mem = this.data.memories.find(m => m.id === memoryId);
    if (!mem) throw new Error('Memory not found.');
    if (mem.ownerId !== actorId) {
      throw new Error('Only the storyteller can withdraw their memory.');
    }
    mem.withdrawn = true;
    await this.save();
    return mem;
  }

  async createCapsule({ ownerId, title, recipientIds, visibility = 'envelope', triggerType = 'milestone', milestone = 'Graduation', guardianId = null, releaseAt = null, timezone = 'Asia/Kolkata', recipientDob = '', targetAge = null, contentText = '', audioId = null }) {
    if (!isMember(ownerId)) throw new Error('Unknown creator.');
    const recipients = (Array.isArray(recipientIds) ? recipientIds : [recipientIds]).filter(isMember);
    if (!recipients.length) throw new Error('Select at least one recipient.');
    const cleanText = String(contentText ?? '').trim();
    if (!cleanText && !audioId) throw new Error('Add a message or voice note to seal.');
    let computedReleaseAt = releaseAt ? parseIsoDate(releaseAt, 'Enter a valid release date.') : null;
    if (triggerType === 'age') {
      if (!isValidCalendarDate(recipientDob)) {
        throw new Error('Add a valid recipient date of birth before scheduling an age capsule.');
      }
      const ageNum = Number(targetAge);
      if (!Number.isFinite(ageNum) || ageNum < 1 || ageNum > 120) {
        throw new Error('Enter a valid target age (1–120).');
      }
      const [y, m, d] = recipientDob.split('-').map(Number);
      computedReleaseAt = new Date(Date.UTC(y + Math.floor(ageNum), m - 1, d, 0, 0, 0)).toISOString();
    }
    const cap = {
      id: `cap-${randomUUID().slice(0, 8)}`,
      title: String(title || 'Time capsule').trim().slice(0, 120),
      ownerId,
      recipientIds: recipients,
      visibility: visibility === 'hidden' ? 'hidden' : 'envelope',
      triggerType: ['date', 'age', 'milestone'].includes(triggerType) ? triggerType : 'milestone',
      milestone: String(milestone || 'Life milestone').trim().slice(0, 80),
      guardianId: triggerType === 'milestone' && isMember(guardianId) ? guardianId : null,
      guardianConfirmedAt: null,
      guardianToken: randomBytes(12).toString('hex'),
      releaseAt: computedReleaseAt,
      timezone: String(timezone || 'Asia/Kolkata').slice(0, 48),
      recipientDob: triggerType === 'age' ? recipientDob : '',
      targetAge: triggerType === 'age' ? Math.floor(Number(targetAge)) : null,
      status: 'sealed',
      releasedAt: null,
      releaseReason: null,
      notificationCount: 0,
      contentText: cleanText.slice(0, 4000),
      audioId,
      version: 1,
      createdAt: new Date().toISOString(),
    };
    this.data.capsules.push(cap);
    await this.save();
    return cap;
  }

  async confirmCapsuleMilestone(capsuleId, guardianId, token) {
    const cap = this.data.capsules.find(c => c.id === capsuleId);
    if (!cap) throw new Error('Capsule not found.');
    if (cap.status === 'cancelled') throw new Error('This capsule was cancelled by its creator.');
    if (cap.guardianId !== guardianId) throw new Error('Only the named Memory Guardian can confirm this event.');
    if (token && cap.guardianToken !== token) throw new Error('This confirmation link is no longer valid.');
    if (cap.status === 'released') {
      return { capsule: cap, alreadyReleased: true };
    }
    cap.guardianConfirmedAt = new Date().toISOString();
    this._releaseCapsuleOnce(cap, 'guardian');
    await this.save();
    return { capsule: cap, alreadyReleased: false };
  }

  async modifyCapsule(capsuleId, actorId, { action, releaseAt, visibility }) {
    const cap = this.data.capsules.find(c => c.id === capsuleId);
    if (!cap) throw new Error('Capsule not found.');
    if (cap.ownerId !== actorId) throw new Error('Only the creator can modify or cancel this capsule.');
    if (cap.status === 'released') throw new Error('A released capsule cannot be modified.');
    if (action === 'cancel') {
      cap.status = 'cancelled';
      cap.guardianToken = randomBytes(12).toString('hex'); // Invalidate old link
    } else {
      if (releaseAt !== undefined) cap.releaseAt = releaseAt ? parseIsoDate(releaseAt, 'Enter a valid release date.') : null;
      if (visibility === 'hidden' || visibility === 'envelope') cap.visibility = visibility;
      cap.version = (cap.version || 1) + 1;
      cap.guardianToken = randomBytes(12).toString('hex'); // Invalidate old confirmation link
    }
    await this.save();
    return cap;
  }

  async addStoryAccount(storyId, { ownerId, audience = 'family', quote, place = '', dateLabel = '', language = 'en', audioId = null }) {
    const story = this.data.stories.find(s => s.id === storyId);
    if (!story) throw new Error('Story not found.');
    if (story.memoryIds) throw new Error('Add a new memory or invitation reply instead of an account on a linked investigation.');
    if (!isMember(ownerId)) throw new Error('Unknown speaker.');
    const cleanQuote = String(quote || '').trim().slice(0, 1000);
    if (!cleanQuote && !audioId) throw new Error('Add a recollection or audio clip.');
    const account = {
      id: `acc-${randomUUID().slice(0, 8)}`,
      ownerId,
      audience: audience === 'private' || audience === 'family' ? audience : Array.isArray(audience) ? audience.filter(isMember) : 'family',
      language: String(language || 'en').trim().slice(0, 20),
      quote: cleanQuote,
      translation: '',
      dateLabel: String(dateLabel || '').trim().slice(0, 40),
      place: String(place || '').trim().slice(0, 60),
      kind: 'recollection',
      audioId,
      endorsements: [],
      disputes: [],
      createdAt: new Date().toISOString(),
    };
    story.accounts.push(account);
    story.reopenEvidenceCount = (story.reopenEvidenceCount || 0) + 1;
    await this.save();
    return account;
  }

  async createInvestigation(viewerId, title, memoryIds) {
    if (!isMember(viewerId)) throw new Error('Unknown family member.');
    const name = String(title || '').trim().slice(0, 100);
    const ids = Array.isArray(memoryIds) ? [...new Set(memoryIds)] : [];
    if (!name || ids.length < 2 || ids.length > 6 || ids.some(id => typeof id !== 'string')) {
      throw new Error('Choose a title and between two and six different memories.');
    }
    const available = new Set(this.snapshotFor(viewerId).memories.filter(m => m.transcript?.trim()).map(m => m.id));
    if (ids.some(id => !available.has(id))) throw new Error('One of these memories is unavailable.');
    const story = { id: `story-${randomUUID()}`, title: name, neutralQuestion: 'What else do you remember about this?', status: 'open', proposedLink: '', theoryState: 'proposed', votes: {}, accounts: [], memoryIds: ids, createdBy: viewerId };
    this.data.stories.push(story);
    await this.save();
    return story.id;
  }

  async saveSeparateStory({ ownerId, quote, place = '', dateLabel = '', sourceStoryTitle = '' }) {
    if (!isMember(ownerId)) throw new Error('Unknown speaker.');
    const text = String(quote || '').trim().slice(0, 1000);
    if (!text) throw new Error('Write a recollection first.');
    const snippet = text.split(/[.?!]/)[0].trim().slice(0, 56) || 'Separate recollection';
    const story = {
      id: `story-${randomUUID().slice(0, 8)}`,
      title: snippet,
      neutralQuestion: sourceStoryTitle
        ? `Saved separately from “${sourceStoryTitle}” — what else do you remember about this?`
        : 'What else do you remember about this?',
      status: 'open',
      proposedLink: '',
      theoryState: 'proposed',
      votes: {},
      accounts: [{
        id: `acc-${randomUUID().slice(0, 8)}`,
        ownerId,
        audience: 'family',
        language: 'en',
        quote: text,
        translation: '',
        dateLabel: String(dateLabel || '').trim().slice(0, 40),
        place: String(place || '').trim().slice(0, 60),
        kind: 'recollection',
        audioId: null,
        endorsements: [],
        disputes: [],
        createdAt: new Date().toISOString(),
      }],
    };
    this.data.stories.push(story);
    await this.save();
    return story;
  }

  isInvestigationRejected(storyId, fingerprint) {
    const story = this.data.stories.find(s => s.id === storyId && s.memoryIds);
    return Boolean(story && story.theoryState === 'rejected' && story.rejectedFingerprint === fingerprint);
  }

  async saveInvestigationFinding(storyId, viewerId, fingerprint, comparison, neutralQuestion) {
    const story = this.data.stories.find(s => s.id === storyId && s.memoryIds);
    const visible = this.snapshotFor(viewerId).stories.find(s => s.id === storyId);
    if (!story || !visible || evidenceFingerprint(visible.accounts) !== fingerprint) {
      throw new Error('The source memories changed or are no longer accessible. Compare them again.');
    }
    if (story.theoryState === 'rejected' && story.rejectedFingerprint === fingerprint) {
      throw new Error('This theory was rejected on the same evidence. Add fresh evidence before reopening it.');
    }
    const finding = String(comparison || '').trim().slice(0, 1500);
    if (!finding) throw new Error('The historian returned an empty comparison.');
    story.finding = { fingerprint, comparison: finding, neutralQuestion: String(neutralQuestion || '').trim().slice(0, 300), createdAt: new Date().toISOString() };
    story.votes = {};
    story.theoryState = 'proposed';
    story.rejectedFingerprint = null;
    await this.save();
  }

  async voteStoryTheory(storyId, memberId, vote) {
    if (!isMember(memberId)) throw new Error('Unknown family member.');
    const story = this.data.stories.find(s => s.id === storyId);
    if (!story) throw new Error('Story not found.');
    const visible = this.snapshotFor(memberId).stories.find(s => s.id === storyId);
    if (!visible || (story.memoryIds && !visible.proposedLink)) throw new Error('Compare the accessible memories before reviewing this finding.');
    if (!['endorse', 'dispute', 'open'].includes(vote)) throw new Error('Invalid vote.');
    story.votes = story.votes || {};
    story.votes[memberId] = vote;
    const values = Object.values(story.votes);
    if (values.includes('dispute')) {
      story.theoryState = 'rejected';
      story.rejectedFingerprint = evidenceFingerprint(visible.accounts);
    } else if (values.includes('endorse')) {
      story.theoryState = 'endorsed';
      story.rejectedFingerprint = null;
    } else {
      story.theoryState = 'proposed';
    }
    await this.save();
    return story;
  }

  getInvitationByToken(token) {
    const inv = this.data.invitations.find(i => i.token === token);
    if (!inv) return null;
    // Strictly keep the rest of the museum private: return ONLY the question & sender name!
    return {
      id: inv.id,
      token: inv.token,
      ownerName: MEMBER_MAP[inv.ownerId]?.name || inv.ownerId,
      question: inv.question,
      context: inv.context,
      audienceOptions: [
        { id: 'private', label: `Only me & ${MEMBER_MAP[inv.ownerId]?.name || inv.ownerId}` },
        { id: 'family', label: 'Family circle (excluding other guests)' },
      ],
      replyCount: inv.replies.length,
    };
  }

  async createInvitation({ ownerId, question, context = '', storyId = null }) {
    if (!isMember(ownerId)) throw new Error('Unknown sender.');
    const cleanQuestion = String(question || '').trim().slice(0, 300);
    if (!cleanQuestion) throw new Error('Write a question for your relative first.');
    if (storyId && !this.snapshotFor(ownerId).stories.some(story => story.id === storyId && story.linkedMemories)) throw new Error('Investigation not found.');
    const inv = {
      id: `inv-${randomUUID().slice(0, 8)}`,
      token: randomBytes(6).toString('hex'),
      ownerId,
      storyId,
      question: cleanQuestion,
      context: String(context || '').trim().slice(0, 300),
      allowedReplyViewers: [ownerId],
      replies: [],
      createdAt: new Date().toISOString(),
    };
    this.data.invitations.push(inv);
    await this.save();
    return inv;
  }

  /**
   * Strict intersection of memories accessible to ALL listed gathering participants.
   * Ensures an AI bonfire guide never leaks private or family-only content when a guest is listening.
   */
  groupSafeMemories(participantIds) {
    const valid = [...new Set((Array.isArray(participantIds) ? participantIds : []).filter(isMember))];
    if (!valid.length) return [];
    return this.data.memories
      .filter(m => !m.withdrawn && valid.every(pid => canAccessAudience(m.ownerId, m.audience, pid)))
      .map(m => ({
        id: m.id,
        ownerId: m.ownerId,
        ownerName: MEMBER_MAP[m.ownerId]?.name || m.ownerId,
        scene: m.scene,
        transcript: m.transcript,
      }));
  }

  async addInvitationReply(token, { speakerName, text, audience = 'family', audioId = null, scene = 'lahore' }) {
    const inv = this.data.invitations.find(i => i.token === token);
    if (!inv) throw new Error('Invitation not found.');
    const cleanText = String(text || '').trim().slice(0, 2000);
    if (!cleanText && !audioId) throw new Error('Write a reply or record a voice answer.');
    const replyAudience = audience === 'private' ? ['guest', inv.ownerId] : 'family';
    const receiptToken = randomBytes(12).toString('hex');
    const reply = {
      id: `rep-${randomUUID().slice(0, 8)}`,
      ownerId: 'guest',
      speakerName: String(speakerName || 'Invited relative').trim().slice(0, 60),
      audience: replyAudience,
      text: cleanText,
      audioId,
      receiptToken,
      withdrawn: false,
      createdAt: new Date().toISOString(),
    };
    inv.replies.push(reply);
    await this.save();
    return reply;
  }

  getReplyByReceipt(token, replyId, receipt) {
    if (!receipt || typeof receipt !== 'string' || receipt.length < 16) return null;
    const inv = this.data.invitations.find(i => i.token === token);
    if (!inv) return null;
    const reply = inv.replies.find(r => r.id === replyId && r.receiptToken && tokensEqual(r.receiptToken, receipt));
    if (!reply) return null;
    return {
      id: reply.id,
      question: inv.question,
      ownerName: MEMBER_MAP[inv.ownerId]?.name || inv.ownerId,
      speakerName: reply.speakerName,
      text: reply.withdrawn ? '' : reply.text,
      hasAudio: Boolean(reply.audioId && !reply.withdrawn),
      audience: reply.audience === 'family' ? 'Family circle (excluding other guests)' : `Only you & ${MEMBER_MAP[inv.ownerId]?.name || inv.ownerId}`,
      withdrawn: Boolean(reply.withdrawn),
      withdrawnAt: reply.withdrawnAt || null,
      createdAt: reply.createdAt,
    };
  }

  async withdrawReplyByReceipt(token, replyId, receipt) {
    if (!receipt || typeof receipt !== 'string' || receipt.length < 16) return null;
    const inv = this.data.invitations.find(i => i.token === token);
    if (!inv) return null;
    const reply = inv.replies.find(r => r.id === replyId && r.receiptToken && tokensEqual(r.receiptToken, receipt));
    if (!reply) return null;
    if (!reply.withdrawn) {
      const prevAudioId = reply.audioId;
      reply.withdrawn = true;
      reply.withdrawnAt = new Date().toISOString();
      reply.audioId = null;
      reply.text = '';
      await this.save();
      if (prevAudioId && !this._isAudioReferenced(prevAudioId)) {
        await this.deleteMedia('audio', prevAudioId);
      }
    }
    return { id: reply.id, withdrawn: true, withdrawnAt: reply.withdrawnAt };
  }
}

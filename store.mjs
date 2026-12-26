import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const dataDir = process.env.VIRASAT_DATA_DIR || join(rootDir, 'data');
const storeFile = join(dataDir, 'store.json');
const audioDir = join(dataDir, 'audio');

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
  };
}

export class VirasatStore {
  constructor() {
    this.data = defaultSeed();
    this.initialized = false;
  }

  async init() {
    await mkdir(audioDir, { recursive: true });
    if (existsSync(storeFile)) {
      try {
        const raw = await readFile(storeFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.memories)) {
          this.data = parsed;
        }
      } catch {
        // Keep fresh seed if corrupted.
      }
    } else {
      await this.save();
    }
    this.initialized = true;
    this.evaluateCapsules();
  }

  async save() {
    await mkdir(dataDir, { recursive: true });
    await writeFile(storeFile, JSON.stringify(this.data, null, 2), 'utf8');
  }

  async saveAudio(base64OrBuffer, mimeType = 'audio/wav') {
    const buffer = Buffer.isBuffer(base64OrBuffer)
      ? base64OrBuffer
      : Buffer.from(String(base64OrBuffer).replace(/^data:[^;]+;base64,/, ''), 'base64');
    if (!buffer.length || buffer.length > 5_000_000) throw new Error('Audio clip must be under 5 MB.');
    const ext = mimeType.includes('webm') ? 'webm' : mimeType.includes('mpeg') ? 'mp3' : 'wav';
    const id = `${randomUUID()}.${ext}`;
    await mkdir(audioDir, { recursive: true });
    await writeFile(join(audioDir, id), buffer);
    return id;
  }

  async readAudio(audioId) {
    if (!/^[a-f0-9-]+\.(wav|webm|mp3)$/i.test(audioId || '')) return null;
    const path = join(audioDir, audioId);
    if (!existsSync(path)) return null;
    const buffer = await readFile(path);
    const mime = audioId.endsWith('.webm') ? 'audio/webm' : audioId.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav';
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
      const rep = inv.replies.find(r => r.audioId === audioId);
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
      }));

    // Build scene objects and determine reachable destinations solely from accessible memories.
    const visibleObjects = [];
    const destinationSet = new Set(['courtyard', 'station']);
    for (const m of visibleMemories) {
      if (m.scene === 'lahore') destinationSet.add('lahore');
      for (const obj of m.objects || []) {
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
          canEditAudience: m.canEditAudience,
          canWithdraw: m.canWithdraw,
        });
      }
    }

    // Stories with strictly filtered accounts
    const visibleStories = this.data.stories.map(s => {
      const accounts = s.accounts
        .filter(a => canAccessAudience(a.ownerId, a.audience, viewerId))
        .map(a => ({
          ...a,
          ownerName: MEMBER_MAP[a.ownerId]?.name || a.ownerId,
          canEditAudience: a.ownerId === viewerId,
          audioUrl: a.audioId ? `/api/audio/${a.audioId}?as=${viewerId}` : null,
        }));
      return {
        id: s.id,
        title: s.title,
        neutralQuestion: s.neutralQuestion,
        status: s.status,
        proposedLink: accounts.length >= 2 ? s.proposedLink : '',
        theoryState: s.theoryState,
        rejectionReason: s.rejectionReason,
        accounts,
        myVote: s.votes?.[viewerId] || 'open',
        voteCounts: Object.values(s.votes || {}).reduce((acc, v) => {
          acc[v] = (acc[v] || 0) + 1;
          return acc;
        }, { endorse: 0, dispute: 0, open: 0 }),
      };
    });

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
          .filter(r => canAccessAudience(r.ownerId, r.audience, viewerId))
          .map(r => ({
            ...r,
            ownerName: MEMBER_MAP[r.ownerId]?.name || r.ownerId,
            audioUrl: r.audioId ? `/api/audio/${r.audioId}?as=${viewerId}` : null,
          })),
      }));

    const destinations = [
      { id: 'courtyard', label: 'Ancestral Home · Courtyard', year: 'Home' },
      { id: 'station', label: 'Neighbourhood Station', year: 'Present' },
    ];
    if (destinationSet.has('lahore')) {
      destinations.push({
        id: 'lahore',
        label: 'Lahore · Fabric Shop',
        year: 'Year unknown · imagined layout',
        fromCount: visibleMemories.filter(m => m.scene === 'lahore').length,
      });
    }

    return {
      viewer: MEMBER_MAP[viewerId],
      members: MEMBERS,
      memories: visibleMemories,
      objects: visibleObjects,
      stories: visibleStories,
      capsules: visibleCapsules,
      invitations: visibleInvitations,
      destinations,
    };
  }

  async addMemory({ ownerId, scene = 'courtyard', audience = 'family', origin = 'Voice memory', language = '', transcript, recordedTranscript = '', corrected = false, audioId = null, objects = [] }) {
    if (!isMember(ownerId)) throw new Error('Unknown storyteller.');
    const safeScene = ['courtyard', 'station', 'lahore'].includes(scene) ? scene : 'courtyard';
    const safeAudience = audience === 'private' || audience === 'family' || Array.isArray(audience)
      ? (Array.isArray(audience) ? audience.filter(isMember) : audience)
      : 'family';
    const id = `mem-${randomUUID().slice(0, 8)}`;
    const memory = {
      id,
      scene: safeScene,
      ownerId,
      audience: safeAudience,
      origin,
      language,
      transcript: String(transcript || '').trim().slice(0, 4000),
      recordedTranscript: String(recordedTranscript || '').trim().slice(0, 4000),
      corrected: Boolean(corrected),
      audioId,
      withdrawn: false,
      createdAt: new Date().toISOString(),
      objects: objects.map((obj, idx) => ({
        ...obj,
        id: `${id}-${idx}`,
        revealed: Boolean(obj.offMap),
      })),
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

  async createCapsule({ ownerId, title, recipientIds, visibility = 'envelope', triggerType = 'milestone', milestone = 'Graduation', guardianId = null, releaseAt = null, contentText = '', audioId = null }) {
    if (!isMember(ownerId)) throw new Error('Unknown creator.');
    const recipients = (Array.isArray(recipientIds) ? recipientIds : [recipientIds]).filter(isMember);
    if (!recipients.length) throw new Error('Select at least one recipient.');
    if (!contentText.trim() && !audioId) throw new Error('Add a message or voice note to seal.');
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
      releaseAt: releaseAt ? new Date(releaseAt).toISOString() : null,
      timezone: 'Asia/Kolkata',
      status: 'sealed',
      releasedAt: null,
      releaseReason: null,
      notificationCount: 0,
      contentText: String(contentText || '').trim().slice(0, 4000),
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
      if (releaseAt !== undefined) cap.releaseAt = releaseAt ? new Date(releaseAt).toISOString() : null;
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
    if (!isMember(ownerId)) throw new Error('Unknown speaker.');
    const account = {
      id: `acc-${randomUUID().slice(0, 8)}`,
      ownerId,
      audience: audience === 'private' || audience === 'family' ? audience : Array.isArray(audience) ? audience.filter(isMember) : 'family',
      language,
      quote: String(quote || '').trim().slice(0, 1000),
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

  async voteStoryTheory(storyId, memberId, vote) {
    const story = this.data.stories.find(s => s.id === storyId);
    if (!story) throw new Error('Story not found.');
    if (!['endorse', 'dispute', 'open'].includes(vote)) throw new Error('Invalid vote.');
    story.votes = story.votes || {};
    story.votes[memberId] = vote;
    const values = Object.values(story.votes);
    if (values.includes('dispute')) story.theoryState = 'rejected';
    else if (values.includes('endorse')) story.theoryState = 'endorsed';
    else story.theoryState = 'proposed';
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

  async createInvitation({ ownerId, question, context = '' }) {
    if (!isMember(ownerId)) throw new Error('Unknown sender.');
    const inv = {
      id: `inv-${randomUUID().slice(0, 8)}`,
      token: randomBytes(6).toString('hex'),
      ownerId,
      question: String(question || '').trim().slice(0, 300),
      context: String(context || '').trim().slice(0, 300),
      allowedReplyViewers: [ownerId],
      replies: [],
      createdAt: new Date().toISOString(),
    };
    this.data.invitations.push(inv);
    await this.save();
    return inv;
  }

  async addInvitationReply(token, { speakerName, text, audience = 'family', audioId = null, scene = 'lahore' }) {
    const inv = this.data.invitations.find(i => i.token === token);
    if (!inv) throw new Error('Invitation not found.');
    const replyAudience = audience === 'private' ? ['guest', inv.ownerId] : 'family';
    const reply = {
      id: `rep-${randomUUID().slice(0, 8)}`,
      ownerId: 'guest',
      speakerName: String(speakerName || 'Invited relative').trim().slice(0, 60),
      audience: replyAudience,
      text: String(text || '').trim().slice(0, 2000),
      audioId,
      createdAt: new Date().toISOString(),
    };
    inv.replies.push(reply);
    // Also add as an unverified recollection marker in the referenced scene (if shared)
    await this.save();
    return reply;
  }
}

// Firestore data access for NightOps.
//
// Layout (since the data model split):
//   venues/{venueId}                                   venue profile, users, artist/staff pools, zones
//   venues/{venueId}/events/{eventId}                  event meta, config, zones, assignments, portalTokens
//   venues/{venueId}/events/{eventId}/guests/{guestId} one document per guest-list entry
//   venues/{venueId}/events/{eventId}/checkins/{guestId} one document per check-in (id = guest id)
//   portalTokens/{token}                               random artist portal token -> venue/event/artist
//
// Every write touches only the fields that changed, so two devices working on the same
// event (door + manager, two door devices, artist portal) no longer overwrite each other.

import {
    collection, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, runTransaction,
    deleteField, FieldPath, query, where,
} from 'firebase/firestore';
import { db } from './firebase';
import {
    Artist, Assignments, CheckInDoc, EventConfig, EventMeta, Guest, GuestDoc,
    LegacyEventMeta, PortalTokenDoc, Staff, VenueProfile, VenueZone,
} from './types';

// Removes undefined values (Firestore rejects them).
export const cleanData = <T,>(data: T): T => JSON.parse(JSON.stringify(data));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// --- References ---
export const venueRef = (venueId: string) => doc(db, 'venues', venueId);
export const eventsCol = (venueId: string) => collection(db, 'venues', venueId, 'events');
export const eventRef = (venueId: string, eventId: string) => doc(db, 'venues', venueId, 'events', eventId);
export const guestsCol = (venueId: string, eventId: string) => collection(db, 'venues', venueId, 'events', eventId, 'guests');
export const checkinsCol = (venueId: string, eventId: string) => collection(db, 'venues', venueId, 'events', eventId, 'checkins');
export const portalTokenRef = (token: string) => doc(db, 'portalTokens', token);

// --- Tokens ---
// 128 bits from the browser CSPRNG, base64url encoded (22 chars). Not guessable, unlike the old
// ?portal=true&e=<eventId>&a=<artistId> links.
export const generateToken = (): string => {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const portalUrl = (token: string) => `${window.location.origin}/?portal=${encodeURIComponent(token)}`;

// --- Venue ---
// Strips runtime-only fields so a venue write never touches events.
export const venueForWrite = (venue: VenueProfile) => {
    const { events: _events, legacyEvents: _legacy, ...rest } = venue as VenueProfile & { legacyEvents?: unknown };
    return cleanData(rest);
};

export const saveVenue = (venue: VenueProfile, merge = true) =>
    setDoc(venueRef(venue.id), venueForWrite(venue), { merge });

// Applies a per-item diff (by id) of an artist/staff pool inside a transaction, so concurrent edits
// to different artists (e.g. artist portal tech rider vs. manager changing a guest-list allowance) both survive.
const patchPool = async <T extends { id: number }>(venueId: string, field: 'artists' | 'staff', prev: T[], next: T[]) => {
    const prevById = new Map(prev.map(x => [x.id, x]));
    const nextById = new Map(next.map(x => [x.id, x]));
    const changed = next.filter(x => !same(prevById.get(x.id), x));
    const removed = prev.filter(x => !nextById.has(x.id)).map(x => x.id);
    if (changed.length === 0 && removed.length === 0) return;

    await runTransaction(db, async tx => {
        const snap = await tx.get(venueRef(venueId));
        const remote: T[] = (snap.data()?.[field] as T[]) || [];
        let merged = remote.filter(x => !removed.includes(x.id));
        for (const item of changed) {
            const idx = merged.findIndex(x => x.id === item.id);
            if (idx >= 0) merged = merged.map((x, i) => (i === idx ? item : x));
            else merged = [...merged, item];
        }
        tx.update(venueRef(venueId), { [field]: cleanData(merged) });
    });
};

export const patchArtists = (venueId: string, prev: Artist[], next: Artist[]) => patchPool(venueId, 'artists', prev, next);
export const patchStaff = (venueId: string, prev: Staff[], next: Staff[]) => patchPool(venueId, 'staff', prev, next);

// --- Events ---
export const createEvent = (venueId: string, event: EventMeta) =>
    setDoc(eventRef(venueId, event.id), cleanData(event));

// Used by the event edit dialog. Writes only the fields that dialog edits, so assignments,
// portal tokens, guests and check-ins changed meanwhile on other devices are kept.
export const updateEvent = (venueId: string, event: EventMeta) =>
    updateDoc(eventRef(venueId, event.id), cleanData({
        name: event.name,
        date: event.date,
        status: event.status,
        config: event.config,
        zones: event.zones,
        ...(event.imageUrl !== undefined ? { imageUrl: event.imageUrl } : {}),
    }));

export const deleteEvent = async (venueId: string, eventId: string) => {
    const [guests, checkins, evSnap] = await Promise.all([
        getDocs(guestsCol(venueId, eventId)),
        getDocs(checkinsCol(venueId, eventId)),
        getDoc(eventRef(venueId, eventId)),
    ]);
    const tokens = Object.values((evSnap.data() as EventMeta | undefined)?.portalTokens || {});
    const refs = [
        ...guests.docs.map(d => d.ref),
        ...checkins.docs.map(d => d.ref),
        ...tokens.map(t => portalTokenRef(t)),
        eventRef(venueId, eventId),
    ];
    // Firestore batches are capped at 500 operations.
    for (let i = 0; i < refs.length; i += 450) {
        const batch = writeBatch(db);
        refs.slice(i, i + 450).forEach(r => batch.delete(r));
        await batch.commit();
    }
};

export interface EventSessionFields {
    assignments: Assignments;
    eventConfig: EventConfig;
    zones: VenueZone[];
}

// Writes only what changed. Assignments are written per slot (field path), so two managers
// assigning different slots at the same time do not overwrite each other.
export const patchEventSession = async (venueId: string, eventId: string, prev: EventSessionFields, next: EventSessionFields) => {
    const updates: unknown[] = [];
    (['artists', 'staff'] as const).forEach(kind => {
        const a = prev.assignments[kind] || {};
        const b = next.assignments[kind] || {};
        new Set([...Object.keys(a), ...Object.keys(b)]).forEach(slot => {
            if (a[slot] === b[slot]) return;
            updates.push(new FieldPath('assignments', kind, slot), b[slot] === undefined ? deleteField() : b[slot]);
        });
    });
    if (!same(prev.eventConfig, next.eventConfig)) {
        updates.push(new FieldPath('config'), cleanData(next.eventConfig));
        // Keep the denormalised list fields in sync with the config.
        updates.push(new FieldPath('name'), next.eventConfig.name, new FieldPath('date'), next.eventConfig.date);
    }
    if (!same(prev.zones, next.zones)) updates.push(new FieldPath('zones'), cleanData(next.zones));
    if (updates.length === 0) return;
    const [first, firstVal, ...rest] = updates as [FieldPath, unknown, ...unknown[]];
    await updateDoc(eventRef(venueId, eventId), first, firstVal, ...rest);
};

// --- Guests & check-ins ---
export const addGuest = async (venueId: string, eventId: string, artistId: number, name: string, portalToken?: string) => {
    const ref = doc(guestsCol(venueId, eventId)); // random auto-id
    const data: GuestDoc = { name, artistId, createdAt: new Date().toISOString() };
    if (portalToken) data.portalToken = portalToken;
    await setDoc(ref, data);
    return ref.id;
};

export const removeGuest = async (venueId: string, eventId: string, guestId: string) => {
    const batch = writeBatch(db);
    batch.delete(doc(guestsCol(venueId, eventId), guestId));
    batch.delete(doc(checkinsCol(venueId, eventId), guestId));
    await batch.commit();
};

// Idempotent: the check-in document id is the guest id. Works offline (queued by the local cache).
export const checkInGuest = (venueId: string, eventId: string, guestId: string, by: string) => {
    const data: CheckInDoc = { at: new Date().toISOString(), by };
    return setDoc(doc(checkinsCol(venueId, eventId), guestId), data);
};

export const buildGuestLists = (
    guests: { id: string; data: GuestDoc }[],
    checkins: Record<string, CheckInDoc>,
): Record<number, Guest[]> => {
    const lists: Record<number, Guest[]> = {};
    [...guests]
        .sort((a, b) => (a.data.createdAt || '').localeCompare(b.data.createdAt || ''))
        .forEach(({ id, data }) => {
            const ci = checkins[id];
            const g: Guest = { id, name: data.name, checkedIn: !!ci };
            if (ci) { g.checkedInAt = ci.at; g.checkedInBy = ci.by; }
            (lists[data.artistId] ||= []).push(g);
        });
    return lists;
};

export const guestsQuery = (venueId: string, eventId: string, artistId?: number) =>
    artistId === undefined
        ? guestsCol(venueId, eventId)
        : query(guestsCol(venueId, eventId), where('artistId', '==', artistId));

// --- Artist portal tokens ---
// Returns the existing token for this artist/event, or creates one.
export const ensurePortalToken = async (venueId: string, eventId: string, artistId: number): Promise<string> => {
    const snap = await getDoc(eventRef(venueId, eventId));
    const existing = (snap.data() as EventMeta | undefined)?.portalTokens?.[String(artistId)];
    if (existing) return existing;

    const token = generateToken();
    const tokenDoc: PortalTokenDoc = { venueId, eventId, artistId, createdAt: new Date().toISOString() };
    const batch = writeBatch(db);
    batch.set(portalTokenRef(token), tokenDoc);
    batch.update(eventRef(venueId, eventId), new FieldPath('portalTokens', String(artistId)), token);
    await batch.commit();
    return token;
};

// Invalidates the current link for an artist (e.g. link was forwarded to the wrong person).
export const revokePortalToken = async (venueId: string, eventId: string, artistId: number, token: string) => {
    const batch = writeBatch(db);
    batch.delete(portalTokenRef(token));
    batch.update(eventRef(venueId, eventId), new FieldPath('portalTokens', String(artistId)), deleteField());
    await batch.commit();
};

export const resolvePortalToken = async (token: string): Promise<PortalTokenDoc | null> => {
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
    const snap = await getDoc(portalTokenRef(token));
    return snap.exists() ? (snap.data() as PortalTokenDoc) : null;
};

// --- Migration from the embedded model ---
const legacyCreatedAt = (guestId: string) => {
    const ms = Number(guestId.replace(/^G-/, ''));
    const d = new Date(Number.isFinite(ms) && ms > 0 && ms < 8.64e15 ? ms : 0);
    return d.toISOString();
};

// Moves events (and their guest lists / check-ins) out of the venue document into subcollections.
// Idempotent and safe to run from several clients: an event that already exists as its own
// document is never overwritten. Old guessable portal links are not carried over.
export const migrateLegacyEvents = async (venueId: string, legacyEvents: LegacyEventMeta[]) => {
    for (const legacy of legacyEvents) {
        const ref = eventRef(venueId, legacy.id);
        if ((await getDoc(ref)).exists()) continue;

        const { guestLists, ...event } = legacy;
        const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
        ops.push(b => b.set(ref, cleanData({ ...event, portalTokens: {} })));
        Object.entries(guestLists || {}).forEach(([artistId, list]) => {
            (list || []).forEach((g, i) => {
                const guestId = g.id || `G-MIG-${artistId}-${i}`;
                const guestDoc: GuestDoc = {
                    name: g.name,
                    artistId: Number(artistId),
                    // Preserve original order; old ids are G-<timestamp>.
                    createdAt: legacyCreatedAt(guestId),
                };
                ops.push(b => b.set(doc(guestsCol(venueId, legacy.id), guestId), guestDoc));
                if (g.checkedIn) {
                    const ci: CheckInDoc = { at: '', by: 'MIGRATED' };
                    ops.push(b => b.set(doc(checkinsCol(venueId, legacy.id), guestId), ci));
                }
            });
        });
        for (let i = 0; i < ops.length; i += 450) {
            const batch = writeBatch(db);
            ops.slice(i, i + 450).forEach(op => op(batch));
            await batch.commit();
        }
    }
    await updateDoc(venueRef(venueId), { events: deleteField() });
};

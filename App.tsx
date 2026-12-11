import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { ViewState, AppData, VenueProfile, EventMeta, VenueUser, VenueZone, GuestDoc, CheckInDoc, LegacyEventMeta, PortalTokenDoc } from './types';
import { Button, Modal } from './components/Shared';
import { Dashboard } from './components/Dashboard';
import { Mission } from './components/Mission';
import { Door } from './components/Door';
import { ArtistPortal } from './components/ArtistPortal';
import { HostAdmin } from './components/HostAdmin';
import { EventSelection } from './components/EventSelection';
import { Login } from './components/Login';
import { LayoutDashboard, CalendarRange, Settings as SettingsIcon, DoorClosed, Globe, ChevronRight, LogOut, ArrowRight, Database, XCircle } from 'lucide-react';

// FIREBASE IMPORTS
import { db } from './firebase';
import { collection, collectionGroup, onSnapshot, doc, getDoc, writeBatch } from 'firebase/firestore';
import * as store from './store';
import { cleanData } from './store';

const INITIAL_VENUES_SEED: VenueProfile[] = [
    { 
        id: 'V-001', 
        name: 'OBSIDIAN_CLUB', 
        type: 'CLUB', 
        capacity: 1200, 
        location: 'BERLIN',
        defaultSlotDuration: 90, 
        defaultShiftLength: 8,   
        imageUrl: 'https://images.unsplash.com/photo-1574391884720-bbc3740c59d1?q=80&w=2070&auto=format&fit=crop',
        ticketConfig: { primaryColor: '#0f172a', secondaryColor: '#0ea5e9', textColor: '#ffffff', logoText: 'OBSIDIAN' },
        users: [{ id: 'U-1', name: 'MARCUS V.', username: 'marcus', password: 'password', role: 'ADMIN', venueId: 'V-001' }],
        artists: [{ id: 101, name: 'RESIDENT_DJ', genre: 'HOUSE', wage: 500, glAllowance: 5, guests: [], techRider: [], submitted: false, imageUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?q=80&w=1974&auto=format&fit=crop' }],
        staff: [],
        zones: [
              { id: 1, name: 'MAIN_FLOOR', capacity: 1000, active: true, start: '23:00', end: '06:00', type: 'FLOOR' },
              { id: 2, name: 'MAIN_BAR', minStaff: 3, active: true, start: '22:00', end: '07:00', type: 'BAR' }
        ],
        events: [
            { 
                id: 'E-001', 
                name: 'TECHNO BUNKER', 
                date: '2023-11-24', 
                status: 'DRAFT',
                imageUrl: 'https://images.unsplash.com/photo-1545128485-c400e7702796?q=80&w=2070&auto=format&fit=crop',
                assignments: { artists: {}, staff: {} },
                zones: [
                    { id: 1, name: 'MAIN_FLOOR', capacity: 1000, active: true, start: '23:00', end: '06:00', type: 'FLOOR', schedule: { '2023-11-24': { active: true, start: '23:00', end: '06:00' } } },
                    { id: 2, name: 'MAIN_BAR', minStaff: 3, active: true, start: '22:00', end: '07:00', type: 'BAR', schedule: { '2023-11-24': { active: true, start: '22:00', end: '07:00' } } }
                ],
                config: { 
                    name: 'TECHNO BUNKER', 
                    date: '2023-11-24', 
                    activeDates: ['2023-11-24'],
                    ticketPrice: 25, 
                    startTime: '2023-11-24T22:00:00',
                    endTime: '2023-11-25T08:00:00'
                }
            }
        ]
    }
];

const INITIAL_DATA_TEMPLATE: AppData = {
    eventId: '',
    artists: [],
    staff: [],
    zones: [],
    assignments: { artists: {}, staff: {} },
    eventConfig: { name: '', date: '', activeDates: [], ticketPrice: 0, startTime: '', endTime: '' },
    venueDefaults: { slotDuration: 60, shiftLength: 8 },
    ticketConfig: { primaryColor: '#000000', secondaryColor: '#ffffff', textColor: '#ffffff', logoText: 'NIGHTOPS' },
    guestLists: {}, // Derived from Firestore subcollections
    portalTokens: {}
};

type VenueDoc = VenueProfile & { legacyEvents?: LegacyEventMeta[] };

// Snapshot of what this client last wrote to / read from Firestore for the open session.
// Diffing local state against it lets us write only the fields the user actually changed.
interface SyncedState {
    venueId: string;
    eventId: string;
    assignments: AppData['assignments'];
    eventConfig: AppData['eventConfig'];
    zones: VenueZone[];
    artists: AppData['artists'];
    staff: AppData['staff'];
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x ?? null));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sortEvents = (list: EventMeta[]) => [...list].sort((a, b) => (a.date || '').localeCompare(b.date || ''));

// Merge Venue Master Data (Names, Tech Specs) with Event Operational Data (Active, Schedule)
const mergeZones = (venueZones: VenueZone[], eventZones?: VenueZone[]) =>
    (venueZones || []).map(venueZone => {
        const eventZone = eventZones?.find(ez => ez.id === venueZone.id);
        return {
            ...venueZone, // Use latest Name, Tech Spec, Capacity from Venue Profile (Source of Truth)
            active: eventZone ? eventZone.active : false, // Active state is event-specific
            schedule: eventZone ? eventZone.schedule : {} // Schedule is event-specific
        };
    });

const buildSessionData = (venue: VenueProfile, event: EventMeta): AppData => ({
    eventId: event.id,
    artists: clone(venue.artists || []),
    staff: clone(venue.staff || []),
    zones: mergeZones(venue.zones, event.zones),
    assignments: event.assignments ? clone(event.assignments) : { artists: {}, staff: {} },
    eventConfig: {
        ...event.config,
        activeDates: event.config.activeDates || [event.config.date]
    },
    venueDefaults: {
        slotDuration: venue.defaultSlotDuration || 60,
        shiftLength: venue.defaultShiftLength || 8
    },
    ticketConfig: venue.ticketConfig || INITIAL_DATA_TEMPLATE.ticketConfig,
    guestLists: {},
    portalTokens: event.portalTokens || {}
});

const syncedFrom = (venueId: string, d: AppData): SyncedState => clone({
    venueId,
    eventId: d.eventId,
    assignments: d.assignments,
    eventConfig: d.eventConfig,
    zones: d.zones,
    artists: d.artists,
    staff: d.staff,
});

const App: React.FC = () => {
  const [view, setView] = useState<ViewState>(ViewState.LOGIN);
  const [venueDocs, setVenueDocs] = useState<VenueDoc[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Auth State
  const [currentUser, setCurrentUser] = useState<VenueUser | null>(null);
  const [currentVenueId, setCurrentVenueId] = useState<string | null>(null);

  // Events of the current venue (venues/{id}/events) and, for the host terminal, of all venues.
  const [venueEvents, setVenueEvents] = useState<EventMeta[]>([]);
  const [allEvents, setAllEvents] = useState<Record<string, EventMeta[]>>({});
  
  // App Data State
  const [data, setData] = useState<AppData>(INITIAL_DATA_TEMPLATE);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Live guest list of the open event (guests + checkins subcollections)
  const [guestDocs, setGuestDocs] = useState<{ id: string; data: GuestDoc }[]>([]);
  const [checkins, setCheckins] = useState<Record<string, CheckInDoc>>({});

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [assignContext, setAssignContext] = useState<{slotId: string, type: 'ARTIST' | 'STAFF'} | null>(null);
  
  // Portal State
  const [portalArtistId, setPortalArtistId] = useState<number | null>(null);
  const [portalToken, setPortalToken] = useState<string | null>(null);
  const [portalCtx, setPortalCtx] = useState<PortalTokenDoc | null>(null);
  const [portalError, setPortalError] = useState<string | null>(null);

  const syncedRef = useRef<SyncedState | null>(null);
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;
  const migratingRef = useRef<Set<string>>(new Set());
  const venueDocsRef = useRef<VenueDoc[]>(venueDocs);
  venueDocsRef.current = venueDocs;

  // Helpers
  const venues: VenueProfile[] = useMemo(
      () => venueDocs.map(v => ({ ...v, events: v.id === currentVenueId ? venueEvents : (allEvents[v.id] || []) })),
      [venueDocs, venueEvents, allEvents, currentVenueId]
  );
  const currentVenue = venues.find(v => v.id === currentVenueId) || null;
  const isPublicPortal = !currentUser && view === ViewState.ARTIST_PORTAL;

  // --- FIREBASE SYNC: VENUES ---
  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "venues"), (snapshot) => {
        const list = snapshot.docs.map(d => {
            const raw = d.data();
            return { ...raw, id: d.id, events: [], legacyEvents: Array.isArray(raw.events) ? raw.events : undefined } as VenueDoc;
        });
        setVenueDocs(list);
        setIsLoading(false);

        // Never seed or migrate based on the offline cache: an empty cache on a fresh device
        // would otherwise overwrite real data once the connection comes back.
        if (snapshot.metadata.fromCache) return;

        if (snapshot.empty) {
            seedDatabase();
            return;
        }

        // One-time move of embedded events into subcollections (see store.migrateLegacyEvents).
        list.forEach(v => {
            if (v.legacyEvents && !migratingRef.current.has(v.id)) {
                migratingRef.current.add(v.id);
                store.migrateLegacyEvents(v.id, v.legacyEvents)
                    .catch(err => console.error(`Migration of venue ${v.id} failed`, err))
                    .finally(() => migratingRef.current.delete(v.id));
            }
        });
    }, (error) => {
        console.error("Firebase Error:", error);
        setIsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const seedDatabase = async () => {
      console.log("Seeding Database...");
      const batch = writeBatch(db);
      INITIAL_VENUES_SEED.forEach(v => {
          batch.set(doc(db, "venues", v.id), store.venueForWrite(v));
          v.events.forEach(e => batch.set(store.eventRef(v.id, e.id), cleanData(e)));
      });
      await batch.commit();
  };

  // --- ARTIST PORTAL: resolve ?portal=<token> ---
  useEffect(() => {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('portal');
      if (!token) return;
      if (token === 'true') {
          // Old guessable link format (?portal=true&e=..&a=..) is no longer accepted.
          setPortalError('This link is no longer valid. Please ask the venue for a new portal link.');
          return;
      }
      store.resolvePortalToken(token)
          .then(ctx => {
              if (!ctx) { setPortalError('This portal link is invalid or has been revoked.'); return; }
              setPortalToken(token);
              setPortalCtx(ctx);
          })
          .catch(err => {
              console.error('Portal token lookup failed', err);
              setPortalError('Could not load the portal. Please check your connection and reload.');
          });
  }, []);

  useEffect(() => {
      if (!portalCtx || currentUser) return;
      const venue = venueDocs.find(v => v.id === portalCtx.venueId);
      if (!venue) return;
      let cancelled = false;
      getDoc(store.eventRef(portalCtx.venueId, portalCtx.eventId)).then(snap => {
          if (cancelled) return;
          if (!snap.exists() || (snap.data() as EventMeta).portalTokens?.[String(portalCtx.artistId)] !== portalToken) {
              setPortalError('This portal link is invalid or has been revoked.');
              return;
          }
          const event = { ...(snap.data() as EventMeta), id: snap.id };
          const session = buildSessionData(venue, event);
          syncedRef.current = syncedFrom(venue.id, session);
          setData(session);
          setPortalArtistId(portalCtx.artistId);
          setCurrentVenueId(venue.id);
          setView(ViewState.ARTIST_PORTAL);
      });
      return () => { cancelled = true; };
      // Run once per resolved token, as soon as the venue is known.
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portalCtx, venueDocs.length > 0]);

  // --- FIREBASE SYNC: EVENTS OF CURRENT VENUE ---
  useEffect(() => {
      setVenueEvents([]);
      if (!currentVenueId || isPublicPortal) return;
      return onSnapshot(store.eventsCol(currentVenueId), snap => {
          setVenueEvents(sortEvents(snap.docs.map(d => ({ ...(d.data() as EventMeta), id: d.id }))));
      }, err => console.error('Events subscription failed', err));
  }, [currentVenueId, isPublicPortal]);

  // Host terminal lists events of every venue.
  useEffect(() => {
      if (view !== ViewState.HOST_ADMIN) return;
      return onSnapshot(collectionGroup(db, 'events'), snap => {
          const grouped: Record<string, EventMeta[]> = {};
          snap.docs.forEach(d => {
              const venueId = d.ref.parent.parent?.id;
              if (!venueId) return;
              (grouped[venueId] ||= []).push({ ...(d.data() as EventMeta), id: d.id });
          });
          Object.keys(grouped).forEach(k => { grouped[k] = sortEvents(grouped[k]); });
          setAllEvents(grouped);
      }, err => console.error('Event overview subscription failed', err));
  }, [view]);

  // --- FIREBASE SYNC: OPEN EVENT (meta, guests, check-ins) ---
  useEffect(() => {
      setGuestDocs([]);
      setCheckins({});
      if (!currentVenueId || !data.eventId) return;
      const venueId = currentVenueId;
      const eventId = data.eventId;

      // Apply remote changes to fields this client has not edited locally since the last sync.
      const unsubEvent = onSnapshot(store.eventRef(venueId, eventId), snap => {
          if (!snap.exists() || snap.metadata.hasPendingWrites) return;
          const remote = snap.data() as EventMeta;
          const synced = syncedRef.current;
          if (!synced || synced.eventId !== eventId) return;
          const venue = venueDocsRef.current.find(v => v.id === venueId);
          const remoteZones = venue ? mergeZones(venue.zones, remote.zones) : synced.zones;
          const remoteConfig = { ...remote.config, activeDates: remote.config.activeDates || [remote.config.date] };
          const remoteAssignments = remote.assignments || { artists: {}, staff: {} };

          setData(prev => {
              if (prev.eventId !== eventId) return prev;
              const next = { ...prev, portalTokens: remote.portalTokens || {} };
              if (same(prev.assignments, synced.assignments)) { next.assignments = clone(remoteAssignments); synced.assignments = clone(remoteAssignments); }
              if (same(prev.eventConfig, synced.eventConfig)) { next.eventConfig = clone(remoteConfig); synced.eventConfig = clone(remoteConfig); }
              if (same(prev.zones, synced.zones)) { next.zones = clone(remoteZones); synced.zones = clone(remoteZones); }
              return next;
          });
      }, err => console.error('Event subscription failed', err));

      const artistFilter = isPublicPortal && portalArtistId !== null ? portalArtistId : undefined;
      const unsubGuests = onSnapshot(store.guestsQuery(venueId, eventId, artistFilter), snap => {
          setGuestDocs(snap.docs.map(d => ({ id: d.id, data: d.data() as GuestDoc })));
      }, err => console.error('Guest subscription failed', err));

      const unsubCheckins = onSnapshot(store.checkinsCol(venueId, eventId), snap => {
          const map: Record<string, CheckInDoc> = {};
          snap.docs.forEach(d => { map[d.id] = d.data() as CheckInDoc; });
          setCheckins(map);
      }, err => console.error('Check-in subscription failed', err));

      return () => { unsubEvent(); unsubGuests(); unsubCheckins(); };
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentVenueId, data.eventId, isPublicPortal, portalArtistId]);

  // Remote changes to the venue's artist/staff pools (e.g. tech rider from the artist portal).
  useEffect(() => {
      const synced = syncedRef.current;
      if (!synced || !data.eventId) return;
      const venue = venueDocs.find(v => v.id === synced.venueId);
      if (!venue) return;
      setData(prev => {
          let next = prev;
          if (!same(venue.artists || [], synced.artists) && same(prev.artists, synced.artists)) {
              synced.artists = clone(venue.artists || []);
              next = { ...next, artists: clone(venue.artists || []) };
          }
          if (!same(venue.staff || [], synced.staff) && same(prev.staff, synced.staff)) {
              synced.staff = clone(venue.staff || []);
              next = { ...next, staff: clone(venue.staff || []) };
          }
          return next;
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueDocs]);

  // --- LOCAL CHANGES -> FIRESTORE (only the fields that changed) ---
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushPending = useCallback(async () => {
      if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
      const synced = syncedRef.current;
      const current = dataRef.current;
      if (!synced || !current.eventId || synced.eventId !== current.eventId) return;
      const next = syncedFrom(synced.venueId, current);
      const prev = clone(synced);
      // Mark as synced before the async writes so remote snapshots don't revert in-flight edits.
      syncedRef.current = { ...synced, ...next };
      // Event fields: plain updateDoc, queued by the offline cache if the connection drops.
      store.patchEventSession(synced.venueId, synced.eventId, prev, next)
          .catch(err => console.error("Error syncing event to Firestore:", err));
      // Artist/staff pools use a transaction (needs a connection). On failure, mark the pool as
      // unsynced again so the next change retries instead of silently dropping the edit.
      const pools: [keyof Pick<SyncedState, 'artists' | 'staff'>, () => Promise<void>][] = [
          ['artists', () => store.patchArtists(synced.venueId, prev.artists, next.artists)],
          ['staff', () => store.patchStaff(synced.venueId, prev.staff, next.staff)],
      ];
      await Promise.all(pools.map(async ([key, run]) => {
          try {
              await run();
          } catch (err) {
              console.error(`Error syncing ${key} to Firestore:`, err);
              const cur = syncedRef.current;
              if (cur && cur.eventId === synced.eventId) (cur as any)[key] = prev[key];
          }
      }));
  }, []);

  useEffect(() => {
    if (!syncedRef.current || !data.eventId) return;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => { flushPending(); }, 600);
  }, [data, flushPending]);

  // Don't lose the last edit when the tab is closed.
  useEffect(() => {
      const onHide = () => { flushPending(); };
      window.addEventListener('pagehide', onHide);
      return () => window.removeEventListener('pagehide', onHide);
  }, [flushPending]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // View data: session state + live guest list
  const guestLists = useMemo(() => store.buildGuestLists(guestDocs, checkins), [guestDocs, checkins]);
  const viewData: AppData = useMemo(() => ({ ...data, guestLists }), [data, guestLists]);

  // --- HANDLERS ---
  const handleCreateVenue = async (newVenue: VenueProfile) => {
      await store.saveVenue(newVenue, false);
  };

  const handleUpdateVenue = async (updatedVenue: VenueProfile) => {
      await store.saveVenue(updatedVenue);
  };

  const handleSelectVenue = (venue: VenueProfile) => { setCurrentVenueId(venue.id); setView(ViewState.EVENT_SELECTION); };
  
  const handleCreateEvent = async (meta: EventMeta) => {
      if(!currentVenueId) return;
      await store.createEvent(currentVenueId, meta);
  };
  
  const handleDeleteEvent = async (eventId: string) => {
      if(!currentVenueId) return;
      try {
          await store.deleteEvent(currentVenueId, eventId);
      } catch (err) {
          console.error("Failed to delete event", err);
          alert("Error deleting event. Please try again.");
      }
  };

  const handleUpdateEvent = async (updatedEvent: EventMeta) => {
      if(!currentVenueId) return;
      await store.updateEvent(currentVenueId, updatedEvent);
  };

  const handleSelectEvent = async (event: EventMeta) => {
      if(!currentVenue) return;
      await flushPending();
      const sessionData = buildSessionData(currentVenue, event);
      syncedRef.current = syncedFrom(currentVenue.id, sessionData);
      setData(sessionData);
      
      if (currentUser?.role === 'DOOR') {
          setView(ViewState.DOOR);
      } else {
          setView(ViewState.DASHBOARD);
      }
  };

  const handleCheckIn = (guestId: string) => {
      if (!currentVenueId || !data.eventId) return;
      store.checkInGuest(currentVenueId, data.eventId, guestId, currentUser?.name || 'DOOR')
          .catch(err => console.error('Check-in failed', err));
  };

  const handleAddGuest = (name: string) => {
      if (!currentVenueId || !data.eventId || portalArtistId === null) return Promise.resolve();
      return store.addGuest(currentVenueId, data.eventId, portalArtistId, name, isPublicPortal ? portalToken || undefined : undefined);
  };

  const getPortalLink = async (artistId: number) => {
      if (!currentVenueId || !data.eventId) throw new Error('No event open');
      const token = await store.ensurePortalToken(currentVenueId, data.eventId, artistId);
      return store.portalUrl(token);
  };

  const openAssignModal = (slotId: string, type: 'ARTIST' | 'STAFF') => { setAssignContext({ slotId, type }); setIsModalOpen(true); };
  
  const handleAssignment = (entityId: number) => {
      if(!assignContext) return;
      setData(prev => ({ 
          ...prev, 
          assignments: { 
              ...prev.assignments, 
              [assignContext.type === 'ARTIST' ? 'artists' : 'staff']: { 
                  ...prev.assignments[assignContext.type === 'ARTIST' ? 'artists' : 'staff'], 
                  [assignContext.slotId]: entityId 
              } 
          } 
      }));
      setIsModalOpen(false);
  };

  const handleUnassign = () => {
      if(!assignContext) return;
      
      const typeKey = assignContext.type === 'ARTIST' ? 'artists' : 'staff';
      setData(prev => {
          const newAssignments = { ...prev.assignments[typeKey] };
          delete newAssignments[assignContext.slotId];
          return { ...prev, assignments: { ...prev.assignments, [typeKey]: newAssignments } };
      });
      setIsModalOpen(false);
  };
  
  const openPortal = (id: number) => { setPortalArtistId(id); setView(ViewState.ARTIST_PORTAL); };

  // --- AUTH HANDLERS ---
  const handleLogin = (venueId: string | 'HOST', username: string, pass: string) => {
      // 1. Host Login
      if (venueId === 'HOST') {
          // Check for DB override first
          const systemHost = venues.find(v => v.id === 'HOST_SYSTEM');
          if (systemHost) {
              const hostUser = systemHost.users.find(u => u.username === username && u.password === pass);
              if (hostUser) {
                  setCurrentUser(hostUser);
                  setView(ViewState.HOST_ADMIN);
                  return;
              }
          }

          // Fallback to hardcoded if no DB entry or DB entry fail (and fallback matches)
          if (!systemHost && username === 'host' && pass === 'admin') {
              setCurrentUser({ id: 'HOST', name: 'SYSTEM ADMIN', username: 'host', role: 'ADMIN', venueId: 'HOST' } as any);
              setView(ViewState.HOST_ADMIN);
          } else {
              alert('INVALID HOST CREDENTIALS');
          }
          return;
      }

      // 2. Venue User Login
      const venue = venues.find(v => v.id === venueId);
      if (venue) {
          const user = venue.users.find(u => u.username === username && u.password === pass);
          if (user) {
              setCurrentUser(user);
              setCurrentVenueId(venue.id);
              
              if (user.role === 'ADMIN') {
                  setView(ViewState.EVENT_SELECTION);
              } else if (user.role === 'DOOR') {
                  setView(ViewState.DOOR_SELECT);
              }
          } else {
              alert('INVALID CREDENTIALS');
          }
      }
  };

  const handleLogout = () => {
      flushPending();
      syncedRef.current = null;
      setCurrentUser(null);
      setCurrentVenueId(null);
      setData(INITIAL_DATA_TEMPLATE);
      setView(ViewState.LOGIN);
      // Remove query params to clean URL
      window.history.pushState({}, document.title, window.location.pathname);
  };


  if (portalError) {
      return (
          <div className="min-h-screen bg-slate-900 flex items-center justify-center flex-col text-white p-6 text-center">
              <XCircle className="text-rose-500 mb-4" size={40} />
              <p className="text-sm font-black uppercase tracking-widest mb-2">Portal Access Denied</p>
              <p className="text-xs text-slate-400 max-w-sm">{portalError}</p>
          </div>
      );
  }

  const awaitingPortal = !currentUser && view !== ViewState.ARTIST_PORTAL && new URLSearchParams(window.location.search).has('portal');
  if (isLoading || awaitingPortal) {
      return (
          <div className="min-h-screen bg-slate-900 flex items-center justify-center flex-col text-white">
              <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
              <p className="text-xs font-black uppercase tracking-widest animate-pulse">Establishing Secure Uplink...</p>
          </div>
      );
  }

  // --- RENDER ---
  // Filter out system venues from Login view
  const visibleVenues = venues.filter(v => v.id !== 'HOST_SYSTEM');

  if (view === ViewState.LOGIN) {
      return <Login venues={visibleVenues} onLogin={handleLogin} />;
  }

  // --- DOOR SELECT INTERMEDIATE VIEW ---
  if (view === ViewState.DOOR_SELECT && currentVenue && currentUser?.role === 'DOOR') {
       return (
          <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans p-6 flex flex-col items-center justify-center">
               <div className="w-full max-w-lg space-y-6 animate-in slide-in-from-bottom duration-500">
                    <div className="text-center">
                        <div className="w-12 h-12 bg-slate-900 rounded-lg flex items-center justify-center text-white mx-auto mb-4">
                            <DoorClosed />
                        </div>
                        <h1 className="text-2xl font-black uppercase text-slate-900">Door Operations</h1>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Agent: {currentUser.name}</p>
                    </div>

                    <div className="bg-white p-6 rounded-2xl shadow-xl border border-slate-100">
                        <h3 className="text-xs font-black uppercase text-slate-400 mb-4 tracking-wider">Select Active Mission</h3>
                        <div className="space-y-3">
                            {currentVenue.events.map(e => (
                                <button 
                                    key={e.id}
                                    onClick={() => handleSelectEvent(e)}
                                    className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl group transition-all"
                                >
                                    <div className="text-left">
                                        <p className="font-bold text-slate-900">{e.name}</p>
                                        <p className="text-[10px] text-slate-500 font-mono">{e.date}</p>
                                    </div>
                                    <ArrowRight className="text-slate-300 group-hover:text-slate-900" />
                                </button>
                            ))}
                            {currentVenue.events.length === 0 && (
                                <p className="text-center text-xs text-slate-400 italic py-4">No Active Missions Found</p>
                            )}
                        </div>
                        <button onClick={handleLogout} className="w-full mt-6 text-xs font-bold text-rose-500 uppercase py-3 hover:bg-rose-50 rounded-lg">Logout</button>
                    </div>
               </div>
          </div>
       );
  }

  // --- HOST ADMIN VIEW ---
  if (view === ViewState.HOST_ADMIN) {
      return (
          <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans selection:bg-sky-200">
               <header className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-6 shrink-0 sticky top-0 shadow-sm z-50">
                    <div className="flex items-center gap-4">
                        <div className="w-9 h-9 bg-slate-900 rounded-lg flex items-center justify-center text-white font-black shadow-lg shadow-slate-200">N</div>
                        <div>
                            <h1 className="text-sm font-black tracking-tight uppercase leading-none text-slate-900">Night Ops System</h1>
                            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Host Terminal</p>
                        </div>
                    </div>
                    <button onClick={handleLogout} className="text-xs font-bold text-slate-500 hover:text-rose-600 flex items-center gap-2"><LogOut size={14}/> Logout</button>
               </header>
               <HostAdmin venues={venues} onCreateVenue={handleCreateVenue} onSelectVenue={handleSelectVenue} onUpdateVenue={handleUpdateVenue} />
          </div>
      );
  }

  // --- VENUE ADMIN: EVENT SELECTION ---
  if (view === ViewState.EVENT_SELECTION && currentVenue) {
      return (
          <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans selection:bg-sky-200">
               <header className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-6 shrink-0 sticky top-0 shadow-sm z-50">
                    <div className="flex items-center gap-4">
                        <div className="w-9 h-9 bg-slate-900 rounded-lg flex items-center justify-center text-white font-black shadow-lg shadow-slate-200">N</div>
                        <div>
                            <h1 className="text-sm font-black tracking-tight uppercase leading-none text-slate-900">Night Ops System</h1>
                            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Admin: {currentUser?.name}</p>
                        </div>
                    </div>
                     <button onClick={handleLogout} className="text-xs font-bold text-slate-500 hover:text-rose-600 flex items-center gap-2"><LogOut size={14}/> Logout</button>
               </header>
               <EventSelection 
                   venue={currentVenue}
                   onSelectEvent={handleSelectEvent}
                   onCreateEvent={handleCreateEvent}
                   onDeleteEvent={handleDeleteEvent}
                   onUpdateEvent={handleUpdateEvent}
                   onUpdateVenue={handleUpdateVenue}
                   onBack={handleLogout}
               />
          </div>
      );
  }

  // Check if current slot is occupied for "Unbind" logic
  const isSlotOccupied = assignContext && data.assignments[assignContext.type === 'ARTIST' ? 'artists' : 'staff'][assignContext.slotId];

  // --- MAIN APP (VENUE DASHBOARD / DOOR VIEW) ---
  return (
    <div className="flex flex-col h-screen bg-[#f8fafc] text-slate-900 font-sans selection:bg-sky-200">
        {view !== ViewState.ARTIST_PORTAL && (
            <header className="h-16 border-b border-slate-200 bg-white flex items-center justify-between px-6 shrink-0 z-40 sticky top-0 shadow-sm">
                <div className="flex items-center gap-4">
                    <div className="w-9 h-9 bg-slate-900 rounded-lg flex items-center justify-center text-white font-black shadow-lg shadow-slate-200">N</div>
                    <div>
                        <h1 className="text-sm font-black tracking-tight uppercase leading-none text-slate-900">Mission Control</h1>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5 flex items-center gap-1">
                            {currentVenue?.name} <ChevronRight size={10} /> {data.eventConfig.name}
                        </p>
                    </div>
                </div>

                {/* Only Show Nav if ADMIN, Hide for DOOR */}
                {currentUser?.role === 'ADMIN' && (
                    <nav className="hidden md:flex gap-1 h-full items-center">
                        {[
                            { id: ViewState.DASHBOARD, label: 'Strategy', icon: LayoutDashboard },
                            { id: ViewState.EVENT, label: 'Mission', icon: CalendarRange },
                            { id: ViewState.DOOR, label: 'Door Ops', icon: DoorClosed },
                        ].map(item => (
                            <button
                                key={item.id}
                                onClick={() => setView(item.id)}
                                className={`h-9 px-4 rounded-full text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all ${view === item.id ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}
                            >
                                <item.icon size={12} />
                                {item.label}
                            </button>
                        ))}
                    </nav>
                )}

                <div className="flex items-center gap-4">
                     <button 
                        onClick={() => currentUser?.role === 'DOOR' ? setView(ViewState.DOOR_SELECT) : setView(ViewState.EVENT_SELECTION)}
                        className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-500 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200 transition-colors"
                    >
                        <Globe size={12} />
                        Switch Mission
                    </button>
                    <div className="flex items-center gap-2 font-mono text-[10px] text-slate-500 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100 shadow-inner">
                        <span>{currentTime.toLocaleTimeString()}</span>
                        <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded ${venues.length > 0 ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-rose-50 text-rose-600'}`}>
                            <Database size={10} />
                            <span className="text-[8px] font-bold uppercase">{venues.length > 0 ? 'ONLINE' : 'SYNCING'}</span>
                        </div>
                    </div>
                </div>
            </header>
        )}

        <main className="flex-grow relative overflow-y-auto overflow-x-hidden p-6">
            {view === ViewState.DASHBOARD && <Dashboard />}
            {view === ViewState.EVENT && <Mission data={viewData} setData={setData} onAssignSlot={openAssignModal} onPortalClick={openPortal} getPortalLink={getPortalLink} />}
            {view === ViewState.DOOR && <Door data={viewData} currentUser={currentUser} onCheckIn={handleCheckIn} />}
            {view === ViewState.ARTIST_PORTAL && portalArtistId && (
                <ArtistPortal 
                    artistId={portalArtistId} 
                    data={viewData} 
                    setData={setData} 
                    onBack={() => setView(ViewState.EVENT)}
                    isPublic={!currentUser} // Pass true if no user logged in
                    onAddGuest={handleAddGuest}
                />
            )}
        </main>

        <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={`Allocate ${assignContext?.type === 'ARTIST' ? 'Artist' : 'Agent'}`}>
            <div className="space-y-4">
                {/* Unbind Button - Only shows if slot is already occupied */}
                {isSlotOccupied && (
                    <Button 
                        variant="danger" 
                        fullWidth 
                        onClick={handleUnassign} 
                        icon={XCircle}
                        className="mb-2"
                    >
                        Freigeben / Unbind Slot
                    </Button>
                )}

                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {assignContext?.type === 'ARTIST' ? (
                        data.artists.map(a => (
                            <div key={a.id} onClick={() => handleAssignment(a.id)} className="p-3 border border-slate-200 rounded hover:bg-slate-50 hover:border-slate-300 cursor-pointer flex justify-between uppercase font-black text-[10px] transition-all group">
                                <span className="text-slate-700 group-hover:text-slate-900">{a.name}</span>
                                <span className="text-slate-400 font-mono">€ {a.wage}</span>
                            </div>
                        ))
                    ) : (
                        data.staff.map(s => (
                            <div key={s.id} onClick={() => handleAssignment(s.id)} className="p-3 border border-slate-200 rounded hover:bg-slate-50 hover:border-slate-300 cursor-pointer flex justify-between uppercase font-black text-[10px] transition-all group">
                                <span className="text-slate-700 group-hover:text-slate-900">{s.name}</span>
                                <span className="text-slate-400 font-mono">{s.role}</span>
                            </div>
                        ))
                    )}
                    {(assignContext?.type === 'ARTIST' ? data.artists : data.staff).length === 0 && <div className="text-center p-4 text-slate-400 text-xs font-bold uppercase">Database Empty</div>}
                </div>
            </div>
        </Modal>
    </div>
  );
};

export default App;
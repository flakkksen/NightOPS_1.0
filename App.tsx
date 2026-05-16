import React, { useState, useEffect, useRef } from 'react';
import { ViewState, AppData, VenueProfile, EventMeta, VenueType, EventConfig, VenueUser } from './types';
import { Button, Modal } from './components/Shared';
import { Dashboard } from './components/Dashboard';
import { Mission } from './components/Mission';
import { Door } from './components/Door';
import { ArtistPortal } from './components/ArtistPortal';
import { HostAdmin } from './components/HostAdmin';
import { EventSelection } from './components/EventSelection';
import { Login } from './components/Login';
import { LayoutDashboard, CalendarRange, Users, Settings as SettingsIcon, DoorClosed, Globe, ChevronRight, LogOut, ArrowRight, Database, XCircle } from 'lucide-react';

// FIREBASE IMPORTS
import { db } from './firebase';
import { collection, onSnapshot, doc, setDoc, updateDoc, getDocs, writeBatch, getDoc } from 'firebase/firestore';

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
                guestLists: {}, // Initial empty guest lists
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
    guestLists: {} // Initialize
};

// HELPER: Sanitize data for Firestore (Removes undefined)
const cleanData = (data: any) => {
    return JSON.parse(JSON.stringify(data));
};

const App: React.FC = () => {
  const [view, setView] = useState<ViewState>(ViewState.LOGIN);
  const [venues, setVenues] = useState<VenueProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Auth State
  const [currentUser, setCurrentUser] = useState<VenueUser | null>(null);
  const [currentVenueId, setCurrentVenueId] = useState<string | null>(null);
  
  // App Data State
  const [data, setData] = useState<AppData>(INITIAL_DATA_TEMPLATE);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [assignContext, setAssignContext] = useState<{slotId: string, type: 'ARTIST' | 'STAFF'} | null>(null);
  
  // Portal State
  const [portalArtistId, setPortalArtistId] = useState<number | null>(null);
  
  // Helpers
  const currentVenue = venues.find(v => v.id === currentVenueId) || null;

  // --- FIREBASE SYNC ---
  useEffect(() => {
    // Subscribe to Venues Collection
    const unsubscribe = onSnapshot(collection(db, "venues"), (snapshot) => {
        const venueList = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as VenueProfile[];
        setVenues(venueList);
        setIsLoading(false);

        // Check for seeding need
        if (snapshot.empty) {
            seedDatabase();
        } else {
            // CHECK FOR PORTAL ACCESS (QUERY PARAMS)
            const params = new URLSearchParams(window.location.search);
            const isPortal = params.get('portal') === 'true';
            const eventIdParam = params.get('e');
            const artistIdParam = params.get('a');

            if (isPortal && eventIdParam && artistIdParam) {
                // Find matching venue and event
                let foundVenue: VenueProfile | undefined;
                let foundEvent: EventMeta | undefined;

                for (const v of venueList) {
                    const e = v.events.find(ev => ev.id === eventIdParam);
                    if (e) {
                        foundVenue = v;
                        foundEvent = e;
                        break;
                    }
                }

                if (foundVenue && foundEvent) {
                    // Load public session data for portal
                    const mergedZones = foundVenue.zones.map(venueZone => {
                        const eventZone = foundEvent?.zones?.find(ez => ez.id === venueZone.id);
                        return {
                            ...venueZone,
                            active: eventZone ? eventZone.active : false,
                            schedule: eventZone ? eventZone.schedule : {}
                        };
                    });

                    const sessionData: AppData = {
                        eventId: foundEvent.id,
                        artists: [...(foundVenue.artists || [])],
                        staff: [...(foundVenue.staff || [])],
                        zones: mergedZones,
                        assignments: foundEvent.assignments ? JSON.parse(JSON.stringify(foundEvent.assignments)) : { artists: {}, staff: {} },
                        eventConfig: {
                            ...foundEvent.config,
                            activeDates: foundEvent.config.activeDates || [foundEvent.config.date]
                        },
                        venueDefaults: {
                            slotDuration: foundVenue.defaultSlotDuration || 60,
                            shiftLength: foundVenue.defaultShiftLength || 8
                        },
                        ticketConfig: foundVenue.ticketConfig || INITIAL_DATA_TEMPLATE.ticketConfig,
                        guestLists: foundEvent.guestLists || {} // Load event-specific guest lists
                    };

                    setData(sessionData);
                    setPortalArtistId(parseInt(artistIdParam));
                    setCurrentVenueId(foundVenue.id); // Enable Syncing Context
                    setView(ViewState.ARTIST_PORTAL);
                }
            }
        }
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
          const ref = doc(db, "venues", v.id);
          batch.set(ref, cleanData(v));
      });
      await batch.commit();
  };

  // --- LOCAL DATA SYNC TO FIRESTORE ---
  const isInitialMount = useRef(true);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isInitialMount.current) { isInitialMount.current = false; return; }
    
    // Sync if we have a valid session context (Venue + Event)
    // Note: This allows public portal to write back artist updates (Guests/Tech)
    if (currentVenueId && data.eventId && currentVenue) {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);

        timeoutRef.current = setTimeout(async () => {
            try {
                const venueRef = doc(db, "venues", currentVenueId);
                
                // Construct the updated event list
                const updatedEvents = currentVenue.events.map(e => {
                    if (e.id === data.eventId) {
                        return { 
                            ...e, 
                            assignments: data.assignments, 
                            config: data.eventConfig, 
                            zones: data.zones,
                            guestLists: data.guestLists // Save Guest Lists to Event
                        };
                    }
                    return e;
                });

                // Update Firestore
                await updateDoc(venueRef, cleanData({
                    artists: data.artists, // Global Artist DB (for wages/tech rider default)
                    staff: data.staff,     // Global Staff DB
                    events: updatedEvents
                }));
                
            } catch (err) {
                console.error("Error syncing to Firestore:", err);
            }
        }, 1000); // 1 second debounce
    }

    return () => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [data, currentVenueId, view]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // --- HANDLERS (UPDATED FOR FIREBASE) ---
  const handleCreateVenue = async (newVenue: VenueProfile) => {
      await setDoc(doc(db, "venues", newVenue.id), cleanData(newVenue));
  };

  const handleUpdateVenue = async (updatedVenue: VenueProfile) => {
      await setDoc(doc(db, "venues", updatedVenue.id), cleanData(updatedVenue), { merge: true });
  };

  const handleSelectVenue = (venue: VenueProfile) => { setCurrentVenueId(venue.id); setView(ViewState.EVENT_SELECTION); };
  
  const handleCreateEvent = async (meta: EventMeta) => {
      if(!currentVenue) return;
      const updatedEvents = [...currentVenue.events, meta];
      await updateDoc(doc(db, "venues", currentVenue.id), cleanData({ events: updatedEvents }));
  };
  
  const handleDeleteEvent = async (eventId: string) => {
      if(!currentVenueId) return;
      try {
          // Use current state to filter, instead of fetching separate doc (avoid sync issues)
          const venue = venues.find(v => v.id === currentVenueId);
          if (venue) {
              const updatedEvents = venue.events.filter(e => e.id !== eventId);
              const venueRef = doc(db, "venues", currentVenueId);
              await updateDoc(venueRef, cleanData({ events: updatedEvents }));
          }
      } catch (err) {
          console.error("Failed to delete event", err);
          alert("Error deleting event. Please try again.");
      }
  };

  const handleUpdateEvent = async (updatedEvent: EventMeta) => {
      if(!currentVenue) return;
      const updatedEvents = currentVenue.events.map(e => e.id === updatedEvent.id ? updatedEvent : e);
      await updateDoc(doc(db, "venues", currentVenue.id), cleanData({ events: updatedEvents }));
  };

  const handleSelectEvent = (event: EventMeta) => {
      if(!currentVenue) return;

      // Merge Venue Master Data (Names, Tech Specs) with Event Operational Data (Active, Schedule)
      const mergedZones = currentVenue.zones.map(venueZone => {
        const eventZone = event.zones?.find(ez => ez.id === venueZone.id);
        return {
            ...venueZone, // Use latest Name, Tech Spec, Capacity from Venue Profile (Source of Truth)
            active: eventZone ? eventZone.active : false, // Active state is event-specific
            schedule: eventZone ? eventZone.schedule : {} // Schedule is event-specific
        };
      });

      const sessionData: AppData = {
          eventId: event.id,
          artists: [...(currentVenue.artists || [])],
          staff: [...(currentVenue.staff || [])],
          zones: mergedZones, 
          assignments: event.assignments ? JSON.parse(JSON.stringify(event.assignments)) : { artists: {}, staff: {} },
          eventConfig: {
              ...event.config,
              activeDates: event.config.activeDates || [event.config.date]
          },
          venueDefaults: { 
              slotDuration: currentVenue.defaultSlotDuration || 60,
              shiftLength: currentVenue.defaultShiftLength || 8 
          },
          ticketConfig: currentVenue.ticketConfig || INITIAL_DATA_TEMPLATE.ticketConfig,
          guestLists: event.guestLists || {} // Load event-specific guest lists
      };
      setData(sessionData);
      
      if (currentUser?.role === 'DOOR') {
          setView(ViewState.DOOR);
      } else {
          setView(ViewState.DASHBOARD);
      }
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
      // Create copy of assignments for that type
      const newAssignments = { ...data.assignments[typeKey] };
      // Delete the entry
      delete newAssignments[assignContext.slotId];

      setData(prev => ({
          ...prev,
          assignments: {
              ...prev.assignments,
              [typeKey]: newAssignments
          }
      }));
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
      setCurrentUser(null);
      setCurrentVenueId(null);
      setData(INITIAL_DATA_TEMPLATE);
      setView(ViewState.LOGIN);
      // Remove query params to clean URL
      window.history.pushState({}, document.title, window.location.pathname);
  };

  if (isLoading) {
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
            {view === ViewState.EVENT && <Mission data={data} setData={setData} onAssignSlot={openAssignModal} onPortalClick={openPortal} />}
            {view === ViewState.DOOR && <Door data={data} setData={setData} currentUser={currentUser} />}
            {view === ViewState.ARTIST_PORTAL && portalArtistId && (
                <ArtistPortal 
                    artistId={portalArtistId} 
                    data={data} 
                    setData={setData} 
                    onBack={() => setView(ViewState.EVENT)}
                    isPublic={!currentUser} // Pass true if no user logged in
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
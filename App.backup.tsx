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
import { LayoutDashboard, CalendarRange, Users, Settings as SettingsIcon, DoorClosed, Globe, ChevronRight, LogOut, ArrowRight } from 'lucide-react';

const INITIAL_VENUES: VenueProfile[] = [
    { 
        id: 'V-001', 
        name: 'OBSIDIAN_CLUB', 
        type: 'CLUB', 
        capacity: 1200, 
        location: 'BERLIN',
        defaultSlotDuration: 2,
        defaultShiftLength: 8,
        ticketConfig: { primaryColor: '#0f172a', secondaryColor: '#0ea5e9', textColor: '#ffffff', logoText: 'OBSIDIAN' },
        users: [{ id: 'U-1', name: 'MARCUS V.', username: 'marcus', password: 'password', role: 'ADMIN', venueId: 'V-001' }],
        artists: [{ id: 101, name: 'RESIDENT_DJ', genre: 'HOUSE', wage: 500, glAllowance: 5, guests: [], techRider: [], submitted: false }],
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
                assignments: { artists: {}, staff: {} },
                zones: [
                    { id: 1, name: 'MAIN_FLOOR', capacity: 1000, active: true, start: '23:00', end: '06:00', type: 'FLOOR' },
                    { id: 2, name: 'MAIN_BAR', minStaff: 3, active: true, start: '22:00', end: '07:00', type: 'BAR' }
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
    venueDefaults: { slotDuration: 2, shiftLength: 8 },
    ticketConfig: { primaryColor: '#000000', secondaryColor: '#ffffff', textColor: '#ffffff', logoText: 'NIGHTOPS' },
    guestLists: {}
};

const App: React.FC = () => {
  const [view, setView] = useState<ViewState>(ViewState.LOGIN);
  const [venues, setVenues] = useState<VenueProfile[]>(INITIAL_VENUES);
  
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

  // --- AUTH HANDLERS ---
  const handleLogin = (venueId: string | 'HOST', username: string, pass: string) => {
      // 1. Host Login
      if (venueId === 'HOST') {
          if (username === 'host' && pass === 'admin') {
              setCurrentUser({ id: 'HOST', name: 'SYSTEM ADMIN', username: 'host', role: 'ADMIN', venueId: 'HOST' } as any);
              setView(ViewState.HOST_ADMIN);
          } else {
              alert('INVALID HOST CREDENTIALS (Try host/admin)');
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
  };

  // --- SYNC & EFFECT ---
  // Sync Mission Data back to Main Venue State (In-Memory persistence)
  const isInitialMount = useRef(true);
  useEffect(() => {
    if (isInitialMount.current) { isInitialMount.current = false; return; }
    if (currentVenueId && data.eventId) {
        setVenues(prevVenues => prevVenues.map(v => {
            if (v.id === currentVenueId) {
                return {
                    ...v,
                    artists: data.artists, // Sync global lists
                    staff: data.staff,
                    events: v.events.map(e => {
                        if (e.id === data.eventId) {
                            return { ...e, assignments: data.assignments, config: data.eventConfig, zones: data.zones };
                        }
                        return e;
                    })
                };
            }
            return v;
        }));
    }
  }, [data, currentVenueId]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // --- HANDLERS ---
  const handleCreateVenue = (newVenue: VenueProfile) => setVenues([...venues, { 
      ...newVenue,
      artists: newVenue.artists || [],
      staff: newVenue.staff || [],
      zones: newVenue.zones || [],
      events: newVenue.events || [],
      users: newVenue.users || [],
      defaultSlotDuration: newVenue.defaultSlotDuration || 2,
      defaultShiftLength: newVenue.defaultShiftLength || 8,
      ticketConfig: newVenue.ticketConfig || { primaryColor: '#000000', secondaryColor: '#0ea5e9', textColor: '#ffffff', logoText: newVenue.name }
  }]);
  const handleUpdateVenue = (updatedVenue: VenueProfile) => setVenues(venues.map(v => v.id === updatedVenue.id ? updatedVenue : v));
  const handleSelectVenue = (venue: VenueProfile) => { setCurrentVenueId(venue.id); setView(ViewState.EVENT_SELECTION); };
  
  const handleCreateEvent = (meta: EventMeta) => {
      if(!currentVenue) return;
      handleUpdateVenue({ ...currentVenue, events: [...currentVenue.events, meta] });
  };

  const handleDeleteEvent = (eventId: string) => {
      if(!currentVenue) return;
      handleUpdateVenue({ ...currentVenue, events: currentVenue.events.filter(e => e.id !== eventId) });
  };

  const handleUpdateEvent = (updatedEvent: EventMeta) => {
      if(!currentVenue) return;
      handleUpdateVenue({ ...currentVenue, events: currentVenue.events.map(e => e.id === updatedEvent.id ? updatedEvent : e) });
  };

  const handleSelectEvent = (event: EventMeta) => {
      if(!currentVenue) return;
      const sessionData: AppData = {
          eventId: event.id,
          artists: currentVenue.artists || [],
          staff: currentVenue.staff || [],
          zones: (event.zones || []).map(z => ({...z})),
          assignments: event.assignments || { artists: {}, staff: {} },
          eventConfig: event.config,
          venueDefaults: { slotDuration: currentVenue.defaultSlotDuration || 2, shiftLength: currentVenue.defaultShiftLength || 8 },
          ticketConfig: currentVenue.ticketConfig || INITIAL_DATA_TEMPLATE.ticketConfig,
          guestLists: event.guestLists || {}
      };
      setData(sessionData);
      
      // If Door User, go straight to Door view
      if (currentUser?.role === 'DOOR') {
          setView(ViewState.DOOR);
      } else {
          setView(ViewState.DASHBOARD);
      }
  };

  const openAssignModal = (slotId: string, type: 'ARTIST' | 'STAFF') => { setAssignContext({ slotId, type }); setIsModalOpen(true); };
  const handleAssignment = (entityId: number) => {
      if(!assignContext) return;
      setData(prev => ({ ...prev, assignments: { ...prev.assignments, [assignContext.type === 'ARTIST' ? 'artists' : 'staff']: { ...prev.assignments[assignContext.type === 'ARTIST' ? 'artists' : 'staff'], [assignContext.slotId]: entityId } } }));
      setIsModalOpen(false);
  };
  const openPortal = (id: number) => { setPortalArtistId(id); setView(ViewState.ARTIST_PORTAL); };

  // --- RENDER ---
  if (view === ViewState.LOGIN) {
      return <Login venues={venues} onLogin={handleLogin} />;
  }

  // --- DOOR SELECT INTERMEDIATE VIEW ---
  if (view === ViewState.DOOR_SELECT && currentVenue && currentUser?.role === 'DOOR') {
       return (
          <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans p-6 flex flex-col items-center justify-center">
               <div className="w-full max-w-lg space-y-6 animate-in slide-in-from-bottom duration-500">
                    <div className="text-center">
                        <div className="w-12 h-12 bg-slate-900 rounded-xl flex items-center justify-center text-white mx-auto mb-4">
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
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                    </div>
                </div>
            </header>
        )}

        <main className="flex-grow relative overflow-y-auto overflow-x-hidden p-6">
            {view === ViewState.DASHBOARD && <Dashboard />}
            {view === ViewState.EVENT && <Mission data={data} setData={setData} onAssignSlot={openAssignModal} onPortalClick={openPortal} />}
            {view === ViewState.DOOR && <Door data={data} setData={setData} currentUser={currentUser} />}
            {view === ViewState.ARTIST_PORTAL && portalArtistId && (
                <ArtistPortal artistId={portalArtistId} data={data} setData={setData} onBack={() => setView(ViewState.EVENT)} />
            )}
        </main>

        <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={`Allocate ${assignContext?.type === 'ARTIST' ? 'Artist' : 'Agent'}`}>
            <div className="space-y-2">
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
        </Modal>
    </div>
  );
};

export default App;
import React, { useState, useEffect } from 'react';
import { VenueProfile, EventMeta, VenueZone, VenueUser, DaySchedule } from '../types';
import { StealthPanel, Input, Button, Badge, Modal } from './Shared';
import { DatabaseView } from './Databases';
import { CalendarPlus, Calendar, ArrowRight, Clock, Archive, Settings, Map, Plus, Users, Music, CheckCircle2, Shield, UserPlus, Ticket, FileDown, CalendarDays, Trash2, Pencil, ChevronRight as ChevronRightIcon, ChevronLeft, Lock, Unlock } from 'lucide-react';
import { motion } from 'motion/react';

interface EventSelectionProps {
    venue: VenueProfile;
    onSelectEvent: (event: EventMeta) => void;
    onCreateEvent: (event: EventMeta) => void;
    onDeleteEvent: (eventId: string) => void;
    onUpdateEvent: (event: EventMeta) => void;
    onUpdateVenue: (venue: VenueProfile) => void;
    onBack: () => void;
}

export const EventSelection: React.FC<EventSelectionProps> = ({ venue, onSelectEvent, onCreateEvent, onDeleteEvent, onUpdateEvent, onUpdateVenue, onBack }) => {
    const [activeTab, setActiveTab] = useState<'EVENTS' | 'SETUP' | 'ACCESS' | 'ARTISTS' | 'STAFF'>('EVENTS');
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [editingEvent, setEditingEvent] = useState<EventMeta | null>(null);
    
    // User Management State
    const [newUserRole, setNewUserRole] = useState<'ADMIN' | 'DOOR'>('DOOR');
    const [newUserName, setNewUserName] = useState('');
    const [newUserLogin, setNewUserLogin] = useState('');
    const [newUserPass, setNewUserPass] = useState('');
    
    // --- WIZARD STATE ---
    const [step, setStep] = useState(1);
    
    // Step 1: Basics
    const [newName, setNewName] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState(''); 
    const [defaultStartTime, setDefaultStartTime] = useState('22:00');
    const [defaultEndTime, setDefaultEndTime] = useState('06:00');

    // Step 2: Zone Selection (Globally active check)
    const [selectedZoneIds, setSelectedZoneIds] = useState<number[]>([]);

    // Step 3: Detailed Schedule Cache
    // Map: 'YYYY-MM-DD' -> ZoneID -> DaySchedule
    const [scheduleCache, setScheduleCache] = useState<Record<string, Record<number, DaySchedule>>>({});
    const [manualOverrideMap, setManualOverrideMap] = useState<Record<string, boolean>>({});

    useEffect(() => {
        if(showCreateModal) {
            setStep(1);
            if (editingEvent) {
                // Pre-fill for Edit Mode
                setNewName(editingEvent.name);
                setStartDate(editingEvent.config.date);
                const activeDates = editingEvent.config.activeDates || [editingEvent.config.date];
                setEndDate(activeDates[activeDates.length - 1]);
                
                const formatTime = (iso: string) => {
                    if (!iso) return '00:00';
                    const d = new Date(iso);
                    const h = d.getHours().toString().padStart(2, '0');
                    const m = d.getMinutes().toString().padStart(2, '0');
                    return `${h}:${m}`;
                };
                setDefaultStartTime(formatTime(editingEvent.config.startTime));
                setDefaultEndTime(formatTime(editingEvent.config.endTime));
                
                // Active Zones
                const activeIds = editingEvent.zones.filter(z => z.active).map(z => z.id);
                setSelectedZoneIds(activeIds);

                // Build Cache from existing event
                const cache: Record<string, Record<number, DaySchedule>> = {};
                const overrideMap: Record<string, boolean> = {};

                activeDates.forEach(date => {
                    cache[date] = {};
                    editingEvent.zones.forEach(z => {
                        if (z.schedule && z.schedule[date]) {
                            cache[date][z.id] = z.schedule[date];
                            if (z.schedule[date].customSlotCount !== undefined) {
                                overrideMap[`${date}-${z.id}`] = true;
                            }
                        }
                    });
                });
                setScheduleCache(cache);
                setManualOverrideMap(overrideMap);

            } else {
                // Reset for Create Mode
                setNewName(''); 
                setStartDate(''); 
                setEndDate(''); 
                setDefaultStartTime('22:00'); 
                setDefaultEndTime('06:00');
                setSelectedZoneIds(venue.zones.map(z => z.id)); 
                setScheduleCache({});
                setManualOverrideMap({});
            }
        }
    }, [showCreateModal, editingEvent, venue.zones]);

    const handleOpenCreate = () => {
        setEditingEvent(null);
        setShowCreateModal(true);
    };

    const handleOpenEdit = (e: React.MouseEvent, event: EventMeta) => {
        e.stopPropagation();
        setEditingEvent(event);
        setShowCreateModal(true);
    };

    const handleDeleteClick = (e: React.MouseEvent, eventId: string) => {
        e.stopPropagation();
        if (window.confirm("ARE YOU SURE? This action will permanently wipe mission data.")) {
            onDeleteEvent(eventId);
        }
    };

    const getDatesInRange = (start: string, end: string) => {
        if (!start) return [];
        const date = new Date(start);
        const e = end ? new Date(end) : new Date(start);
        const dates = [];
        while (date <= e) {
            dates.push(new Date(date).toISOString().split('T')[0]);
            date.setDate(date.getDate() + 1);
        }
        return dates;
    };

    const calculatedDates = getDatesInRange(startDate, endDate);

    // --- WIZARD HANDLERS ---

    const updateScheduleCache = (date: string, zoneId: number, field: keyof DaySchedule, val: any) => {
        setScheduleCache(prev => {
            const dayData = prev[date] || {};
            const zoneData = dayData[zoneId] || { active: true, start: defaultStartTime, end: defaultEndTime, customSlotCount: undefined };
            return {
                ...prev,
                [date]: {
                    ...dayData,
                    [zoneId]: { ...zoneData, [field]: val }
                }
            };
        });
    };
    
    const toggleOverride = (date: string, zoneId: number) => {
        const key = `${date}-${zoneId}`;
        const willOverride = !manualOverrideMap[key];
        setManualOverrideMap(prev => ({ ...prev, [key]: willOverride }));
        
        // If disabling override, reset customSlotCount to undefined
        if (!willOverride) {
            updateScheduleCache(date, zoneId, 'customSlotCount', undefined);
        }
    };

    const toggleZoneSelection = (id: number) => {
        setSelectedZoneIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const handleNext = () => {
        if (step === 1) {
            if(!newName || !startDate) {
                alert("Please provide Mission Name and Start Date");
                return;
            }
        }
        setStep(prev => prev + 1);
    };

    const handleBack = () => setStep(prev => prev - 1);

    const handleFinalSave = () => {
        // Construct Final Object
        const finalEndDate = endDate || startDate; 
        const dateRange = getDatesInRange(startDate, finalEndDate);
        const startIso = new Date(`${startDate}T${defaultStartTime}`).toISOString();
        let lastDayDate = new Date(finalEndDate);
        if (parseInt(defaultEndTime.split(':')[0]) < parseInt(defaultStartTime.split(':')[0])) {
            lastDayDate.setDate(lastDayDate.getDate() + 1);
        }
        const endIso = new Date(`${lastDayDate.toISOString().split('T')[0]}T${defaultEndTime}`).toISOString();

        // Prepare Zones with compiled schedule
        const preparedZones: VenueZone[] = venue.zones.map(z => {
            const isGloballyActive = selectedZoneIds.includes(z.id);
            const scheduleMap: Record<string, DaySchedule> = {};

            dateRange.forEach(d => {
                // Check cache first, then default
                const cached = scheduleCache[d]?.[z.id];
                if (cached) {
                    scheduleMap[d] = cached;
                } else {
                    scheduleMap[d] = {
                        active: isGloballyActive,
                        start: z.start || defaultStartTime,
                        end: z.end || defaultEndTime,
                        customSlotCount: undefined // Default to standards
                    };
                }
            });

            return {
                ...z,
                active: isGloballyActive,
                schedule: scheduleMap
            };
        });

        const commonConfig = {
            name: newName.toUpperCase(),
            date: startDate,
            activeDates: dateRange,
            ticketPrice: editingEvent ? editingEvent.config.ticketPrice : 0,
            startTime: startIso,
            endTime: endIso
        };

        if (editingEvent) {
             const updatedEvent: EventMeta = {
                 ...editingEvent,
                 name: newName.toUpperCase(),
                 date: startDate,
                 config: commonConfig,
                 zones: preparedZones
             };
             onUpdateEvent(updatedEvent);
        } else {
            const newEvent: EventMeta = {
                id: `EV-${Date.now()}`,
                name: newName.toUpperCase(),
                date: startDate,
                status: 'DRAFT',
                assignments: { artists: {}, staff: {} },
                zones: preparedZones,
                config: commonConfig
            };
            onCreateEvent(newEvent);
        }
        setShowCreateModal(false);
    };

    // --- HELPER FOR CALCULATING SLOTS FOR DISPLAY ---
    const calculateDurationHours = (start: string, end: string) => {
      if (!start || !end) return 0;
      const [sH, sM] = start.split(':').map(Number);
      const [eH, eM] = end.split(':').map(Number);
      let s = sH + sM / 60;
      let e = eH + eM / 60;
      if (e < s) e += 24;
      return e - s;
    };

    // --- OTHER HANDLERS ---
    const handleCreateUser = () => {
        if(!newUserName || !newUserLogin || !newUserPass) return;
        const newUser: VenueUser = {
            id: `U-${Date.now()}`,
            name: newUserName.toUpperCase(),
            username: newUserLogin,
            password: newUserPass,
            role: newUserRole,
            venueId: venue.id
        };
        onUpdateVenue({ ...venue, users: [...venue.users, newUser] });
        setNewUserName(''); setNewUserLogin(''); setNewUserPass('');
    };

    const exportGuestListCSV = () => {
        const headers = "Guest Name,Artist Ref,Status,ID\n";
        const rows = venue.artists.flatMap(a => 
            a.guests.map(g => `${g.name},${a.name},${g.checkedIn ? 'CHECKED_IN' : 'PENDING'},${g.id}`)
        ).join("\n");
        const csvContent = "data:text/csv;charset=utf-8," + headers + rows;
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `${venue.name}_MASTER_GUESTLIST.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // Helper functions for setup/zones...
    const addZone = (type: 'FLOOR' | 'BAR') => {
        const newZone: VenueZone = { id: Date.now(), name: type === 'FLOOR' ? 'NEW_STAGE' : 'NEW_SERVICE', active: false, start: '23:00', end: '06:00', type, capacity: type === 'FLOOR' ? 200 : undefined, minStaff: type === 'BAR' ? 2 : undefined, defaultTechSpec: '' };
        onUpdateVenue({ ...venue, zones: [...venue.zones, newZone] });
    };

    const deleteZone = (id: number) => {
        if (window.confirm("CONFIRM DELETION: This will permanently remove this zone from the venue topology.")) {
            onUpdateVenue({ ...venue, zones: venue.zones.filter(z => z.id !== id) });
        }
    };

    const updateZone = (id: number, field: string, val: any) => onUpdateVenue({ ...venue, zones: venue.zones.map(z => z.id === id ? { ...z, [field]: val } : z) });
    const updateVenueDefault = (field: string, val: any) => onUpdateVenue({ ...venue, [field]: val });
    const updateTicketConfig = (field: string, val: string) => onUpdateVenue({ ...venue, ticketConfig: { ...venue.ticketConfig, [field]: val } });
    const mockSetDataArtists = (fn: any) => { const prev = { artists: venue.artists }; const res = fn(prev); onUpdateVenue({ ...venue, artists: res.artists }); };
    const mockSetDataStaff = (fn: any) => { const prev = { staff: venue.staff }; const res = fn(prev); onUpdateVenue({ ...venue, staff: res.staff }); };

    return (
        <div className="max-w-7xl mx-auto pt-6 pb-20 px-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
             {/* Header */}
             <div className="mb-8 border-b border-slate-200 pb-6">
                <button onClick={onBack} className="text-[10px] font-bold text-slate-400 hover:text-slate-900 uppercase tracking-widest mb-4 transition-colors">
                    ← Logout Venue Admin
                </button>
                <div className="flex justify-between items-end">
                    <div>
                        <h1 className="text-4xl font-black uppercase tracking-tighter text-slate-900 mb-1">{venue.name}</h1>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Central Command</p>
                    </div>
                    <div className="flex bg-white rounded-lg p-1 border border-slate-200 shadow-sm">
                        {[
                            { id: 'EVENTS', label: 'Events', icon: Calendar },
                            { id: 'SETUP', label: 'Venue Topology', icon: Map },
                            { id: 'ACCESS', label: 'Access Control', icon: Shield },
                            { id: 'ARTISTS', label: 'Artist Pool', icon: Music },
                            { id: 'STAFF', label: 'Staff Pool', icon: Users },
                        ].map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`px-4 py-2 text-[10px] font-black uppercase flex items-center gap-2 rounded-md transition-all ${activeTab === tab.id ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                            >
                                <tab.icon size={14} /> {tab.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* TAB: EVENTS */}
            {activeTab === 'EVENTS' && (
                <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                >
                    <div className="flex justify-end mb-6">
                        <Button onClick={handleOpenCreate} icon={CalendarPlus}>Initialize Event Protocol</Button>
                    </div>
                    <motion.div 
                        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                        initial="hidden"
                        animate="show"
                        variants={{
                            hidden: { opacity: 0 },
                            show: { opacity: 1, transition: { staggerChildren: 0.1 } }
                        }}
                    >
                        {venue.events.map(event => (
                            <motion.div 
                                variants={{
                                    hidden: { opacity: 0, y: 20 },
                                    show: { opacity: 1, y: 0 }
                                }}
                                key={event.id} 
                                onClick={() => onSelectEvent(event)} 
                                className="bg-white border border-slate-200 rounded-2xl overflow-hidden hover:shadow-2xl hover:-translate-y-1 transition-all cursor-pointer group flex flex-col justify-between h-[280px] relative"
                            >
                                <div className="absolute inset-0 z-0">
                                    <img src={event.imageUrl || "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=2070&auto=format&fit=crop"} alt={event.name} className="w-full h-full object-cover opacity-60 group-hover:opacity-80 transition-opacity duration-500 scale-100 group-hover:scale-105" />
                                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/80 to-transparent"></div>
                                </div>
                                
                                <div className={`relative z-10 p-6 flex flex-col h-full justify-between text-white`}>
                                    <div>
                                        <div className="flex justify-between items-start mb-4">
                                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center backdrop-blur-md bg-white/10 text-white border border-white/20 transition-colors`}>
                                                <Calendar size={20} />
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button 
                                                    onClick={(e) => handleOpenEdit(e, event)}
                                                    className={`p-1.5 rounded transition-colors backdrop-blur-md text-white/70 hover:text-white hover:bg-white/20`}
                                                >
                                                    <Pencil size={14} />
                                                </button>
                                                <button 
                                                    onClick={(e) => handleDeleteClick(e, event.id)}
                                                    className={`p-1.5 rounded transition-colors backdrop-blur-md text-white/70 hover:text-rose-400 hover:bg-rose-500/20`}
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                                <Badge color={event.status === 'LIVE' ? 'emerald' : event.status === 'DRAFT' ? 'slate' : 'sky'}>{event.status}</Badge>
                                            </div>
                                        </div>
                                        <h3 className={`text-xl font-black uppercase leading-tight mb-2 pr-6 text-white drop-shadow-md`}>{event.name}</h3>
                                        <div className="space-y-1.5">
                                             <p className={`text-xs font-mono flex items-center gap-2 text-sky-200`}><Clock size={12} /> {event.date}</p>
                                             {event.config.activeDates && event.config.activeDates.length > 1 && (
                                                <p className={`text-[10px] font-black uppercase flex items-center gap-2 text-emerald-300`}><CalendarDays size={10} /> {event.config.activeDates.length} Days Operation</p>
                                             )}
                                        </div>
                                    </div>
                                    <div className={`flex justify-between items-center pt-4 border-t mt-4 border-white/20`}>
                                        <span className={`text-[9px] font-mono text-white/50`}>{event.id}</span>
                                        <span className={`text-[10px] font-bold uppercase flex items-center gap-1 transition-colors text-white/70 group-hover:text-white`}>Load Mission <ArrowRight size={12} /></span>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </motion.div>
                </motion.div>
            )}

            {/* TAB: ACCESS CONTROL */}
            {activeTab === 'ACCESS' && (
                <div className="animate-in fade-in zoom-in-95 duration-300 grid grid-cols-1 md:grid-cols-3 gap-8">
                    <StealthPanel title="User Provisioning" className="md:col-span-1">
                        <div className="space-y-4">
                            <div className="flex gap-2 p-1 bg-slate-100 rounded-lg">
                                <button onClick={() => setNewUserRole('DOOR')} className={`flex-1 py-2 text-[10px] font-black uppercase rounded ${newUserRole === 'DOOR' ? 'bg-white shadow text-slate-900' : 'text-slate-400'}`}>Door Agent</button>
                                <button onClick={() => setNewUserRole('ADMIN')} className={`flex-1 py-2 text-[10px] font-black uppercase rounded ${newUserRole === 'ADMIN' ? 'bg-white shadow text-slate-900' : 'text-slate-400'}`}>Admin</button>
                            </div>
                            <Input label="Display Name" value={newUserName} onChange={e => setNewUserName(e.target.value)} placeholder="AGENT NAME" />
                            <Input label="Username" value={newUserLogin} onChange={e => setNewUserLogin(e.target.value)} placeholder="LOGIN ID" />
                            <Input label="Password" type="password" value={newUserPass} onChange={e => setNewUserPass(e.target.value)} placeholder="SECRET" />
                            <Button onClick={handleCreateUser} fullWidth icon={UserPlus}>Create Access</Button>
                        </div>
                    </StealthPanel>

                    <StealthPanel title="Authorized Users" className="md:col-span-2">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-black uppercase">
                                <tr>
                                    <th className="p-3">User</th>
                                    <th className="p-3">Role</th>
                                    <th className="p-3">Username</th>
                                    <th className="p-3 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {venue.users.map(u => (
                                    <tr key={u.id}>
                                        <td className="p-3 font-bold">{u.name}</td>
                                        <td className="p-3"><Badge color={u.role === 'ADMIN' ? 'sky' : 'rose'}>{u.role}</Badge></td>
                                        <td className="p-3 font-mono text-slate-500">{u.username}</td>
                                        <td className="p-3 text-right">
                                            <button className="text-[9px] font-bold text-slate-300 hover:text-rose-500">REVOKE</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </StealthPanel>
                </div>
            )}

            {/* TAB: SETUP (TOPOLOGY) */}
            {activeTab === 'SETUP' && (
                <div className="animate-in fade-in zoom-in-95 duration-300 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                     <StealthPanel title="Global Operational Rules" accentColor="#0ea5e9" className="col-span-1">
                        <div className="space-y-4">
                            <Input label="Default Slot Duration (min)" type="number" value={venue.defaultSlotDuration || 60} onChange={e => updateVenueDefault('defaultSlotDuration', parseFloat(e.target.value))} className="font-mono" />
                            <Input label="Default Shift Length (h)" type="number" value={venue.defaultShiftLength || 8} onChange={e => updateVenueDefault('defaultShiftLength', parseFloat(e.target.value))} className="font-mono" />
                        </div>
                    </StealthPanel>

                    <StealthPanel title="Ticket Branding & Data" accentColor="#8b5cf6" className="col-span-1 lg:col-span-2">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                            <Input label="Ticket Logo Text" value={venue.ticketConfig?.logoText || venue.name} onChange={e => updateTicketConfig('logoText', e.target.value)} />
                             <div className="grid grid-cols-3 gap-2">
                                <div>
                                    <label className="text-[9px] font-black uppercase text-slate-400 mb-1.5 tracking-wider block">Primary</label>
                                    <div className="flex items-center gap-2">
                                        <input type="color" value={venue.ticketConfig?.primaryColor || '#000000'} onChange={e => updateTicketConfig('primaryColor', e.target.value)} className="w-8 h-8 rounded border-none cursor-pointer" />
                                        <span className="text-[9px] font-mono text-slate-400">{venue.ticketConfig?.primaryColor}</span>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[9px] font-black uppercase text-slate-400 mb-1.5 tracking-wider block">Accent</label>
                                    <div className="flex items-center gap-2">
                                        <input type="color" value={venue.ticketConfig?.secondaryColor || '#0ea5e9'} onChange={e => updateTicketConfig('secondaryColor', e.target.value)} className="w-8 h-8 rounded border-none cursor-pointer" />
                                        <span className="text-[9px] font-mono text-slate-400">{venue.ticketConfig?.secondaryColor}</span>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[9px] font-black uppercase text-slate-400 mb-1.5 tracking-wider block">Text</label>
                                    <div className="flex items-center gap-2">
                                        <input type="color" value={venue.ticketConfig?.textColor || '#ffffff'} onChange={e => updateTicketConfig('textColor', e.target.value)} className="w-8 h-8 rounded border-none cursor-pointer" />
                                        <span className="text-[9px] font-mono text-slate-400">{venue.ticketConfig?.textColor}</span>
                                    </div>
                                </div>
                             </div>
                        </div>
                        <Button onClick={exportGuestListCSV} fullWidth variant="secondary" icon={FileDown}>Export Master Guestlist (CSV)</Button>
                    </StealthPanel>

                    <StealthPanel title="Physical Floors & Stages" className="lg:col-span-2">
                        <div className="flex justify-between items-center mb-6">
                            <p className="text-[9px] text-slate-400">Define the permanent stages for this venue.</p>
                            <button onClick={() => addZone('FLOOR')} className="text-[10px] text-sky-600 hover:text-sky-800 font-black uppercase flex items-center gap-1"><Plus size={10} /> Add Floor</button>
                        </div>
                        <div className="space-y-3">
                            {venue.zones.filter(z => z.type === 'FLOOR').map(f => (
                                <div key={f.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg group hover:border-sky-300 transition-colors">
                                    <div className="flex justify-between items-center mb-2">
                                        <input value={f.name} onChange={e => updateZone(f.id, 'name', e.target.value)} className="bg-transparent font-black text-[10px] uppercase text-slate-700 outline-none w-1/2" placeholder="ZONE NAME"/>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[8px] font-mono text-slate-400 uppercase">CAP</span>
                                            <input type="number" value={f.capacity} onChange={e => updateZone(f.id, 'capacity', parseInt(e.target.value))} className="w-12 bg-white border border-slate-200 text-center text-[10px] font-mono rounded"/>
                                            <button onClick={() => deleteZone(f.id)} className="text-slate-300 hover:text-rose-500 p-1.5 transition-colors" title="Remove Zone">
                                                <Trash2 size={12} />
                                            </button>
                                        </div>
                                    </div>
                                    <div className="mt-2 pt-2 border-t border-slate-200/50">
                                        <label className="text-[8px] font-black uppercase text-slate-400 mb-1 tracking-wider block">Standard Tech Spec</label>
                                        <textarea 
                                            value={f.defaultTechSpec || ''}
                                            onChange={e => updateZone(f.id, 'defaultTechSpec', e.target.value)}
                                            placeholder="E.g. 2x CDJ-3000, 1x DJM-900NXS2..."
                                            className="w-full text-[10px] bg-white border border-slate-200 rounded p-1.5 h-16 resize-none focus:ring-1 focus:ring-sky-200 outline-none"
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </StealthPanel>
                     <StealthPanel title="Service Infrastructure" className="lg:col-span-1">
                        <div className="flex justify-between items-center mb-6">
                            <p className="text-[9px] text-slate-400">Define bars, doors, and service points.</p>
                            <button onClick={() => addZone('BAR')} className="text-[10px] text-rose-500 hover:text-rose-700 font-black uppercase flex items-center gap-1"><Plus size={10} /> Add Unit</button>
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            {venue.zones.filter(z => z.type === 'BAR').map(b => (
                                <div key={b.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl shadow-sm flex items-center justify-between">
                                    <input value={b.name} onChange={e => updateZone(b.id, 'name', e.target.value)} className="bg-transparent font-black text-[11px] uppercase text-rose-500 outline-none w-1/2" placeholder="UNIT NAME"/>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[8px] font-mono text-slate-400 uppercase">STAFF REQ</span>
                                        <input type="number" value={b.minStaff} onChange={e => updateZone(b.id, 'minStaff', parseInt(e.target.value))} className="w-10 h-8 bg-white border border-slate-200 text-center text-[10px] font-mono rounded font-bold"/>
                                        <button onClick={() => deleteZone(b.id)} className="text-slate-300 hover:text-rose-500 p-1.5 transition-colors" title="Remove Zone">
                                            <Trash2 size={12} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </StealthPanel>
                </div>
            )}
            {activeTab === 'ARTISTS' && <div className="animate-in fade-in zoom-in-95 duration-300"><DatabaseView data={{ artists: venue.artists } as any} setData={mockSetDataArtists} type="ARTIST" /></div>}
            {activeTab === 'STAFF' && <div className="animate-in fade-in zoom-in-95 duration-300"><DatabaseView data={{ staff: venue.staff } as any} setData={mockSetDataStaff} type="STAFF" /></div>}

            <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title={editingEvent ? "Edit Mission Protocols" : "Initialize Event Mission"}>
                <div className="space-y-6">
                    {/* WIZARD STEP 1: BASICS */}
                    {step === 1 && (
                         <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                            <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2">Step 01 / Logistics</h4>
                            <Input label="Mission Name" value={newName} onChange={e => setNewName(e.target.value)} placeholder="E.G. SUMMER RAVE 01" />
                            
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Start Date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                                <Input label="End Date" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} placeholder={startDate} />
                            </div>
                            <p className="text-[9px] text-slate-400 italic">Leave End Date empty for single day event.</p>

                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Default Open" type="time" value={defaultStartTime} onChange={e => setDefaultStartTime(e.target.value)} />
                                <Input label="Default Close" type="time" value={defaultEndTime} onChange={e => setDefaultEndTime(e.target.value)} />
                            </div>
                        </div>
                    )}

                    {/* WIZARD STEP 2: ZONES */}
                    {step === 2 && (
                         <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                            <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2">Step 02 / Active Zones</h4>
                            <p className="text-[9px] text-slate-400 mb-2">Select which floors and bars will be active during this event.</p>
                            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                                {venue.zones.map(z => {
                                    const isChecked = selectedZoneIds.includes(z.id);
                                    return (
                                        <div key={z.id} className={`p-3 border rounded-lg transition-all ${isChecked ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-200'}`}>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-3">
                                                    <input type="checkbox" checked={isChecked} onChange={() => toggleZoneSelection(z.id)} className="w-4 h-4 cursor-pointer accent-emerald-500" />
                                                    <span className={`text-[10px] font-black uppercase ${isChecked ? 'text-white' : 'text-slate-500'}`}>{z.name}</span>
                                                </div>
                                                <Badge color={z.type === 'FLOOR' ? 'sky' : 'rose'}>{z.type}</Badge>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* WIZARD STEP 3: SCHEDULE */}
                    {step === 3 && (
                         <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                            <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-slate-100 pb-2">Step 03 / Schedule Fine-Tuning</h4>
                            <p className="text-[9px] text-slate-400 mb-2">Adjust times per day. Slots are auto-calculated based on standards ({venue.defaultSlotDuration || 60}min / {venue.defaultShiftLength || 8}h).</p>
                            
                            <div className="space-y-6 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                                {calculatedDates.map(date => (
                                    <div key={date} className="space-y-3">
                                        <div className="bg-slate-100 px-3 py-1.5 rounded-md flex items-center gap-2">
                                            <CalendarDays size={12} className="text-slate-500" />
                                            <span className="text-[10px] font-black uppercase text-slate-600">{new Date(date).toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'})}</span>
                                        </div>
                                        {venue.zones.filter(z => selectedZoneIds.includes(z.id)).map(z => {
                                            const cached = scheduleCache[date]?.[z.id] || { active: true, start: defaultStartTime, end: defaultEndTime, customSlotCount: undefined };
                                            const totalHours = calculateDurationHours(cached.start, cached.end);
                                            const stdCount = z.type === 'FLOOR' 
                                                ? Math.ceil((totalHours * 60) / (venue.defaultSlotDuration || 60))
                                                : Math.ceil(totalHours / (venue.defaultShiftLength || 8));
                                            
                                            const isOverridden = manualOverrideMap[`${date}-${z.id}`];

                                            return (
                                                <div key={z.id} className={`p-3 border rounded-lg ml-2 transition-all ${cached.active ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-100 opacity-60'}`}>
                                                    <div className="flex justify-between items-center mb-2">
                                                        <div className="flex items-center gap-2">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={cached.active}
                                                                onChange={(e) => updateScheduleCache(date, z.id, 'active', e.target.checked)}
                                                            />
                                                            <span className="text-[10px] font-bold uppercase">{z.name}</span>
                                                        </div>
                                                        <button 
                                                            onClick={() => toggleOverride(date, z.id)} 
                                                            className={`text-[9px] font-black uppercase flex items-center gap-1 px-1.5 py-0.5 rounded border ${isOverridden ? 'bg-amber-50 text-amber-600 border-amber-200' : 'bg-slate-50 text-slate-400 border-slate-100'}`}
                                                        >
                                                            {isOverridden ? <Unlock size={8} /> : <Lock size={8} />}
                                                            {isOverridden ? 'Manual' : 'Auto'}
                                                        </button>
                                                    </div>
                                                    {cached.active && (
                                                        <div className="grid grid-cols-3 gap-2">
                                                            <div>
                                                                <label className="text-[8px] uppercase text-slate-400 font-bold block">Start</label>
                                                                <input type="time" value={cached.start} onChange={e => updateScheduleCache(date, z.id, 'start', e.target.value)} className="w-full text-[10px] border border-slate-200 rounded px-1" />
                                                            </div>
                                                            <div>
                                                                <label className="text-[8px] uppercase text-slate-400 font-bold block">End</label>
                                                                <input type="time" value={cached.end} onChange={e => updateScheduleCache(date, z.id, 'end', e.target.value)} className="w-full text-[10px] border border-slate-200 rounded px-1" />
                                                            </div>
                                                            <div>
                                                                <label className="text-[8px] uppercase text-slate-400 font-bold block">{z.type === 'FLOOR' ? 'Slots' : 'Staff'}</label>
                                                                {isOverridden ? (
                                                                    <input 
                                                                        type="number" 
                                                                        value={cached.customSlotCount ?? stdCount} 
                                                                        onChange={e => updateScheduleCache(date, z.id, 'customSlotCount', parseInt(e.target.value))} 
                                                                        className="w-full text-[10px] border border-amber-300 bg-amber-50 rounded px-1 font-mono font-bold text-amber-800" 
                                                                    />
                                                                ) : (
                                                                    <div className="w-full text-[10px] border border-slate-100 bg-slate-50 rounded px-1 font-mono text-slate-400 py-0.5">
                                                                        {stdCount} (Std)
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="flex justify-between pt-4 border-t border-slate-100 mt-4">
                        {step > 1 ? (
                            <Button onClick={handleBack} variant="secondary" icon={ChevronLeft}>Back</Button>
                        ) : <div></div>}
                        
                        {step < 3 ? (
                            <Button onClick={handleNext}>Next Step <ChevronRightIcon size={14} className="ml-1" /></Button>
                        ) : (
                            <Button onClick={handleFinalSave} className="bg-sky-600 hover:bg-sky-700" icon={CheckCircle2}>
                                {editingEvent ? "Update Mission" : "Launch Mission"}
                            </Button>
                        )}
                    </div>
                </div>
            </Modal>
        </div>
    );
};
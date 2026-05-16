import React, { useState } from 'react';
import { VenueProfile, VenueType, VenueUser, EventMeta } from '../types';
import { StealthPanel, Input, Button, Badge, Modal } from './Shared';
import { Building2, Beer, Tent, Plus, ArrowRight, Globe, MapPin, Users, ShieldCheck, Trash2, KeyRound, LayoutList, Fingerprint, Calendar, Lock } from 'lucide-react';

interface HostAdminProps {
    venues: VenueProfile[];
    onSelectVenue: (venue: VenueProfile) => void;
    onCreateVenue: (venue: VenueProfile) => void;
    onUpdateVenue: (venue: VenueProfile) => void;
}

export const HostAdmin: React.FC<HostAdminProps> = ({ venues, onSelectVenue, onCreateVenue, onUpdateVenue }) => {
    const [activeTab, setActiveTab] = useState<'VENUES' | 'GLOBAL_OPS' | 'USER_MATRIX' | 'SECURITY'>('VENUES');
    
    // Create Venue State
    const [showForm, setShowForm] = useState(false);
    const [name, setName] = useState('');
    const [type, setType] = useState<VenueType>('CLUB');
    const [capacity, setCapacity] = useState('');
    const [location, setLocation] = useState('');

    // Admin Creation State
    const [adminModalVenue, setAdminModalVenue] = useState<VenueProfile | null>(null);
    const [adminUsername, setAdminUsername] = useState('');
    const [adminPassword, setAdminPassword] = useState('');
    const [adminName, setAdminName] = useState('');

    // Host Password Change State
    const [newHostPass, setNewHostPass] = useState('');

    const handleCreateVenue = () => {
        if (!name || !capacity) return;
        
        const newVenue: VenueProfile = {
            id: `V-${Date.now()}`,
            name: name.toUpperCase(),
            type,
            capacity: parseInt(capacity),
            location: location.toUpperCase() || 'UNKNOWN',
            users: [],
            events: [],
            artists: [],
            staff: [],
            zones: [],
            defaultSlotDuration: 60, // Default to 60 Minutes
            defaultShiftLength: 8,
            ticketConfig: {
                primaryColor: '#000000',
                secondaryColor: '#0ea5e9',
                textColor: '#ffffff',
                logoText: name.toUpperCase()
            }
        };
        
        onCreateVenue(newVenue);
        setName(''); setCapacity(''); setLocation(''); setShowForm(false);
    };

    const handleAddAdmin = () => {
        if(!adminModalVenue || !adminUsername || !adminPassword) return;
        const newAdmin: VenueUser = {
            id: `U-${Date.now()}`,
            username: adminUsername,
            password: adminPassword,
            name: adminName.toUpperCase() || adminUsername.toUpperCase(),
            role: 'ADMIN',
            venueId: adminModalVenue.id
        };
        const updatedVenue = {
            ...adminModalVenue,
            users: [...adminModalVenue.users, newAdmin]
        };
        onUpdateVenue(updatedVenue);
        setAdminModalVenue(updatedVenue); 
        setAdminUsername(''); setAdminPassword(''); setAdminName('');
    };

    const handlePasswordReset = (venue: VenueProfile, userId: string) => {
        const updatedVenue = {
            ...venue,
            users: venue.users.map(u => u.id === userId ? { ...u, password: '123456' } : u)
        };
        onUpdateVenue(updatedVenue);
        alert('Password reset to: 123456');
    };

    const handleChangeHostPassword = () => {
        if(!newHostPass) return;
        
        // Find existing system venue or create one
        let systemVenue = venues.find(v => v.id === 'HOST_SYSTEM');
        
        if (!systemVenue) {
            systemVenue = {
                id: 'HOST_SYSTEM',
                name: 'SYSTEM_HOST_LAYER',
                type: 'CLUB',
                capacity: 0,
                location: 'CORE',
                users: [{ 
                    id: 'HOST_ADMIN_USER', 
                    name: 'SYSTEM ADMIN', 
                    username: 'host', 
                    password: newHostPass, 
                    role: 'ADMIN', 
                    venueId: 'HOST_SYSTEM' 
                }],
                events: [], artists: [], staff: [], zones: [],
                defaultSlotDuration: 60, defaultShiftLength: 8,
                ticketConfig: { primaryColor: '#000', secondaryColor: '#fff', textColor: '#fff', logoText: 'HOST' }
            };
            onCreateVenue(systemVenue);
        } else {
            const updatedUsers = systemVenue.users.map(u => u.username === 'host' ? { ...u, password: newHostPass } : u);
            // If host user somehow missing from existing doc
            if (!updatedUsers.find(u => u.username === 'host')) {
                updatedUsers.push({ id: 'HOST_ADMIN_USER', name: 'SYSTEM ADMIN', username: 'host', password: newHostPass, role: 'ADMIN', venueId: 'HOST_SYSTEM' });
            }
            onUpdateVenue({ ...systemVenue, users: updatedUsers });
        }
        
        setNewHostPass('');
        alert("HOST PASSWORD UPDATED SECURELY");
    };

    // --- Helpers ---
    const getIcon = (type: VenueType) => {
        switch (type) {
            case 'FESTIVAL': return Tent;
            case 'BAR': return Beer;
            default: return Building2;
        }
    };
    const getColor = (type: VenueType) => {
        switch (type) {
            case 'FESTIVAL': return 'bg-amber-500';
            case 'BAR': return 'bg-rose-500';
            default: return 'bg-sky-500';
        }
    };

    // Filter out system venue
    const displayVenues = venues.filter(v => v.id !== 'HOST_SYSTEM');

    return (
        <div className="max-w-7xl mx-auto pt-10 pb-20 px-6 animate-in fade-in zoom-in-95 duration-500">
            {/* Header & Tabs */}
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
                <div>
                    <h1 className="text-4xl font-black uppercase tracking-tighter text-slate-900 mb-2">/ HOST_ADMINISTRATION</h1>
                    <p className="text-[10px] text-slate-400 uppercase tracking-[0.4em] font-bold">Multi-Instance Management System</p>
                </div>
                <div className="flex bg-white rounded-lg p-1 border border-slate-200 shadow-sm">
                    {[
                        { id: 'VENUES', label: 'Assets', icon: Globe },
                        { id: 'GLOBAL_OPS', label: 'Global Ops', icon: LayoutList },
                        { id: 'USER_MATRIX', label: 'User Matrix', icon: Fingerprint },
                        { id: 'SECURITY', label: 'System Security', icon: Lock },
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

            {/* TAB: VENUES */}
            {activeTab === 'VENUES' && (
                <>
                    <div className="flex justify-end mb-6">
                        <Button onClick={() => setShowForm(!showForm)} icon={Plus}>
                            Initialize New Asset
                        </Button>
                    </div>

                    {showForm && (
                        <div className="mb-12">
                            <StealthPanel title="New Asset Configuration" accentColor="#0f172a">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 items-end">
                                    <div className="lg:col-span-1">
                                        <label className="block text-[9px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">Asset Type</label>
                                        <select 
                                            value={type} 
                                            onChange={(e) => setType(e.target.value as VenueType)}
                                            className="w-full bg-white border border-slate-200 text-slate-900 text-xs rounded-lg p-2.5 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 outline-none font-bold uppercase"
                                        >
                                            <option value="CLUB">Nightclub</option>
                                            <option value="BAR">Bar / Lounge</option>
                                            <option value="FESTIVAL">Festival</option>
                                        </select>
                                    </div>
                                    <div className="lg:col-span-2">
                                        <Input label="Venue Name" value={name} onChange={e => setName(e.target.value)} placeholder="ENTER_ID" />
                                    </div>
                                    <div>
                                        <Input label="Max Capacity" type="number" value={capacity} onChange={e => setCapacity(e.target.value)} />
                                    </div>
                                    <div>
                                        <Input label="Location (City)" value={location} onChange={e => setLocation(e.target.value)} />
                                    </div>
                                    <div className="lg:col-span-5 flex justify-end border-t border-slate-100 pt-4 mt-2">
                                        <Button onClick={handleCreateVenue} className="bg-emerald-600 hover:bg-emerald-700">Deploy Instance</Button>
                                    </div>
                                </div>
                            </StealthPanel>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {displayVenues.map(venue => {
                            const Icon = getIcon(venue.type);
                            const colorClass = getColor(venue.type);
                            const activeAdmins = venue.users.filter(u => u.role === 'ADMIN');
                            
                            return (
                                <div key={venue.id} className="bg-white border border-slate-200 rounded-xl p-6 relative overflow-hidden group hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                                    <div className={`absolute top-0 left-0 w-1 h-full ${colorClass}`}></div>
                                    
                                    <div className="flex justify-between items-start mb-6">
                                        <div className={`w-10 h-10 ${colorClass} bg-opacity-10 rounded-lg flex items-center justify-center text-${colorClass.split('-')[1]}-600`}>
                                            <Icon size={20} />
                                        </div>
                                        <Badge color={venue.type === 'CLUB' ? 'sky' : venue.type === 'BAR' ? 'rose' : 'emerald'}>
                                            {venue.type}
                                        </Badge>
                                    </div>

                                    <h3 className="text-xl font-black uppercase text-slate-900 mb-1 truncate">{venue.name}</h3>
                                    
                                    <div className="flex items-center gap-4 mb-6">
                                        <div className="flex items-center gap-1.5 text-slate-400 text-[10px] font-bold uppercase">
                                            <MapPin size={12} /> {venue.location}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-slate-400 text-[10px] font-bold uppercase">
                                            <Globe size={12} /> CAP: {venue.capacity.toLocaleString()}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 mb-6 p-3 bg-slate-50 rounded-lg border border-slate-100">
                                        <Users size={14} className="text-slate-400" />
                                        <div className="flex-1">
                                            <p className="text-[9px] font-black uppercase text-slate-500 tracking-wider">Venue Admins</p>
                                            <p className="text-xs font-bold text-slate-900">{activeAdmins.length} Active</p>
                                        </div>
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); setAdminModalVenue(venue); }}
                                            className="text-[9px] font-bold uppercase bg-white border border-slate-200 px-2 py-1 rounded hover:bg-slate-100 hover:text-slate-900 transition-colors"
                                        >
                                            Manage
                                        </button>
                                    </div>

                                    <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                                        <span className="text-[9px] font-mono text-slate-400">ID: {venue.id}</span>
                                        <button 
                                            onClick={() => onSelectVenue(venue)}
                                            className="text-xs font-black uppercase text-slate-900 group-hover:text-emerald-600 flex items-center gap-2 transition-colors"
                                        >
                                            Select Venue <ArrowRight size={14} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            {/* TAB: GLOBAL OPS (All Events) */}
            {activeTab === 'GLOBAL_OPS' && (
                <div className="animate-in fade-in duration-300 space-y-4">
                    <StealthPanel title="Global Event Surveillance">
                         <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-500 font-black uppercase">
                                    <tr>
                                        <th className="p-4">Event Name</th>
                                        <th className="p-4">Venue Host</th>
                                        <th className="p-4">Date</th>
                                        <th className="p-4 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {displayVenues.flatMap(v => v.events.map(e => ({...e, venueName: v.name}))).map(e => (
                                        <tr key={e.id} className="hover:bg-slate-50 transition-colors">
                                            <td className="p-4 font-bold text-slate-800">{e.name}</td>
                                            <td className="p-4 text-slate-500">{e.venueName}</td>
                                            <td className="p-4 font-mono text-slate-400">{e.date}</td>
                                            <td className="p-4 text-right"><Badge>{e.status}</Badge></td>
                                        </tr>
                                    ))}
                                    {displayVenues.every(v => v.events.length === 0) && (
                                         <tr><td colSpan={4} className="p-8 text-center text-slate-400 font-bold uppercase">System Idle - No Events</td></tr>
                                    )}
                                </tbody>
                            </table>
                         </div>
                    </StealthPanel>
                </div>
            )}

            {/* TAB: USER MATRIX */}
            {activeTab === 'USER_MATRIX' && (
                <div className="animate-in fade-in duration-300">
                    <StealthPanel title="Global Identity Matrix">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-500 font-black uppercase">
                                    <tr>
                                        <th className="p-4">User</th>
                                        <th className="p-4">Username</th>
                                        <th className="p-4">Role</th>
                                        <th className="p-4">Assigned Venue</th>
                                        <th className="p-4 text-right">Security</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {displayVenues.flatMap(v => v.users.map(u => ({...u, venueName: v.name, venue: v}))).map(u => (
                                        <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                                            <td className="p-4 font-bold text-slate-800">{u.name}</td>
                                            <td className="p-4 font-mono text-slate-500">{u.username}</td>
                                            <td className="p-4"><Badge color={u.role === 'ADMIN' ? 'sky' : 'rose'}>{u.role}</Badge></td>
                                            <td className="p-4 text-slate-500">{u.venueName}</td>
                                            <td className="p-4 text-right">
                                                <button 
                                                    onClick={() => handlePasswordReset(u.venue, u.id)}
                                                    className="text-[9px] font-bold uppercase text-slate-400 hover:text-rose-500 flex items-center justify-end gap-1 ml-auto"
                                                >
                                                    <KeyRound size={12} /> Reset Pass
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </StealthPanel>
                </div>
            )}

             {/* TAB: SECURITY */}
             {activeTab === 'SECURITY' && (
                <div className="animate-in fade-in duration-300">
                    <div className="max-w-md mx-auto mt-10">
                        <StealthPanel title="Host Credentials" accentColor="#f43f5e">
                            <div className="space-y-4">
                                <p className="text-[10px] text-slate-500">
                                    Updating the Host Password will enforce a new login requirement for the System Administrator.
                                </p>
                                <Input 
                                    label="New System Password" 
                                    type="password"
                                    value={newHostPass} 
                                    onChange={e => setNewHostPass(e.target.value)} 
                                    placeholder="••••••••"
                                />
                                <Button 
                                    fullWidth 
                                    onClick={handleChangeHostPassword} 
                                    icon={ShieldCheck} 
                                    className="bg-rose-600 hover:bg-rose-700"
                                >
                                    Update Security Protocol
                                </Button>
                            </div>
                        </StealthPanel>
                    </div>
                </div>
            )}

            {/* Admin Management Modal */}
            <Modal 
                isOpen={!!adminModalVenue} 
                onClose={() => setAdminModalVenue(null)} 
                title={`Admin Access: ${adminModalVenue?.name}`}
            >
                <div className="space-y-6">
                    <div className="space-y-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
                        <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Grant New Access</h4>
                        <Input placeholder="DISPLAY NAME" value={adminName} onChange={e => setAdminName(e.target.value)} />
                        <Input placeholder="LOGIN USERNAME" value={adminUsername} onChange={e => setAdminUsername(e.target.value)} />
                        <Input type="password" placeholder="PASSWORD" value={adminPassword} onChange={e => setAdminPassword(e.target.value)} />
                        <Button fullWidth onClick={handleAddAdmin} icon={ShieldCheck}>Authorize Admin</Button>
                    </div>

                    <div>
                         <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-3">Authorized Personnel</h4>
                         <div className="space-y-2">
                             {adminModalVenue?.users.filter(u => u.role === 'ADMIN').map(admin => (
                                 <div key={admin.id} className="flex justify-between items-center p-3 border border-slate-100 rounded bg-white">
                                     <div>
                                         <p className="text-xs font-bold text-slate-900 uppercase">{admin.name}</p>
                                         <p className="text-[9px] text-slate-400 font-mono">USER: {admin.username}</p>
                                     </div>
                                     <Badge color="sky">ADMIN</Badge>
                                 </div>
                             ))}
                         </div>
                    </div>
                </div>
            </Modal>
        </div>
    );
};
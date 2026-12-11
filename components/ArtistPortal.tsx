import React, { useState, useRef, useEffect, useMemo } from 'react';
import { AppData, Artist } from '../types';
import { StealthPanel, Input, Button, Badge } from './Shared';
import { ArrowLeft, Ticket, Settings2, Download, Lock, AlertTriangle, FileDown, CheckSquare, Square, Clock, MapPin, Calendar, Info } from 'lucide-react';
import QRious from 'qrious';

interface PortalProps {
    artistId: number;
    data: AppData;
    setData: React.Dispatch<React.SetStateAction<AppData>>;
    onBack: () => void;
    isPublic?: boolean; // New prop to control visibility of navigation
    onAddGuest: (name: string) => Promise<unknown>;
}

export const ArtistPortal: React.FC<PortalProps> = ({ artistId, data, setData, onBack, isPublic = false, onAddGuest }) => {
    const artist = data.artists.find(a => a.id === artistId);
    const [guestName, setGuestName] = useState('');
    const [techItem, setTechItem] = useState('');
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isExpired, setIsExpired] = useState(false);

    useEffect(() => {
        // Check if event has started
        const eventStart = new Date(data.eventConfig.startTime);
        if (new Date() > eventStart) {
            setIsExpired(true);
        }
    }, [data.eventConfig.startTime]);

    // --- ASSIGNMENT & TIME LOGIC ---

    const assignmentInfo = useMemo(() => {
        const slotKey = Object.keys(data.assignments.artists).find(k => data.assignments.artists[k] === artistId);
        if (!slotKey) return null;
        
        // Format: ART-{ZoneID}-{Date}-{Index}
        const parts = slotKey.split('-');
        if (parts.length < 4) return null;

        const zoneId = parseInt(parts[1]);
        const index = parseInt(parts[parts.length - 1]);
        // Reconstruct date (might contain dashes)
        const dateStr = parts.slice(2, parts.length - 1).join('-');

        const zone = data.zones.find(z => z.id === zoneId);
        return { zone, date: dateStr, index };
    }, [data.assignments.artists, artistId, data.zones]);

    const timeSlot = useMemo(() => {
        if (!assignmentInfo || !assignmentInfo.zone) return "PENDING";
        const { zone, date, index } = assignmentInfo;
        
        const schedule = zone.schedule?.[date] || { start: zone.start, end: zone.end, customSlotCount: undefined };
        
        // Helper: Duration
        const getDuration = (start: string, end: string) => {
            const [sH, sM] = start.split(':').map(Number);
            const [eH, eM] = end.split(':').map(Number);
            let s = sH + sM / 60;
            let e = eH + eM / 60;
            if (e < s) e += 24;
            return e - s;
        };

        const totalHours = getDuration(schedule.start, schedule.end);
        
        // Calculate Slot Count
        let slotCount = 0;
        if (schedule.customSlotCount !== undefined) {
            slotCount = schedule.customSlotCount;
        } else {
            const slotDurationMins = data.venueDefaults.slotDuration || 60;
            slotCount = Math.max(1, Math.ceil((totalHours * 60) / slotDurationMins));
        }

        // Calculate Time Range
        // Index is 1-based from ID, so use index-1
        const [sH, sM] = schedule.start.split(':').map(Number);
        const [eH, eM] = schedule.end.split(':').map(Number);
        
        let startMins = sH * 60 + sM;
        let endMins = eH * 60 + eM;
        if (endMins < startMins) endMins += 24 * 60;

        const totalDurationMins = endMins - startMins;
        const slotDuration = totalDurationMins / slotCount;

        const myStart = startMins + (slotDuration * (index - 1));
        const myEnd = startMins + (slotDuration * index);

        const format = (m: number) => {
            let h = Math.floor(m / 60) % 24;
            let min = Math.floor(m % 60);
            return `${h.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
        };

        return `${format(myStart)} - ${format(myEnd)}`;

    }, [assignmentInfo, data.venueDefaults.slotDuration]);

    if (!artist) return <div>Artist not found</div>;

    if (isExpired) {
        return (
            <div className="absolute inset-0 bg-slate-900 z-50 flex items-center justify-center p-6 animate-in fade-in duration-500">
                <div className="max-w-md w-full bg-slate-800 border border-slate-700 p-8 rounded-2xl text-center shadow-2xl">
                    <div className="w-16 h-16 bg-rose-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
                        <Lock size={32} className="text-rose-500" />
                    </div>
                    <h2 className="text-2xl font-black uppercase text-white mb-2 tracking-tight">Access Terminated</h2>
                    <p className="text-slate-400 text-xs font-mono mb-8">
                        EVENT SEQUENCE INITIATED.<br/>
                        PORTAL LINK IS NO LONGER VALID.<br/>
                        PLEASE CONTACT STAGE MANAGER FOR ASSISTANCE.
                    </p>
                    <div className="p-4 bg-slate-900/50 rounded border border-slate-700 mb-6">
                        <p className="text-[10px] uppercase text-rose-500 font-bold tracking-widest flex items-center justify-center gap-2">
                             <AlertTriangle size={12} /> Security Protocol Active
                        </p>
                    </div>
                    {!isPublic && (
                        <Button onClick={onBack} variant="secondary" className="bg-white text-slate-900 hover:bg-slate-200 border-none w-full">
                            Return to Console
                        </Button>
                    )}
                </div>
            </div>
        );
    }

    // --- EVENT SPECIFIC GUEST LOGIC ---
    const currentGuests = data.guestLists[artistId] || [];
    const spotsLeft = artist.glAllowance - currentGuests.length;

    const addGuest = () => {
        if (!guestName || spotsLeft <= 0) return;
        // Each guest is its own document, so the artist portal never overwrites door check-ins.
        onAddGuest(guestName.toUpperCase()).catch(err => {
            console.error('Failed to add guest', err);
            alert('COULD NOT ADD GUEST. PLEASE TRY AGAIN.');
        });
        setGuestName('');
    };

    const addTech = () => {
        if (!techItem) return;
        setData(prev => ({
            ...prev,
            artists: prev.artists.map(a => a.id === artistId ? { ...a, techRider: [...a.techRider, techItem.toUpperCase()], submitted: true } : a)
        }));
        setTechItem('');
    };

    const toggleTechAcceptance = () => {
        setData(prev => ({
            ...prev,
            artists: prev.artists.map(a => a.id === artistId ? { ...a, techDefaultAccepted: !a.techDefaultAccepted, submitted: true } : a)
        }));
    };

    const exportCSV = () => {
        const headers = "Guest Name,Status,Access ID\n";
        const rows = currentGuests.map(g => `${g.name},${g.checkedIn ? 'CHECKED_IN' : 'PENDING'},${g.id}`).join("\n");
        const csvContent = "data:text/csv;charset=utf-8," + headers + rows;
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `${artist.name}_GUESTLIST.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const downloadTicket = (guestName: string, guestId: string) => {
        const canvas = canvasRef.current;
        if(!canvas) return;
        const ctx = canvas.getContext('2d');
        if(!ctx) return;

        const { primaryColor, secondaryColor, textColor, logoText } = data.ticketConfig;

        // Background
        ctx.fillStyle = primaryColor;
        ctx.fillRect(0,0,400,600);
        
        // Header Band
        ctx.fillStyle = secondaryColor;
        ctx.fillRect(0,0,400,100);

        // Border
        ctx.strokeStyle = secondaryColor;
        ctx.lineWidth = 10;
        ctx.strokeRect(5,5,390,590);

        // Logo
        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.font = '900 30px Inter';
        ctx.fillText(logoText.toUpperCase(), 200, 60);
        
        // Content
        ctx.textAlign = 'left';
        ctx.fillStyle = textColor; // Use text color for main content too, assuming contrast
        // Or default to white if background is dark, but let's stick to config
        
        ctx.font = 'bold 20px Inter';
        ctx.fillText('GUEST: ' + guestName, 40, 160);
        ctx.font = '14px Inter';
        ctx.fillText('HOST: ' + artist.name, 40, 190);
        ctx.fillText('EVENT: ' + data.eventConfig.name, 40, 220);
        ctx.fillText('DATE: ' + data.eventConfig.date, 40, 250);

        // QR Background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(90, 290, 220, 220);

        // QR
        const qr = new QRious({ value: `ID:${guestId}:${guestName}`, size: 200 });
        const img = new Image();
        img.src = qr.toDataURL();
        img.onload = () => {
            ctx.drawImage(img, 100, 300);
            
            // Trigger Download
            const link = document.createElement('a');
            link.download = `TICKET_${guestName}.png`;
            link.href = canvas.toDataURL();
            link.click();
        };
    };

    return (
        <div className="absolute inset-0 bg-slate-50 z-50 overflow-y-auto animate-in slide-in-from-bottom duration-300">
            <div className="max-w-4xl mx-auto pt-10 pb-20 px-6">
                <div className="text-center mb-8">
                    <h2 className="text-4xl font-black uppercase tracking-tighter text-slate-900 mb-2">Artist Portal</h2>
                    <p className="text-[10px] text-slate-400 uppercase tracking-[0.4em]">Decentralized Access System</p>
                    <p className="text-[10px] text-rose-500 font-bold mt-2 uppercase">Valid until: {new Date(data.eventConfig.startTime).toLocaleString()}</p>
                </div>

                {/* MISSION BRIEF */}
                {assignmentInfo && assignmentInfo.zone && (
                    <div className="grid grid-cols-2 gap-4 mb-8">
                        <div className="bg-slate-900 text-white p-5 rounded-2xl flex flex-col justify-between shadow-lg shadow-slate-300">
                            <div className="flex items-center gap-2 text-slate-400 mb-2">
                                <MapPin size={14} />
                                <span className="text-[10px] font-black uppercase tracking-wider">Assigned Stage</span>
                            </div>
                            <p className="text-2xl font-black uppercase tracking-tight truncate">{assignmentInfo.zone.name}</p>
                        </div>
                        <div className="bg-white text-slate-900 p-5 rounded-2xl flex flex-col justify-between border border-slate-200 shadow-sm">
                            <div className="flex items-center gap-2 text-slate-400 mb-2">
                                <Clock size={14} />
                                <span className="text-[10px] font-black uppercase tracking-wider">Set Time</span>
                            </div>
                            <p className="text-2xl font-black font-mono tracking-tight text-sky-600">{timeSlot}</p>
                            <div className="flex items-center gap-1 mt-1">
                                <Calendar size={10} className="text-slate-400"/>
                                <span className="text-[9px] font-bold text-slate-400 uppercase">{new Date(assignmentInfo.date).toLocaleDateString()}</span>
                            </div>
                        </div>
                    </div>
                )}

                <StealthPanel className="p-10 space-y-10 border-slate-300 shadow-xl">
                    <div className="flex justify-between items-end border-b border-slate-100 pb-6">
                        <div>
                            <h3 className="text-3xl font-black uppercase text-slate-900 mb-1">{artist.name}</h3>
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Active Connection</p>
                            </div>
                        </div>
                        <div className="text-right">
                             <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Guest Spots</p>
                             <p className="text-4xl font-black text-slate-900">{spotsLeft}</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-16">
                        {/* Guestlist */}
                        <div className="space-y-6">
                            <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                                <Ticket size={16} />
                                <h4 className="text-xs font-black uppercase tracking-widest">Guestlist Management</h4>
                            </div>
                            
                            <div className="flex gap-2">
                                <Input 
                                    value={guestName} 
                                    onChange={e => setGuestName(e.target.value)} 
                                    placeholder="FULL NAME" 
                                    disabled={spotsLeft <= 0}
                                />
                                <Button onClick={addGuest} disabled={spotsLeft <= 0}>ADD</Button>
                            </div>

                            <div className="space-y-2">
                                {currentGuests.map(g => (
                                    <div key={g.id} className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm flex justify-between items-center group">
                                        <span className="font-bold uppercase text-xs">{g.name}</span>
                                        <div className="flex gap-2">
                                            <button 
                                                onClick={() => downloadTicket(g.name, g.id)}
                                                className="text-slate-400 hover:text-sky-600 transition-colors"
                                                title="Download Ticket"
                                            >
                                                <Download size={14} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            
                            {currentGuests.length > 0 && (
                                <button onClick={exportCSV} className="text-[10px] font-bold text-slate-400 hover:text-emerald-600 flex items-center gap-1 uppercase">
                                    <FileDown size={12} /> Export CSV
                                </button>
                            )}
                        </div>

                        {/* Tech Rider */}
                        <div className="space-y-6">
                             <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                                <Settings2 size={16} />
                                <h4 className="text-xs font-black uppercase tracking-widest">Technical Rider</h4>
                            </div>

                            {/* Standard Setup Section */}
                            {assignmentInfo && assignmentInfo.zone && (
                                <div className={`border p-4 rounded-lg space-y-3 transition-colors ${artist.techDefaultAccepted ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200'}`}>
                                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase">
                                        <Badge color={artist.techDefaultAccepted ? 'emerald' : 'sky'}>{assignmentInfo.zone.name}</Badge>
                                        <span className={artist.techDefaultAccepted ? 'text-emerald-600' : 'text-slate-400'}>Standard Setup</span>
                                    </div>
                                    
                                    {assignmentInfo.zone.defaultTechSpec ? (
                                        <>
                                            <p className={`text-xs font-mono whitespace-pre-wrap ${artist.techDefaultAccepted ? 'text-emerald-800' : 'text-slate-700'}`}>{assignmentInfo.zone.defaultTechSpec}</p>
                                            <div 
                                                className="flex items-center gap-3 cursor-pointer pt-2 mt-2 border-t border-black/5"
                                                onClick={toggleTechAcceptance}
                                            >
                                                {artist.techDefaultAccepted ? (
                                                    <CheckSquare className="text-emerald-600" size={20} />
                                                ) : (
                                                    <Square className="text-slate-300" size={20} />
                                                )}
                                                <span className={`text-[10px] font-bold uppercase ${artist.techDefaultAccepted ? 'text-emerald-700' : 'text-slate-500'}`}>
                                                    I agree to this standard setup
                                                </span>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="flex items-center gap-2 text-slate-400 italic text-[10px]">
                                            <Info size={12} />
                                            No standard tech specs available for this stage.
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Custom Requirements - ONLY VISIBLE IF NOT ACCEPTED */}
                            {!artist.techDefaultAccepted && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                    <p className="text-[10px] text-slate-400 italic">
                                        Please list any specific requirements not covered by the standard setup.
                                    </p>
                                    <div className="flex gap-2">
                                        <Input 
                                            value={techItem} 
                                            onChange={e => setTechItem(e.target.value)} 
                                            placeholder="ITEM (E.G. CDJ-3000)" 
                                        />
                                        <Button onClick={addTech} variant="secondary" className="bg-slate-100">Add</Button>
                                    </div>
                                    
                                    <div className="flex flex-wrap gap-2">
                                        {artist.techRider.map((item, i) => (
                                            <Badge key={i} color="slate">{item}</Badge>
                                        ))}
                                    </div>
                                </div>
                            )}
                            
                            {artist.techDefaultAccepted && (
                                <div className="p-3 bg-emerald-100/50 border border-emerald-100 rounded text-center text-[10px] font-bold text-emerald-600 uppercase flex items-center justify-center gap-2">
                                    <CheckSquare size={14} /> Setup Confirmed
                                </div>
                            )}
                        </div>
                    </div>
                </StealthPanel>
                
                {/* Only show Back button if NOT in public mode */}
                {!isPublic && (
                    <div className="mt-10 text-center">
                        <button onClick={onBack} className="text-slate-400 hover:text-slate-900 font-bold text-xs uppercase flex items-center gap-2 mx-auto transition-colors">
                            <ArrowLeft size={14} /> Zurück zur Veranstaltung
                        </button>
                    </div>
                )}

                {/* Hidden Canvas for generation */}
                <canvas ref={canvasRef} width={400} height={600} className="hidden" />
            </div>
        </div>
    );
};
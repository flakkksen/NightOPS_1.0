import React, { useState, useRef } from 'react';
import { AppData, Guest, VenueUser } from '../types';
import { StealthPanel, Button, Badge } from './Shared';
import { Scan, CheckCircle2, LogOut, Upload, XCircle, Search } from 'lucide-react';
import jsQR from 'jsqr';

interface DoorProps {
    data: AppData;
    setData: React.Dispatch<React.SetStateAction<AppData>>;
    currentUser?: VenueUser | null;
}

export const Door: React.FC<DoorProps> = ({ data, setData, currentUser }) => {
    const [scanning, setScanning] = useState(false);
    const [scanResult, setScanResult] = useState<'idle' | 'success' | 'error'>('idle');
    const [scannedMessage, setScannedMessage] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    
    // File Input Ref for Real Scanning
    const fileInputRef = useRef<HTMLInputElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Flatten guest lists from Event-Specific Data
    const guests = Object.entries(data.guestLists).flatMap(([artistId, list]) => {
        const guestList = list as Guest[];
        const artist = data.artists.find(a => a.id === parseInt(artistId));
        return guestList.map(g => ({
            ...g,
            artistName: artist ? artist.name : 'UNKNOWN ARTIST',
            artistId: parseInt(artistId)
        }));
    });

    const checkedInCount = guests.filter(g => g.checkedIn).length;

    // Filter Logic
    const filteredGuests = guests.filter(g => 
        g.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        g.artistName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.id.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleCheckIn = (guestId: string) => {
        // Find which artist this guest belongs to
        const artistIdEntry = Object.entries(data.guestLists).find(([_, list]) => (list as Guest[]).some(g => g.id === guestId));
        
        if (artistIdEntry) {
            const [artistIdStr, list] = artistIdEntry;
            const guestList = list as Guest[];
            const artistId = parseInt(artistIdStr);
            
            setData(prev => ({
                ...prev,
                guestLists: {
                    ...prev.guestLists,
                    [artistId]: guestList.map(g => g.id === guestId ? { ...g, checkedIn: true } : g)
                }
            }));
        }
    };

    // --- REAL SCAN LOGIC ---
    const triggerFileUpload = () => {
        fileInputRef.current?.click();
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setScanning(true);
        setScanResult('idle');
        setScannedMessage('Analyzing Image...');

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = canvasRef.current;
                if (!canvas) return;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;

                // Set canvas dimensions to image dimensions
                canvas.width = img.width;
                canvas.height = img.height;
                ctx.drawImage(img, 0, 0);

                // Get Image Data for jsQR
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const code = jsQR(imageData.data, imageData.width, imageData.height);

                if (code) {
                    // QR FORMAT: "ID:{guestId}:{guestName}"
                    const parts = code.data.split(':');
                    if (parts.length >= 3 && parts[0] === 'ID') {
                        const guestId = parts[1];
                        const guestName = parts[2];
                        
                        // Find Guest
                        const guest = guests.find(g => g.id === guestId);
                        if (guest) {
                            if (guest.checkedIn) {
                                setScanResult('error');
                                setScannedMessage(`ALREADY INSIDE: ${guest.name}`);
                            } else {
                                handleCheckIn(guestId);
                                setScanResult('success');
                                setScannedMessage(`GRANTED: ${guest.name}`);
                            }
                        } else {
                            setScanResult('error');
                            setScannedMessage('INVALID TICKET');
                        }
                    } else {
                        setScanResult('error');
                        setScannedMessage('INVALID FORMAT');
                    }
                } else {
                    setScanResult('error');
                    setScannedMessage('NO QR CODE FOUND');
                }
                setScanning(false);
            };
            img.src = event.target?.result as string;
        };
        reader.readAsDataURL(file);
        
        // Reset Input
        e.target.value = ''; 
    };

    // --- MOCK SCAN LOGIC (Legacy/Backup) ---
    const simulateScan = () => {
        setScanning(true);
        setScanResult('idle');
        setTimeout(() => {
            setScanning(false);
            // Auto check in first unchecked for demo
            const unchecked = guests.find(g => !g.checkedIn);
            if(unchecked) {
                handleCheckIn(unchecked.id);
                setScanResult('success');
                setScannedMessage(`MOCK: ${unchecked.name}`);
            } else {
                setScanResult('error');
                setScannedMessage('MOCK: LIST EMPTY');
            }
        }, 1500);
    };

    return (
        <div className="max-w-7xl mx-auto pb-20 animate-in fade-in duration-500">
             <div className="flex justify-between items-end mb-8">
                <div>
                    <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">/ Door_Terminal</h2>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                        Agent: {currentUser?.name || 'UNKNOWN'}
                    </p>
                </div>
                <div className="bg-slate-900 text-white p-4 rounded-xl shadow-lg flex flex-col items-center min-w-[140px]">
                    <p className="text-[8px] font-black uppercase text-sky-400 mb-1 tracking-widest">Checked_In</p>
                    <p className="text-3xl font-black font-mono tracking-tighter">{checkedInCount} <span className="text-slate-600 text-xl">/ {guests.length}</span></p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Scanner Interface */}
                <StealthPanel className="lg:col-span-1 flex flex-col items-center justify-center min-h-[400px] relative overflow-hidden bg-slate-900 border-slate-800">
                    {scanning && <div className="scan-line"></div>}
                    
                    <div className="w-56 h-56 border-2 border-slate-700 bg-slate-800/50 rounded-3xl flex items-center justify-center mb-8 relative overflow-hidden">
                        {scanResult === 'success' && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-emerald-500/20 backdrop-blur-sm text-emerald-400 animate-in zoom-in duration-300">
                                <CheckCircle2 size={64} className="mb-2" />
                                <span className="font-black text-xl tracking-widest">GRANTED</span>
                            </div>
                        )}
                        {scanResult === 'error' && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-rose-500/20 backdrop-blur-sm text-rose-400 animate-in zoom-in duration-300">
                                <XCircle size={64} className="mb-2" />
                                <span className="font-black text-xl tracking-widest">DENIED</span>
                            </div>
                        )}
                        {scanResult === 'idle' && (
                            <Scan size={64} className={`text-slate-600 ${scanning ? 'animate-pulse text-sky-500' : ''}`} />
                        )}
                    </div>

                    {scannedMessage && (
                        <p className={`text-xs font-bold uppercase mb-4 tracking-widest ${scanResult === 'success' ? 'text-emerald-400' : scanResult === 'error' ? 'text-rose-400' : 'text-slate-400'}`}>
                            {scannedMessage}
                        </p>
                    )}

                    <div className="flex flex-col gap-3 w-full px-8">
                        <Button onClick={triggerFileUpload} className="w-full bg-sky-500 hover:bg-sky-600 text-white border-none" icon={Upload} disabled={scanning}>
                            {scanning ? 'PROCESSING...' : 'UPLOAD QR IMAGE'}
                        </Button>
                        <Button onClick={simulateScan} variant="ghost" className="text-slate-600 hover:text-slate-400 text-[9px]" disabled={scanning}>
                            Simulate Scan (Test)
                        </Button>
                    </div>

                    {/* Hidden Input for File Upload */}
                    <input 
                        type="file" 
                        accept="image/*" 
                        ref={fileInputRef} 
                        onChange={handleFileUpload} 
                        className="hidden" 
                    />
                    {/* Hidden Canvas for Image Processing */}
                    <canvas ref={canvasRef} className="hidden" />
                </StealthPanel>

                {/* Guest List */}
                <StealthPanel className="lg:col-span-2 overflow-hidden flex flex-col p-0">
                    <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row justify-between items-center gap-4">
                        <h3 className="text-xs font-black uppercase text-slate-500 tracking-widest whitespace-nowrap">Live Guest Manifest</h3>
                        <div className="relative w-full md:max-w-xs">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                            <input 
                                type="text"
                                placeholder="SEARCH NAME OR ARTIST..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 text-[10px] font-bold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-200 uppercase placeholder:text-slate-300"
                            />
                        </div>
                    </div>
                    <div className="overflow-y-auto max-h-[400px]">
                        <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-400 font-black uppercase sticky top-0">
                                <tr>
                                    <th className="p-4">Identified Guest</th>
                                    <th className="p-4">Affiliation</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4 text-right">Auth</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredGuests.map(g => (
                                    <tr key={g.id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold uppercase">{g.name}</td>
                                        <td className="p-4 text-slate-400 font-mono text-[10px]">{g.artistName}</td>
                                        <td className="p-4">
                                            {g.checkedIn ? 
                                                <Badge color="emerald">Inside</Badge> : 
                                                <Badge color="slate">Pending</Badge>
                                            }
                                        </td>
                                        <td className="p-4 text-right">
                                            {!g.checkedIn && (
                                                <button onClick={() => handleCheckIn(g.id)} className="text-sky-600 hover:text-sky-800 font-bold text-[10px] uppercase underline decoration-2 underline-offset-2">
                                                    Manual Verify
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                {filteredGuests.length === 0 && (
                                    <tr><td colSpan={4} className="p-8 text-center text-slate-400 font-bold uppercase text-[10px]">No Guests Found</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </StealthPanel>
            </div>
        </div>
    );
};
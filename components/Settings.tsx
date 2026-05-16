import React, { useState } from 'react';
import { AppData } from '../types';
import { StealthPanel, Input, Button } from './Shared';
import { Map, Plus } from 'lucide-react';

interface SettingsProps {
    data: AppData;
    setData: React.Dispatch<React.SetStateAction<AppData>>;
}

export const Settings: React.FC<SettingsProps> = ({ data, setData }) => {
    
    const addZone = (type: 'FLOOR' | 'BAR') => {
        setData(prev => ({
            ...prev,
            zones: [...prev.zones, {
                id: Date.now(),
                name: type === 'FLOOR' ? 'NEW_STAGE' : 'NEW_SERVICE',
                active: false,
                start: type === 'FLOOR' ? '23:00' : '22:00',
                end: '06:00',
                type,
                capacity: type === 'FLOOR' ? 200 : undefined,
                minStaff: type === 'BAR' ? 2 : undefined,
                defaultTechSpec: ''
            }]
        }));
    };

    const updateZone = (id: number, field: string, val: any) => {
        setData(prev => ({
            ...prev,
            zones: prev.zones.map(z => z.id === id ? { ...z, [field]: val } : z)
        }));
    };

    return (
        <div className="max-w-5xl mx-auto pb-20 animate-in fade-in duration-500">
             <div className="flex items-center gap-3 mb-10">
                <Map className="text-slate-900" />
                <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">/ Venue_Topology (Admin Access)</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Global Rules */}
                <StealthPanel title="Global Planning Rules" accentColor="#0ea5e9" className="h-fit">
                    <div className="grid grid-cols-2 gap-6">
                        <Input 
                            label="Slot Duration (min)" 
                            type="number" 
                            value={data.venueDefaults.slotDuration} 
                            onChange={e => setData(prev => ({ ...prev, venueDefaults: { ...prev.venueDefaults, slotDuration: parseFloat(e.target.value) } }))} 
                            className="font-mono" 
                        />
                        <Input 
                            label="Max Shift (h)" 
                            type="number" 
                            value={data.venueDefaults.shiftLength} 
                            onChange={e => {
                                 setData(prev => ({ ...prev, venueDefaults: { ...prev.venueDefaults, shiftLength: parseFloat(e.target.value)}}))
                            }} 
                            className="font-mono" 
                        />
                    </div>
                </StealthPanel>

                {/* Stage Setup */}
                <StealthPanel className="relative">
                    <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-3">
                        <h3 className="text-xs font-black uppercase text-slate-900 tracking-widest">Stage Setup</h3>
                        <button onClick={() => addZone('FLOOR')} className="text-[10px] text-sky-600 hover:text-sky-800 font-black uppercase flex items-center gap-1">
                            <Plus size={10} /> New Floor
                        </button>
                    </div>
                    <div className="space-y-4">
                        {data.zones.filter(z => z.type === 'FLOOR').map(f => (
                            <div key={f.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg group hover:border-sky-300 transition-colors">
                                <div className="flex justify-between items-center mb-2">
                                    <input 
                                        value={f.name} 
                                        onChange={e => updateZone(f.id, 'name', e.target.value)} 
                                        className="bg-transparent font-black text-[10px] uppercase text-slate-700 outline-none w-1/2" 
                                    />
                                    <div className="flex items-center gap-2">
                                        <span className="text-[8px] font-mono text-slate-400 uppercase">CAP</span>
                                        <input 
                                            type="number" 
                                            value={f.capacity} 
                                            onChange={e => updateZone(f.id, 'capacity', parseInt(e.target.value))} 
                                            className="w-12 bg-white border border-slate-200 text-center text-[10px] font-mono rounded" 
                                        />
                                    </div>
                                </div>
                                <div>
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

                {/* Bar Setup */}
                 <StealthPanel className="col-span-full">
                    <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-3">
                        <h3 className="text-xs font-black uppercase text-slate-900 tracking-widest">Service Units</h3>
                        <button onClick={() => addZone('BAR')} className="text-[10px] text-rose-500 hover:text-rose-700 font-black uppercase flex items-center gap-1">
                            <Plus size={10} /> New Bar
                        </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                        {data.zones.filter(z => z.type === 'BAR').map(b => (
                            <div key={b.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex justify-between items-center mb-2">
                                    <input 
                                        value={b.name} 
                                        onChange={e => updateZone(b.id, 'name', e.target.value)} 
                                        className="bg-transparent font-black text-[11px] uppercase text-rose-500 outline-none w-2/3" 
                                    />
                                    <input 
                                        type="number" 
                                        value={b.minStaff} 
                                        onChange={e => updateZone(b.id, 'minStaff', parseInt(e.target.value))} 
                                        className="w-10 h-8 bg-white border border-slate-200 text-center text-[10px] font-mono rounded font-bold" 
                                    />
                                </div>
                                <p className="text-[7px] text-slate-400 font-black uppercase tracking-wider">Min Agents Required</p>
                            </div>
                        ))}
                    </div>
                </StealthPanel>
            </div>
        </div>
    );
};
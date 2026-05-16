import React from 'react';
import { StealthPanel } from './Shared';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, ShieldCheck, Server, TrendingUp, Users, DollarSign } from 'lucide-react';

const data = [
  { name: '22:00', revenue: 1200, costs: 800 },
  { name: '23:00', revenue: 2500, costs: 1200 },
  { name: '00:00', revenue: 4800, costs: 2200 },
  { name: '01:00', revenue: 8500, costs: 2600 },
  { name: '02:00', revenue: 12000, costs: 2800 },
  { name: '03:00', revenue: 10500, costs: 2800 },
  { name: '04:00', revenue: 6000, costs: 2500 },
  { name: '05:00', revenue: 3000, costs: 2000 },
];

export const Dashboard: React.FC = () => {
  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight mb-1">/ Management_Intelligence</h2>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">System Integrity: Optimal</p>
        </div>
        <div className="flex gap-2">
            <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
                <Activity size={12} /> LIVE FEED
            </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StealthPanel className="md:col-span-2 relative overflow-hidden" title="Revenue Stream vs. OpEx">
            <div className="absolute top-6 right-6 flex gap-4">
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-sky-500 rounded-full"></span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Revenue</span>
                </div>
                <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-rose-500 rounded-full"></span>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Costs</span>
                </div>
            </div>
            <div className="h-[300px] w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data}>
                    <defs>
                        <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.1}/>
                        <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.1}/>
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0}/>
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#94a3b8'}} />
                    <Tooltip 
                        contentStyle={{backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', fontSize: '12px'}}
                        itemStyle={{color: '#fff'}}
                    />
                    <Area type="monotone" dataKey="revenue" stroke="#0ea5e9" strokeWidth={3} fillOpacity={1} fill="url(#colorRev)" />
                    <Area type="monotone" dataKey="costs" stroke="#f43f5e" strokeWidth={3} fillOpacity={1} fill="url(#colorCost)" />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </StealthPanel>

        <div className="space-y-6">
            <StealthPanel accentColor="#10b981">
                <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-bold text-slate-500 uppercase">Net Profit (Est)</h4>
                    <TrendingUp size={16} className="text-emerald-500" />
                </div>
                <p className="text-3xl font-black text-slate-900 tracking-tight">€ 24,500</p>
                <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-4">
                    <div>
                        <p className="text-[9px] text-slate-400 uppercase font-bold mb-1">Ticket Sales</p>
                        <p className="font-mono text-xs font-bold text-slate-700">89%</p>
                    </div>
                    <div>
                        <p className="text-[9px] text-slate-400 uppercase font-bold mb-1">Bar Sales</p>
                        <p className="font-mono text-xs font-bold text-slate-700">114%</p>
                    </div>
                </div>
            </StealthPanel>

            <StealthPanel accentColor="#8b5cf6">
                <div className="flex items-center justify-between mb-4">
                     <h4 className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Health Monitor</h4>
                     <Server size={14} className="text-violet-500" />
                </div>
                <div className="space-y-3 font-mono text-[10px]">
                     <div className="flex justify-between items-center bg-slate-50 p-2 rounded border border-slate-100">
                         <span className="text-slate-600">DOM_VALIDATION</span>
                         <span className="text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100 flex items-center gap-1">
                             <ShieldCheck size={10} /> SECURE
                         </span>
                     </div>
                     <div className="flex justify-between items-center bg-slate-50 p-2 rounded border border-slate-100">
                         <span className="text-slate-600">TICKET_ENGINE</span>
                         <span className="text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100 flex items-center gap-1">
                            <Activity size={10} /> READY
                         </span>
                     </div>
                     <div className="flex justify-between items-center bg-slate-50 p-2 rounded border border-slate-100">
                         <span className="text-slate-600">STAFF_RATIO</span>
                         <span className="text-amber-600 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-100 flex items-center gap-1">
                            <Users size={10} /> CHECK
                         </span>
                     </div>
                </div>
            </StealthPanel>
        </div>
      </div>
    </div>
  );
};
import React, { useState } from 'react';
import { VenueProfile } from '../types';
import { Button, Input, StealthPanel, Badge } from './Shared';
import { Lock, ChevronRight, ShieldCheck, Terminal } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LoginProps {
    venues: VenueProfile[];
    onLogin: (venueId: string | 'HOST', username: string, pass: string) => void;
}

export const Login: React.FC<LoginProps> = ({ venues, onLogin }) => {
    const [selectedPortal, setSelectedPortal] = useState<string>(''); // '' = Selection, 'HOST' = Host, 'V-ID' = Venue
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleLogin = () => {
        if(!username || !password) {
            setError('CREDENTIALS_MISSING');
            return;
        }
        onLogin(selectedPortal, username, password);
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: { staggerChildren: 0.1 }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
    };

    // 1. Portal Selection Screen (Simulates navigating to a specific URL)
    if (selectedPortal === '') {
        return (
            <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-white relative overflow-hidden">
                {/* Background Details */}
                <div className="absolute inset-0 z-0">
                    <img 
                        src="https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=2070&auto=format&fit=crop" 
                        alt="Background" 
                        className="w-full h-full object-cover opacity-10"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent" />
                </div>
                
                <div className="scan-line opacity-20"></div>
                
                <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="mb-10 text-center z-10"
                >
                     <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-slate-900 font-black text-3xl mx-auto mb-6 shadow-[0_0_40px_rgba(255,255,255,0.2)]">N</div>
                     <h1 className="text-3xl font-black uppercase tracking-tighter">Night Ops System</h1>
                     <p className="text-[10px] uppercase tracking-[0.4em] text-slate-400 font-bold mt-2">Secure Access Gateway</p>
                </motion.div>

                <motion.div 
                    variants={containerVariants}
                    initial="hidden"
                    animate="show"
                    className="w-full max-w-md space-y-4 z-10"
                >
                    <motion.p variants={itemVariants} className="text-center text-[10px] font-mono text-slate-500 mb-2">SELECT ACCESS NODE</motion.p>
                    
                    <motion.button 
                        variants={itemVariants}
                        onClick={() => setSelectedPortal('HOST')}
                        className="w-full bg-slate-900/80 backdrop-blur-md hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 p-4 rounded-xl flex items-center justify-between group transition-all"
                    >
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-emerald-500/10 rounded-lg flex items-center justify-center text-emerald-500 group-hover:bg-emerald-500 group-hover:text-white transition-colors">
                                <ShieldCheck size={20} />
                            </div>
                            <div className="text-left">
                                <p className="font-black uppercase text-sm">Host Administration</p>
                                <p className="text-[9px] text-slate-400 font-mono">ROOT ACCESS // SYSTEM WIDE</p>
                            </div>
                        </div>
                        <ChevronRight className="text-slate-600 group-hover:text-white transition-colors" />
                    </motion.button>

                    <motion.div variants={itemVariants} className="border-t border-slate-800/50 my-4"></motion.div>

                    {venues.map(v => (
                         <motion.button 
                            variants={itemVariants}
                            key={v.id}
                            onClick={() => setSelectedPortal(v.id)}
                            className="w-full bg-slate-900/80 backdrop-blur-md hover:bg-slate-800 border border-slate-800 hover:border-sky-500/50 p-4 rounded-xl flex items-center justify-between group transition-all"
                        >
                            <div className="flex items-center gap-4">
                                <div className="w-10 h-10 bg-sky-500/10 rounded-lg flex items-center justify-center text-sky-500 group-hover:bg-sky-500 group-hover:text-white transition-colors overflow-hidden relative">
                                    {v.imageUrl ? (
                                        <>
                                            <img src={v.imageUrl} alt={v.name} className="absolute inset-0 w-full h-full object-cover opacity-20 group-hover:opacity-40 transition-opacity" />
                                            <Terminal size={20} className="relative z-10" />
                                        </>
                                    ) : (
                                        <Terminal size={20} />
                                    )}
                                </div>
                                <div className="text-left">
                                    <p className="font-black uppercase text-sm">{v.name}</p>
                                    <p className="text-[9px] text-slate-400 font-mono">{v.location}</p>
                                </div>
                            </div>
                            <ChevronRight className="text-slate-600 group-hover:text-white transition-colors" />
                        </motion.button>
                    ))}
                </motion.div>
            </div>
        );
    }

    const targetVenue = venues.find(v => v.id === selectedPortal);

    // 2. Login Form
    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 relative overflow-hidden">
             {/* Background Details */}
             <div className="absolute inset-0 z-0">
                {targetVenue?.imageUrl ? (
                    <img 
                        src={targetVenue.imageUrl} 
                        alt="Background" 
                        className="w-full h-full object-cover opacity-20 blur-sm scale-110"
                    />
                ) : (
                    <img 
                        src="https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=2070&auto=format&fit=crop" 
                        alt="Background" 
                        className="w-full h-full object-cover opacity-10 blur-sm scale-110"
                    />
                )}
                
                <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" />
            </div>

            <button 
                onClick={() => { setSelectedPortal(''); setError(''); setUsername(''); setPassword(''); }}
                className="absolute top-6 left-6 text-slate-400 hover:text-white text-xs font-bold uppercase flex items-center gap-2 z-10 transition-colors"
            >
                ← Back to Node Select
            </button>

            <AnimatePresence>
                <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                    className="w-full max-w-sm bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-8 shadow-2xl z-10"
                >
                    <div className="text-center mb-8">
                        {selectedPortal === 'HOST' ? (
                            <Badge color="emerald">HOST TERMINAL</Badge>
                        ) : (
                            <Badge color="sky">{targetVenue?.name}</Badge>
                        )}
                        <h2 className="text-2xl font-black uppercase text-white mt-4">Authorized Login</h2>
                    </div>

                    <div className="space-y-4">
                        <Input 
                            placeholder="USERNAME" 
                            value={username} 
                            onChange={e => setUsername(e.target.value)} 
                            className="bg-white/5 border-white/10 text-white placeholder:text-slate-500 focus:border-white/30"
                        />
                        <Input 
                            type="password"
                            placeholder="PASSWORD" 
                            value={password} 
                            onChange={e => setPassword(e.target.value)} 
                            className="bg-white/5 border-white/10 text-white placeholder:text-slate-500 focus:border-white/30"
                        />
                        
                        {error && (
                            <motion.div 
                                initial={{ opacity: 0, height: 0 }} 
                                animate={{ opacity: 1, height: 'auto' }} 
                                className="p-3 bg-rose-500/10 border border-rose-500/30 rounded text-[10px] text-rose-400 font-bold text-center"
                            >
                                ACCESS DENIED: {error}
                            </motion.div>
                        )}

                        <Button onClick={handleLogin} fullWidth icon={Lock} className="mt-4 bg-white text-slate-950 hover:bg-slate-200">
                            Authenticate
                        </Button>
                    </div>

                    <div className="mt-8 text-center border-t border-white/10 pt-6">
                        <p className="text-[9px] text-emerald-400/80 font-mono">SECURE CONNECTION ESTABLISHED</p>
                        <p className="text-[9px] text-slate-500 font-mono mt-1">SESSION ID: {Date.now().toString(36).toUpperCase()}</p>
                    </div>
                </motion.div>
            </AnimatePresence>
        </div>
    );
};
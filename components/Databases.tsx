import React, { useState } from 'react';
import { AppData, Artist, Staff } from '../types';
import { StealthPanel, Input, Button, Badge } from './Shared';
import { UserPlus, Briefcase, Zap, Mail, Phone, Link as LinkIcon, Pencil, Trash2, X, Save } from 'lucide-react';

interface DBProps {
    data: AppData;
    setData: React.Dispatch<React.SetStateAction<AppData>>;
    type: 'ARTIST' | 'STAFF';
}

export const DatabaseView: React.FC<DBProps> = ({ data, setData, type }) => {
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    
    // Form States
    const [name, setName] = useState('');
    const [roleGenre, setRoleGenre] = useState('');
    const [wage, setWage] = useState('');

    // Extra Fields for Artists
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [socialLink, setSocialLink] = useState('');

    const resetForm = () => {
        setName(''); setRoleGenre(''); setWage(''); 
        setEmail(''); setPhone(''); setSocialLink('');
        setEditingId(null);
        setShowForm(false);
    };

    const handleEdit = (item: Artist | Staff) => {
        setEditingId(item.id);
        setName(item.name);
        setWage(item.wage.toString());
        
        if (type === 'ARTIST') {
            const a = item as Artist;
            setRoleGenre(a.genre);
            setEmail(a.email || '');
            setPhone(a.phone || '');
            setSocialLink(a.socialLink || '');
        } else {
            const s = item as Staff;
            setRoleGenre(s.role);
        }
        setShowForm(true);
    };

    const handleDelete = (id: number) => {
        if (!window.confirm("CONFIRM DELETION: This record will be permanently removed.")) return;

        if (type === 'ARTIST') {
            setData(prev => ({ ...prev, artists: prev.artists.filter(a => a.id !== id) }));
        } else {
            setData(prev => ({ ...prev, staff: prev.staff.filter(s => s.id !== id) }));
        }
    };

    const handleSave = () => {
        if (!name || !wage) return;
        
        const numericWage = parseFloat(wage);

        // UPDATE EXISTING
        if (editingId) {
            if (type === 'ARTIST') {
                setData(prev => ({
                    ...prev,
                    artists: prev.artists.map(a => a.id === editingId ? {
                        ...a,
                        name: name.toUpperCase().replace(/\s/g, '_'),
                        genre: roleGenre.toUpperCase() || 'TECHNO',
                        wage: numericWage,
                        email: email || undefined,
                        phone: phone || undefined,
                        socialLink: socialLink || undefined
                    } : a)
                }));
            } else {
                setData(prev => ({
                    ...prev,
                    staff: prev.staff.map(s => s.id === editingId ? {
                        ...s,
                        name: name.toUpperCase().replace(/\s/g, '_'),
                        role: roleGenre.toUpperCase() || 'GENERAL',
                        wage: numericWage
                    } : s)
                }));
            }
        } 
        // CREATE NEW
        else {
            if (type === 'ARTIST') {
                const newArtist: Artist = {
                    id: Date.now(),
                    name: name.toUpperCase().replace(/\s/g, '_'),
                    genre: roleGenre.toUpperCase() || 'TECHNO',
                    wage: numericWage,
                    glAllowance: 2,
                    guests: [],
                    techRider: [],
                    techDefaultAccepted: false,
                    submitted: false,
                    email: email || undefined,
                    phone: phone || undefined,
                    socialLink: socialLink || undefined
                };
                setData(prev => ({ ...prev, artists: [...prev.artists, newArtist] }));
            } else {
                const newStaff: Staff = {
                    id: Date.now(),
                    name: name.toUpperCase().replace(/\s/g, '_'),
                    role: roleGenre.toUpperCase() || 'GENERAL',
                    wage: numericWage
                };
                setData(prev => ({ ...prev, staff: [...prev.staff, newStaff] }));
            }
        }
        
        resetForm();
    };

    return (
        <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500">
            <div className="flex justify-between items-end">
                <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
                    / {type === 'ARTIST' ? 'Artist_Vault' : 'Personnel_Matrix'}
                </h2>
                {!showForm && (
                    <Button onClick={() => setShowForm(true)} icon={UserPlus}>
                        Register {type === 'ARTIST' ? 'Alias' : 'Agent'}
                    </Button>
                )}
            </div>

            {showForm && (
                <StealthPanel title={editingId ? "Update Record Protocol" : "New Record Entry"} className="bg-slate-50 border-slate-300">
                    <div className="space-y-4">
                        {/* Primary Info */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <Input label={type === 'ARTIST' ? 'Alias' : 'Name'} value={name} onChange={e => setName(e.target.value)} placeholder="ENTER_NAME" />
                            <Input label={type === 'ARTIST' ? 'Genre' : 'Specialization'} value={roleGenre} onChange={e => setRoleGenre(e.target.value)} placeholder={type === 'ARTIST' ? 'TECHNO' : 'BAR / SEC'} />
                            <Input label={type === 'ARTIST' ? 'Std. Fee (€)' : 'Wage/Hr (€)'} type="number" value={wage} onChange={e => setWage(e.target.value)} />
                        </div>

                        {/* Extra Fields (Artist Only) */}
                        {type === 'ARTIST' && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-slate-200">
                                <div className="relative">
                                    <Input label="Email (Optional)" value={email} onChange={e => setEmail(e.target.value)} placeholder="booking@artist.com" />
                                </div>
                                <div className="relative">
                                    <Input label="Phone (Optional)" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+49..." />
                                </div>
                                <div className="relative">
                                    <Input label="Social / EPK (Optional)" value={socialLink} onChange={e => setSocialLink(e.target.value)} placeholder="https://..." />
                                </div>
                            </div>
                        )}

                        <div className="flex justify-end pt-2 gap-3">
                            <Button onClick={resetForm} variant="secondary" icon={X}>Cancel</Button>
                            <Button onClick={handleSave} className="bg-emerald-600 hover:bg-emerald-700 w-full md:w-auto" icon={editingId ? Save : UserPlus}>
                                {editingId ? 'Update Database' : 'Sync Database'}
                            </Button>
                        </div>
                    </div>
                </StealthPanel>
            )}

            <StealthPanel className="overflow-hidden p-0">
                <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-500 font-black uppercase">
                        <tr>
                            <th className="p-4">{type === 'ARTIST' ? 'Alias' : 'Agent'}</th>
                            <th className="p-4">{type === 'ARTIST' ? 'Genre' : 'Role'}</th>
                            {type === 'ARTIST' && <th className="p-4 hidden md:table-cell">Contact</th>}
                            <th className="p-4 text-right">{type === 'ARTIST' ? 'Fee' : 'Rate'}</th>
                            <th className="p-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {type === 'ARTIST' ? 
                            data.artists.map(a => (
                                <tr key={a.id} className="hover:bg-slate-50 font-bold text-slate-700 transition-colors group">
                                    <td className="p-4">
                                        {a.name}
                                        {a.socialLink && (
                                            <a href={a.socialLink} target="_blank" rel="noreferrer" className="ml-2 text-slate-400 hover:text-sky-600 inline-block align-middle">
                                                <LinkIcon size={10} />
                                            </a>
                                        )}
                                    </td>
                                    <td className="p-4 text-slate-400 font-mono">{a.genre}</td>
                                    <td className="p-4 text-slate-400 font-mono text-[10px] hidden md:table-cell">
                                        <div className="flex flex-col gap-0.5">
                                            {a.email && <span className="flex items-center gap-1"><Mail size={8}/> {a.email}</span>}
                                            {a.phone && <span className="flex items-center gap-1"><Phone size={8}/> {a.phone}</span>}
                                            {!a.email && !a.phone && <span className="opacity-50">-</span>}
                                        </div>
                                    </td>
                                    <td className="p-4 text-right font-mono">€ {a.wage.toLocaleString()}</td>
                                    <td className="p-4 text-right">
                                        <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => handleEdit(a)} className="p-1.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors" title="Edit">
                                                <Pencil size={14} />
                                            </button>
                                            <button onClick={() => handleDelete(a.id)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors" title="Delete">
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            )) :
                            data.staff.map(s => (
                                <tr key={s.id} className="hover:bg-slate-50 font-bold text-slate-700 transition-colors group">
                                    <td className="p-4">{s.name}</td>
                                    <td className="p-4 text-slate-400 font-mono">{s.role}</td>
                                    <td className="p-4 text-right font-mono text-emerald-600">€ {s.wage.toFixed(2)}/h</td>
                                    <td className="p-4 text-right">
                                         <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => handleEdit(s)} className="p-1.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors" title="Edit">
                                                <Pencil size={14} />
                                            </button>
                                            <button onClick={() => handleDelete(s.id)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors" title="Delete">
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        }
                        {(type === 'ARTIST' ? data.artists : data.staff).length === 0 && (
                            <tr>
                                <td colSpan={type === 'ARTIST' ? 5 : 4} className="p-8 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">Database Empty</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </StealthPanel>
        </div>
    );
};
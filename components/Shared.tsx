import React, { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

// --- BUTTONS ---
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: LucideIcon;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({ 
  children, 
  variant = 'primary', 
  icon: Icon, 
  fullWidth, 
  className = '', 
  ...props 
}) => {
  const baseStyles = "inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-xs font-bold uppercase tracking-widest transition-all focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed";
  
  const variants = {
    primary: "bg-slate-900 text-white hover:bg-slate-800 hover:-translate-y-0.5 shadow-md shadow-slate-200 border border-transparent",
    secondary: "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-sm",
    danger: "bg-rose-500 text-white hover:bg-rose-600 shadow-md shadow-rose-200",
    ghost: "text-slate-500 hover:text-slate-900 bg-transparent"
  };

  return (
    <button 
      className={`${baseStyles} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {Icon && <Icon className="w-3.5 h-3.5 mr-2" />}
      {children}
    </button>
  );
};

// --- INPUTS ---
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Input: React.FC<InputProps> = ({ label, className = '', ...props }) => {
  return (
    <div className="w-full">
      {label && <label className="block text-[9px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">{label}</label>}
      <input 
        className={`w-full bg-white border border-slate-200 text-slate-900 text-xs rounded-lg p-2.5 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 outline-none transition-all placeholder:text-slate-300 font-medium ${className}`}
        {...props}
      />
    </div>
  );
};

// --- PANELS ---
export const StealthPanel: React.FC<{ children: ReactNode; className?: string; title?: string; accentColor?: string }> = ({ 
  children, 
  className = '', 
  title,
  accentColor
}) => {
  const borderStyle = accentColor ? { borderLeft: `4px solid ${accentColor}` } : {};
  
  return (
    <div 
      className={`bg-white border border-slate-200 rounded-xl shadow-[0_2px_8px_-2px_rgba(0,0,0,0.05)] p-6 transition-all duration-300 hover:shadow-lg ${className}`}
      style={borderStyle}
    >
      {title && (
        <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-900 mb-6 border-b border-slate-100 pb-3 flex items-center gap-2">
          {accentColor && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accentColor }} />}
          {title}
        </h3>
      )}
      {children}
    </div>
  );
};

// --- BADGES ---
export const Badge: React.FC<{ children: ReactNode; color?: 'sky' | 'rose' | 'emerald' | 'slate' }> = ({ children, color = 'slate' }) => {
  const colors = {
    sky: 'bg-sky-50 text-sky-700 border-sky-100',
    rose: 'bg-rose-50 text-rose-700 border-rose-100',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    slate: 'bg-slate-100 text-slate-600 border-slate-200'
  };

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[9px] font-black uppercase border ${colors[color]}`}>
      {children}
    </span>
  );
};

// --- MODAL ---
interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between p-6 border-b border-slate-100 bg-slate-50/50">
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-800">{title}</h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-900 transition-colors">
                        ✕
                    </button>
                </div>
                <div className="p-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    {children}
                </div>
            </div>
        </div>
    );
};
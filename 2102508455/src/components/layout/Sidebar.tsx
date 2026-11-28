import React from 'react';
import { ActiveScreen } from '../../types';
import { 
  LayoutDashboard, 
  FileText, 
  Video,
  History, 
  Sparkles,
  Home
} from 'lucide-react';

interface SidebarProps {
  activeScreen: ActiveScreen;
  onNavigate: (screen: ActiveScreen) => void;
  meetingsCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeScreen,
  onNavigate,
  meetingsCount
}) => {
  const navItems = [
    { id: 'landing' as ActiveScreen, label: 'Welcome Page', icon: Home },
    { id: 'dashboard' as ActiveScreen, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-transcript' as ActiveScreen, label: 'Paste Transcript', icon: FileText },
    { id: 'new-audio' as ActiveScreen, label: 'Upload MP4 / Audio', icon: Video },
    { id: 'meeting-history' as ActiveScreen, label: 'Meeting History', icon: History, count: meetingsCount },
  ];

  return (
    <aside className="w-64 bg-slate-900/50 border-r border-slate-800/80 p-4 hidden lg:flex flex-col justify-between shrink-0">
      <div className="space-y-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-3 mb-2">
            Navigation
          </p>
          <div className="space-y-1">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-brand-600/20 text-brand-300 border border-brand-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-brand-400' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.count !== undefined && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Real AI banner */}
        <div className="p-3.5 rounded-xl bg-gradient-to-br from-brand-950/70 to-slate-900 border border-brand-800/40">
          <div className="flex items-center gap-2 text-brand-300 font-semibold text-xs mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Powered Intelligence</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Automated minutes generation, decision logging, and action item extraction.
          </p>
        </div>
      </div>

      {/* Footer Info */}
      <div className="pt-4 border-t border-slate-800/80 text-center">
        <p className="text-xs text-slate-500 font-medium">MinuteCraft AI v1.0</p>
        <p className="text-[10px] text-slate-600 mt-0.5">Enterprise Meeting Intelligence</p>
      </div>
    </aside>
  );
};

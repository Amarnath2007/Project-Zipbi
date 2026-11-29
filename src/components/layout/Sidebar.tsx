import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { 
  Home, 
  Store, 
  ClipboardCheck, 
  Users, 
  History, 
  Settings, 
  ChevronDown, 
  LogOut, 
  User, 
  ShieldCheck, 
  X,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/utils/cn';

interface SidebarProps {
  pendingCount?: number;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  pendingCount = 5, 
  isOpenMobile = false, 
  onCloseMobile 
}) => {
  const { user, role, logout, switchUserForTesting } = useAuth();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    {
      section: 'WORKSPACE',
      items: [
        { label: 'Overview', to: '/super-admin/overview', icon: Home },
        { label: 'Businesses', to: '/super-admin/businesses', icon: Store },
        { 
          label: 'Review Queue', 
          to: '/super-admin/reviews', 
          icon: ClipboardCheck, 
          badge: pendingCount > 0 ? pendingCount : undefined 
        },
      ],
    },
    {
      section: 'ADMINISTRATION',
      items: [
        { label: 'Admin Team', to: '/super-admin/team', icon: Users },
        { label: 'Activity Logs', to: '/super-admin/activity', icon: History },
      ],
    },
    {
      section: 'SYSTEM',
      items: [
        { label: 'Settings', to: '/super-admin/settings', icon: Settings },
      ],
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0A1128] text-slate-300 w-64 border-r border-slate-800/80 select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-6 pt-6 pb-6">
        <div className="flex items-center gap-3">
          {/* Logo Pin Icon matching screenshot */}
          <div className="w-10 h-10 rounded-2xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center shadow-inner">
            <div className="w-5 h-5 rounded-full bg-teal-500 flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-white" />
            </div>
          </div>
          <div>
            <div className="text-lg font-bold text-white tracking-tight leading-none">
              ZipBi
            </div>
            <div className="text-[11px] font-medium text-slate-400 mt-1 uppercase tracking-wider">
              Admin Console
            </div>
          </div>
        </div>

        {/* Mobile close button */}
        {onCloseMobile && (
          <button 
            onClick={onCloseMobile} 
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-6">
        {navItems.map((group) => (
          <div key={group.section} className="space-y-1">
            <div className="px-3 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              {group.section}
            </div>
            <div className="space-y-1 pt-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => onCloseMobile && onCloseMobile()}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all group',
                        isActive
                          ? 'bg-teal-700 text-white font-semibold shadow-sm'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <div className="flex items-center gap-3">
                          <Icon className={cn('w-4 h-4 transition-colors', isActive ? 'text-white' : 'text-slate-400 group-hover:text-white')} />
                          <span>{item.label}</span>
                        </div>
                        {item.badge !== undefined && (
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[11px] font-bold tracking-tight',
                              isActive 
                                ? 'bg-white/20 text-white' 
                                : 'bg-teal-500/20 text-teal-400 border border-teal-500/30'
                            )}
                          >
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}

        {/* Testing / Preview Shortcuts */}
        <div className="pt-2">
          <div className="px-3 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            PUBLIC DIRECTORY
          </div>
          <div className="pt-1">
            <NavLink
              to="/explore"
              target="_blank"
              className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors"
            >
              <div className="flex items-center gap-3">
                <ExternalLink className="w-4 h-4 text-slate-400" />
                <span>Live Cafe Directory</span>
              </div>
              <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">RLS</span>
            </NavLink>
          </div>
        </div>
      </div>

      {/* User Profile Card at Bottom */}
      <div className="p-4 border-t border-slate-800/80 relative">
        <div 
          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
          className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 cursor-pointer transition-all"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Avatar circle */}
            <div className="w-8 h-8 rounded-full bg-teal-600/30 border border-teal-500/40 flex items-center justify-center text-teal-300 font-bold text-xs shrink-0">
              {user?.full_name ? user.full_name[0].toUpperCase() : 'A'}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {user?.full_name || 'Amarnath'}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'} • Platform Owner
              </div>
            </div>
          </div>
          <ChevronDown className={cn('w-4 h-4 text-slate-400 transition-transform shrink-0', isUserMenuOpen && 'rotate-180')} />
        </div>

        {/* User dropdown popup */}
        {isUserMenuOpen && (
          <div className="absolute bottom-18 left-4 right-4 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-2 z-50 text-xs animate-scale-in">
            <div className="px-3 py-2 border-b border-slate-800 text-slate-400">
              <div className="font-medium text-white">{user?.email}</div>
              <div className="text-[10px] text-teal-400 mt-0.5 font-semibold">Active {role}</div>
            </div>

            <div className="py-1">
              <button
                onClick={() => {
                  navigate('/super-admin/settings');
                  setIsUserMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors text-left"
              >
                <User className="w-3.5 h-3.5" />
                <span>Account Settings</span>
              </button>

              <button
                onClick={() => {
                  navigate('/admin');
                  setIsUserMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors text-left"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Switch to /admin scaffold</span>
              </button>
            </div>

            <div className="pt-1 border-t border-slate-800">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 rounded-lg transition-colors text-left font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div 
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" 
            onClick={onCloseMobile} 
          />
          <div className="relative z-10 animate-slide-right h-full">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

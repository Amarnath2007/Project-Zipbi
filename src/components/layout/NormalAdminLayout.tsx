import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { 
  Home, 
  Layers, 
  Clock, 
  User, 
  Bell, 
  ExternalLink, 
  LogOut, 
  Check, 
  Plus,
  Sparkles,
  MapPin,
  X,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { zipbiApi } from '@/lib/supabase/client';
import { Notification } from '@/types';
import { cn } from '@/lib/utils/cn';
import { formatRelativeTime } from '@/lib/utils/formatters';

export const NormalAdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const [count, list] = await Promise.all([
        zipbiApi.getUnreadNotificationCount(user.id),
        zipbiApi.getNotifications(user.id),
      ]);
      setUnreadCount(count);
      setNotifications(list);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [user?.id]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleMarkAsRead = async (id: string, businessId?: string) => {
    await zipbiApi.markNotificationAsRead(id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read_at: new Date().toISOString() } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
    if (businessId) {
      setIsNotifOpen(false);
      navigate(`/admin/listings/${businessId}`);
    }
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    await zipbiApi.markAllNotificationsAsRead(user.id);
    setNotifications(prev => prev.map(n => ({ ...n, read_at: new Date().toISOString() })));
    setUnreadCount(0);
  };

  // Nav Items for Desktop Sidebar & Mobile Bottom Bar
  const navItems = [
    { label: 'Home', to: '/admin/home', icon: Home },
    { label: 'My Listings', to: '/admin/listings', icon: Layers, mobileLabel: 'Listings' },
    { label: 'My Activity', to: '/admin/activity', icon: Clock, mobileLabel: 'Activity' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col md:flex-row text-slate-800 antialiased">
      {/* ========================================================================= */}
      {/* 1. DESKTOP SIDEBAR (hidden on mobile)                                    */}
      {/* ========================================================================= */}
      <aside className="hidden md:flex flex-col w-64 bg-[#172554] text-white shrink-0 justify-between select-none border-r border-slate-800 min-h-screen sticky top-0 h-screen">
        <div>
          {/* Brand Header */}
          <div className="p-6 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-400 shadow-inner">
                <MapPin className="w-5 h-5 fill-teal-400/20" />
              </div>
              <div>
                <h1 className="font-extrabold text-base tracking-tight text-white flex items-center gap-1.5">
                  ZipBi
                </h1>
                <p className="text-[10px] tracking-wider font-semibold text-teal-400 uppercase">
                  Admin Workspace
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="px-3 py-4 space-y-1">
            <div className="px-3 pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Menu
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150',
                      isActive
                        ? 'bg-[#0D9488] text-white shadow-sm shadow-teal-900/30'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    )
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            <div className="pt-6 px-3 pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Public
            </div>
            <a
              href="/explore"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors group"
            >
              <div className="flex items-center gap-3">
                <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-teal-400" />
                <span>Live Directory</span>
              </div>
              <span className="text-[10px] text-slate-400 group-hover:text-slate-300">↗</span>
            </a>
          </div>
        </div>

        {/* User Account / Footer */}
        <div className="p-4 border-t border-white/10 relative">
          <div
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center justify-between p-2 rounded-xl hover:bg-white/5 cursor-pointer transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-300 flex items-center justify-center font-bold text-xs shrink-0">
                {user?.full_name ? user.full_name[0].toUpperCase() : 'A'}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate leading-tight">
                  {user?.full_name || 'Admin'}
                </p>
                <p className="text-[11px] text-slate-400 truncate">Admin</p>
              </div>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleLogout();
              }}
              title="Logout"
              className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-white/5 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* 2. MAIN CONTAINER & MOBILE HEADER                                        */}
      {/* ========================================================================= */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Mobile Top Header (compact, matches mockup) */}
        <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 flex items-center justify-between">
          {/* Logo */}
          <div 
            onClick={() => navigate('/admin/home')}
            className="flex items-center gap-2 cursor-pointer select-none"
          >
            <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 shadow-xs">
              <MapPin className="w-4 h-4 fill-teal-600/20" />
            </div>
            <span className="font-extrabold text-lg text-slate-900 tracking-tight">
              ZipBi
            </span>
          </div>

          {/* Right Header Actions: Bell & Avatar */}
          <div className="flex items-center gap-3">
            {/* Notification Bell */}
            <button
              onClick={() => setIsNotifOpen(true)}
              className="relative p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>

            {/* Avatar -> opens Profile */}
            <button
              onClick={() => navigate('/admin/profile')}
              className="w-8 h-8 rounded-full bg-teal-600 text-white font-bold text-xs flex items-center justify-center shadow-xs"
            >
              {user?.full_name ? user.full_name[0].toUpperCase() : 'A'}
            </button>
          </div>
        </header>

        {/* Desktop Top Header (Notification Bell & Profile) */}
        <header className="hidden md:flex sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-slate-200/80 px-8 py-3.5 items-center justify-between">
          <div className="text-xs text-slate-400 font-medium">
            ZipBi Admin Workspace • Coimbatore
          </div>

          <div className="flex items-center gap-4">
            {/* Notification Bell */}
            <button
              onClick={() => setIsNotifOpen(!isNotifOpen)}
              className="relative p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
              )}
            </button>

            {/* Avatar & Role Badge */}
            <div 
              onClick={() => navigate('/admin/profile')}
              className="flex items-center gap-2.5 cursor-pointer pl-2 border-l border-slate-200"
            >
              <div className="w-8 h-8 rounded-full bg-teal-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
                {user?.full_name ? user.full_name[0].toUpperCase() : 'A'}
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-slate-800 leading-tight">
                  {user?.full_name || 'Admin'}
                </p>
                <p className="text-[10px] text-teal-600 font-semibold">Admin</p>
              </div>
            </div>
          </div>
        </header>

        {/* ========================================================================= */}
        {/* 3. PAGE CONTENT AREA                                                     */}
        {/* pb-24 on mobile ensures bottom nav never overlaps action buttons         */}
        {/* ========================================================================= */}
        <main className="flex-1 px-4 sm:px-6 md:px-8 py-4 md:py-6 pb-24 md:pb-12 max-w-6xl w-full mx-auto">
          <Outlet />
        </main>

        {/* ========================================================================= */}
        {/* 4. MOBILE BOTTOM NAVIGATION (4 items, fixed to bottom, touch targets)    */}
        {/* ========================================================================= */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200 px-3 py-2 flex items-center justify-around shadow-lg pb-safe">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  'flex flex-col items-center justify-center w-16 py-1 rounded-xl transition-all',
                  isActive ? 'text-[#0D9488]' : 'text-slate-400 hover:text-slate-600'
                )}
              >
                <Icon className={cn('w-5 h-5 mb-0.5', isActive ? 'stroke-[2.5]' : 'stroke-2')} />
                <span className={cn('text-[10px] tracking-tight font-medium', isActive ? 'font-bold' : '')}>
                  {item.mobileLabel || item.label}
                </span>
              </NavLink>
            );
          })}

          {/* 4th Tab: Profile */}
          <NavLink
            to="/admin/profile"
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center w-16 py-1 rounded-xl transition-all',
                isActive ? 'text-[#0D9488]' : 'text-slate-400 hover:text-slate-600'
              )
            }
          >
            <User className={cn('w-5 h-5 mb-0.5', location.pathname === '/admin/profile' ? 'stroke-[2.5]' : 'stroke-2')} />
            <span className={cn('text-[10px] tracking-tight font-medium', location.pathname === '/admin/profile' ? 'font-bold' : '')}>
              Profile
            </span>
          </NavLink>
        </nav>
      </div>

      {/* ========================================================================= */}
      {/* 5. NOTIFICATIONS DRAWER / POPOVER                                        */}
      {/* ========================================================================= */}
      {isNotifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-sm bg-white h-full shadow-2xl flex flex-col justify-between animate-slide-left">
            <div>
              {/* Header */}
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-teal-600" />
                  <h3 className="font-bold text-sm text-slate-900">Notifications</h3>
                  {unreadCount > 0 && (
                    <span className="bg-rose-100 text-rose-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-[11px] font-semibold text-teal-600 hover:text-teal-700"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    onClick={() => setIsNotifOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Notification List */}
              <div className="divide-y divide-slate-100 overflow-y-auto max-h-[calc(100vh-100px)]">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 space-y-2">
                    <Bell className="w-8 h-8 mx-auto text-slate-300 stroke-1" />
                    <p className="text-xs font-semibold text-slate-600">No notifications yet</p>
                    <p className="text-[11px] text-slate-400">
                      You'll be notified when your business listings are reviewed or published.
                    </p>
                  </div>
                ) : (
                  notifications.map((notif) => {
                    const isUnread = !notif.read_at;
                    return (
                      <div
                        key={notif.id}
                        onClick={() => handleMarkAsRead(notif.id, notif.business_id)}
                        className={cn(
                          'p-4 cursor-pointer transition-colors hover:bg-slate-50 flex items-start gap-3',
                          isUnread ? 'bg-teal-50/40' : ''
                        )}
                      >
                        <div className={cn(
                          'w-2 h-2 rounded-full mt-1.5 shrink-0',
                          isUnread ? 'bg-teal-600' : 'bg-transparent'
                        )} />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 leading-snug">
                            {notif.title}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                            {notif.message}
                          </p>
                          <span className="text-[10px] text-slate-400 mt-1 block">
                            {formatRelativeTime(notif.created_at)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

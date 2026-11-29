import React from 'react';
import { Calendar, Plus, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';
import { Button } from '@/components/shared/Button';
import { formatHeaderDate, getGreeting } from '@/lib/utils/formatters';

interface HeaderProps {
  onOpenMobileSidebar?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileSidebar }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const firstName = user?.full_name ? user.full_name.split(' ')[0] : 'Amarnath';
  const greeting = getGreeting();

  return (
    <header className="px-6 sm:px-8 pt-6 pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      {/* Left: Greeting & Subtitle */}
      <div className="flex items-start gap-3">
        {onOpenMobileSidebar && (
          <button
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <span>{greeting}, {firstName}.</span>
            <span className="text-xl">👋</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Here's what's happening with ZipBi today.
          </p>
        </div>
      </div>

      {/* Right: Date pill + Add Business Button */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Date Pill matching screenshot */}
        <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 bg-white rounded-xl border border-slate-200/90 shadow-xs text-xs font-medium text-slate-600">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>{formatHeaderDate()}</span>
        </div>

        {/* Add Business Button matching screenshot */}
        <Button
          onClick={() => navigate('/super-admin/businesses/new')}
          className="bg-teal-700 hover:bg-teal-800 text-white font-medium shadow-sm shadow-teal-900/10 px-4 py-2 rounded-xl text-xs sm:text-sm"
          icon={<Plus className="w-4 h-4" />}
        >
          Add Business
        </Button>
      </div>
    </header>
  );
};

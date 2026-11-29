import React from 'react';
import { Store, Inbox, FileQuestion, Users, Search } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: 'store' | 'inbox' | 'search' | 'users' | 'question';
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  customIcon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon = 'inbox',
  title,
  description,
  actionLabel,
  onAction,
  customIcon,
}) => {
  const getIcon = () => {
    if (customIcon) return customIcon;
    switch (icon) {
      case 'store':
        return <Store className="w-8 h-8 text-slate-400" />;
      case 'search':
        return <Search className="w-8 h-8 text-slate-400" />;
      case 'users':
        return <Users className="w-8 h-8 text-slate-400" />;
      case 'question':
        return <FileQuestion className="w-8 h-8 text-slate-400" />;
      default:
        return <Inbox className="w-8 h-8 text-slate-400" />;
    }
  };

  return (
    <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-white rounded-2xl border border-slate-200/80">
      <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-4 text-slate-400 shadow-xs">
        {getIcon()}
      </div>
      <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      <p className="mt-1.5 text-xs text-slate-500 max-w-sm leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
};

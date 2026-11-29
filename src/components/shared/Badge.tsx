import React from 'react';
import { cn } from '@/lib/utils/cn';
import { BusinessStatus, AdminRole, AdminStatus, FoodType } from '@/types';

interface BadgeProps {
  children?: React.ReactNode;
  variant?: 
    | 'published' 
    | 'submitted' 
    | 'draft' 
    | 'archived' 
    | 'changes_requested'
    | 'reverification_required'
    | 'SUPER_ADMIN' 
    | 'ADMIN' 
    | 'active' 
    | 'inactive' 
    | 'suspended'
    | 'pending'
    | 'deactivated'
    | 'veg'
    | 'non-veg'
    | 'egg'
    | 'vegan'
    | 'teal'
    | 'slate'
    | 'outline';
  className?: string;
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({ 
  children, 
  variant = 'slate', 
  className,
  size = 'md' 
}) => {
  const variantStyles: Record<string, string> = {
    // Business status
    published: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    submitted: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    draft: 'bg-slate-100 text-slate-700 border border-slate-200',
    archived: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    changes_requested: 'bg-orange-50 text-orange-700 border border-orange-200/80',
    reverification_required: 'bg-amber-50 text-amber-900 border border-amber-300 font-semibold',
    
    // Roles
    SUPER_ADMIN: 'bg-teal-50 text-teal-800 border border-teal-200 font-semibold',
    ADMIN: 'bg-indigo-50 text-indigo-700 border border-indigo-200',

    // Admin Status
    active: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    inactive: 'bg-slate-100 text-slate-600 border border-slate-200',
    suspended: 'bg-rose-50 text-rose-700 border border-rose-200',
    pending: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    deactivated: 'bg-rose-50 text-rose-700 border border-rose-200',

    // Food Type
    veg: 'bg-emerald-50 text-emerald-800 border border-emerald-300',
    'non-veg': 'bg-rose-50 text-rose-800 border border-rose-300',
    egg: 'bg-amber-50 text-amber-800 border border-amber-300',
    vegan: 'bg-green-50 text-green-800 border border-green-300',

    // Generic
    teal: 'bg-teal-50 text-teal-700 border border-teal-200',
    slate: 'bg-slate-100 text-slate-700 border border-slate-200',
    outline: 'bg-transparent text-slate-600 border border-slate-200',
  };

  const labels: Record<string, string> = {
    published: 'Published',
    submitted: 'Submitted',
    draft: 'Draft',
    archived: 'Archived',
    changes_requested: 'Changes Requested',
    reverification_required: 'Reverification Required',
    SUPER_ADMIN: 'Super Admin',
    ADMIN: 'Admin',
    active: 'Active',
    inactive: 'Inactive',
    suspended: 'Suspended',
    veg: 'Veg',
    'non-veg': 'Non-Veg',
    egg: 'Egg',
    vegan: 'Vegan',
  };

  const sizeStyles = {
    sm: 'text-xs px-2 py-0.5 rounded-full',
    md: 'text-xs font-medium px-2.5 py-1 rounded-full',
  };

  const displayText = children || (variant ? labels[variant] : '') || variant;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 transition-colors',
        sizeStyles[size],
        variantStyles[variant] || variantStyles.slate,
        className
      )}
    >
      <span className={cn(
        'w-1.5 h-1.5 rounded-full',
        variant === 'published' && 'bg-emerald-500',
        variant === 'submitted' && 'bg-amber-500',
        variant === 'reverification_required' && 'bg-amber-600',
        variant === 'draft' && 'bg-slate-400',
        variant === 'archived' && 'bg-rose-500',
        variant === 'active' && 'bg-emerald-500',
        variant === 'suspended' && 'bg-rose-500',
        (variant === 'SUPER_ADMIN' || variant === 'teal') && 'bg-teal-600',
        variant === 'ADMIN' && 'bg-indigo-600',
        variant === 'veg' && 'bg-emerald-600',
        variant === 'non-veg' && 'bg-rose-600',
        variant === 'egg' && 'bg-amber-600',
        variant === 'vegan' && 'bg-green-600',
      )} />
      {displayText}
    </span>
  );
};

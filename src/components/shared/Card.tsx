import React from 'react';
import { cn } from '@/lib/utils/cn';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  hoverable?: boolean;
}

export const Card: React.FC<CardProps> = ({ 
  children, 
  className, 
  hoverable = false, 
  ...props 
}) => {
  return (
    <div
      className={cn(
        'bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 transition-all',
        hoverable && 'hover:shadow-md hover:border-slate-300/80',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

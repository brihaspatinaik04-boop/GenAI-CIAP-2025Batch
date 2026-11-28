import React from 'react';
import { Priority, ActionStatus, Impact } from '../../types';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'brand' | 'slate' | 'emerald' | 'amber' | 'rose' | 'purple' | 'cyan';
  size?: 'sm' | 'md';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'slate',
  size = 'sm',
  className = ''
}) => {
  const variants = {
    brand: 'bg-brand-500/15 text-brand-300 border-brand-500/30',
    slate: 'bg-slate-800 text-slate-300 border-slate-700',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    purple: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  };

  const sizes = {
    sm: 'text-xs px-2 py-0.5 rounded-md font-medium border',
    md: 'text-sm px-2.5 py-1 rounded-md font-medium border',
  };

  return (
    <span className={`inline-flex items-center gap-1 leading-none ${variants[variant]} ${sizes[size]} ${className}`}>
      {children}
    </span>
  );
};

export const PriorityBadge: React.FC<{ priority: Priority }> = ({ priority }) => {
  switch (priority) {
    case 'high':
      return <Badge variant="rose">High Priority</Badge>;
    case 'medium':
      return <Badge variant="amber">Med Priority</Badge>;
    case 'low':
      return <Badge variant="slate">Low Priority</Badge>;
  }
};

export const StatusBadge: React.FC<{ status: ActionStatus }> = ({ status }) => {
  switch (status) {
    case 'completed':
      return <Badge variant="emerald">Completed</Badge>;
    case 'in_progress':
      return <Badge variant="cyan">In Progress</Badge>;
    case 'pending':
      return <Badge variant="slate">Pending</Badge>;
  }
};

export const ImpactBadge: React.FC<{ impact: Impact }> = ({ impact }) => {
  switch (impact) {
    case 'high':
      return <Badge variant="rose">High Impact</Badge>;
    case 'medium':
      return <Badge variant="amber">Moderate Impact</Badge>;
    case 'low':
      return <Badge variant="slate">Low Impact</Badge>;
  }
};

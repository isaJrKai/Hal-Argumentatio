import React from 'react';
import { HelpCircle } from 'lucide-react';

interface TableProps {
  children: React.ReactNode;
  className?: string;
  [key: string]: any;
}
export function Table({ children, className = '', ...props }: TableProps) {
  return (
    <div className="w-full overflow-x-auto custom-scrollbar">
      <table className={`w-full border-collapse text-left text-xs ${className}`} {...props}>{children}</table>
    </div>
  );
}
export function TableHeader({ children, className = '', ...props }: any) {
  return <thead className={`border-b border-border-dim text-text-secondary ${className}`} {...props}>{children}</thead>;
}
export function TableBody({ children, className = '', ...props }: any) {
  return <tbody className={`divide-y divide-border-dim/50 ${className}`} {...props}>{children}</tbody>;
}
interface TableRowProps {
  children: React.ReactNode;
  isSelectable?: boolean;
  className?: string;
  [key: string]: any;
}
export function TableRow({ children, isSelectable = false, className = '', ...props }: TableRowProps) {
  return <tr className={`transition-colors duration-100 hover:bg-bg-subtle/40 ${isSelectable ? 'cursor-pointer active:bg-bg-subtle/80' : ''} ${className}`} {...props}>{children}</tr>;
}
interface TableHeadProps {
  children: React.ReactNode;
  isSorted?: boolean;
  sortDirection?: 'asc' | 'desc';
  className?: string;
  [key: string]: any;
}
export function TableHead({ children, isSorted, sortDirection, className = '', ...props }: TableHeadProps) {
  return (
    <th className={`h-10 px-4 font-semibold font-sans text-xs text-text-secondary tracking-normal select-none align-middle ${className}`} {...props}>
      <div className="flex items-center gap-1.5">
        <span>{children}</span>
        {isSorted && <span className="text-accent font-semibold text-xs">{sortDirection === 'asc' ? '▲' : '▼'}</span>}
      </div>
    </th>
  );
}
export function TableCell({ children, className = '', ...props }: any) {
  return <td className={`p-4 align-middle font-sans text-text-primary text-xs leading-relaxed ${className}`} {...props}>{children}</td>;
}
interface TableEmptyProps {
  colSpan: number;
  title?: string;
  description: string;
  action?: React.ReactNode;
}
export function TableEmptyState({ colSpan, title = 'No records yet', description, action }: TableEmptyProps) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10 px-4 text-left">
        <div className="max-w-md mx-auto space-y-2">
          <div className="flex items-center gap-2 text-text-primary">
            <HelpCircle className="w-4 h-4 text-text-tertiary shrink-0" aria-hidden="true" />
            <h4 className="font-sans font-semibold text-sm">{title}</h4>
          </div>
          <p className="font-sans text-sm text-text-secondary leading-relaxed">{description}</p>
          {action && <div className="pt-2">{action}</div>}
        </div>
      </td>
    </tr>
  );
}

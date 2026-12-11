import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, CircleAlert, Clock3, ArrowUpRight, Inbox, Wallet } from 'lucide-react';
import type { Notification } from '../types';

interface NotificationsPanelProps {
  notifications: Notification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigate: (tab: string) => void;
}

function iconForType(type: string) {
  const normalized = type.toLowerCase();
  if (normalized.includes('payment') || normalized.includes('invoice') || normalized.includes('revenue') || normalized.includes('finance')) return Wallet;
  if (normalized.includes('follow') || normalized.includes('due') || normalized.includes('remind')) return Clock3;
  if (normalized.includes('approval') || normalized.includes('alert') || normalized.includes('failed') || normalized.includes('error')) return CircleAlert;
  return Bell;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export default function NotificationsPanel({ notifications, onMarkRead, onMarkAllRead, onNavigate }: NotificationsPanelProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const ordered = useMemo(
    () => [...notifications].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [notifications]
  );
  const visible = filter === 'unread' ? ordered.filter(item => !item.read) : ordered;
  const unreadCount = ordered.filter(item => !item.read).length;

  const openNotification = (item: Notification) => {
    if (!item.read) onMarkRead(item.id);
    if (item.targetTab) onNavigate(item.targetTab);
  };

  return (
    <section className="w-full max-w-5xl mx-auto space-y-5 text-text-primary" aria-labelledby="notifications-title">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 border-b border-border-dim pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-text-tertiary">Business attention</p>
          <h1 id="notifications-title" className="mt-1 text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-text-secondary">Follow-ups, approvals, money alerts and important changes in one place.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-text-secondary">{unreadCount} unread</span>
          <button type="button" onClick={onMarkAllRead} disabled={!unreadCount} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border-dim text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-bg-subtle disabled:opacity-40 disabled:cursor-not-allowed">
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </button>
        </div>
      </header>

      <div className="flex items-center gap-2" role="tablist" aria-label="Notification filter">
        <button type="button" role="tab" aria-selected={filter === 'all'} onClick={() => setFilter('all')} className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${filter === 'all' ? 'bg-accent-dim border-accent/30 text-text-primary' : 'border-border-dim text-text-secondary hover:bg-bg-subtle'}`}>
          All activity <span className="ml-1 tabular-nums">{ordered.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={filter === 'unread'} onClick={() => setFilter('unread')} className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${filter === 'unread' ? 'bg-accent-dim border-accent/30 text-text-primary' : 'border-border-dim text-text-secondary hover:bg-bg-subtle'}`}>
          Unread <span className="ml-1 tabular-nums">{unreadCount}</span>
        </button>
      </div>

      <div className="rounded-xl border border-border-dim bg-bg-raised overflow-hidden divide-y divide-border-dim">
        {visible.map(item => {
          const Icon = iconForType(item.type || '');
          return (
            <article key={item.id} className={`flex items-start gap-3 p-4 sm:p-5 transition-colors ${item.read ? 'bg-bg-raised' : 'bg-accent-dim/15'}`}>
              <div className={`h-10 w-10 rounded-xl border border-border-dim flex items-center justify-center shrink-0 ${item.read ? 'bg-bg-subtle text-text-secondary' : 'bg-accent-dim text-accent'}`}>
                <Icon className="w-4.5 h-4.5" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-text-primary">{item.title || 'Business update'}</h2>
                  {!item.read && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-label="Unread" />}
                  <span className="text-[10px] text-text-tertiary">{formatDate(item.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-text-secondary whitespace-pre-wrap">{item.message}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {item.targetTab ? (
                    <button type="button" onClick={() => openNotification(item)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:text-text-primary">
                      Open related work <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  ) : !item.read ? (
                    <button type="button" onClick={() => onMarkRead(item.id)} className="text-xs font-medium text-text-secondary hover:text-text-primary">Mark as read</button>
                  ) : <span className="text-[11px] text-text-tertiary">Read</span>}
                </div>
              </div>
            </article>
          );
        })}
        {!visible.length && (
          <div className="py-16 px-6 text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-bg-subtle border border-border-dim flex items-center justify-center text-text-tertiary">
              <Inbox className="w-5 h-5" />
            </div>
            <h2 className="mt-4 text-sm font-semibold">{filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}</h2>
            <p className="mt-1 text-xs text-text-secondary">New follow-ups, approvals and important business updates will appear here.</p>
          </div>
        )}
      </div>
    </section>
  );
}

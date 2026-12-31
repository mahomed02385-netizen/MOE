import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { CalendarEventSummary, ConfirmActionState, ReminderTask } from '../types';
import { createId } from '../services/localVault';

interface Props {
  reminders: ReminderTask[];
  onAddReminder: (task: ReminderTask) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  calendarConnected: boolean;
  calendarEvents: CalendarEventSummary[];
  isLoadingCalendar: boolean;
  calendarError: string | null;
  onRefreshCalendar: () => void;
  onConnectGoogle: () => void;
  onCreateCalendarEventConfirmed: (event: {
    summary: string;
    description?: string;
    location?: string;
    startIso: string;
    endIso: string;
  }) => Promise<void>;
  onDeleteCalendarEventConfirmed: (eventId: string) => Promise<void>;
  onRequestConfirm: (action: ConfirmActionState) => void;
  onLogSignal: (eventType: string, summary: string) => void;
}

export function ScheduleRemindersView({
  reminders,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  calendarConnected,
  calendarEvents,
  isLoadingCalendar,
  calendarError,
  onRefreshCalendar,
  onConnectGoogle,
  onCreateCalendarEventConfirmed,
  onDeleteCalendarEventConfirmed,
  onRequestConfirm,
  onLogSignal,
}: Props) {
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [priority, setPriority] = useState<'high' | 'normal' | 'low'>('normal');
  const [category, setCategory] = useState<'business' | 'personal'>('business');
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState<'open' | 'completed' | 'all'>('open');

  // New Google Calendar event form
  const [evSummary, setEvSummary] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evDurationMins, setEvDurationMins] = useState('45');
  const [evLocation, setEvLocation] = useState('');

  const filteredReminders = useMemo(() => {
    return reminders.filter((r) => {
      if (filter === 'open') return !r.completed;
      if (filter === 'completed') return r.completed;
      return true;
    });
  }, [filter, reminders]);

  const handleCreateReminder = () => {
    if (!title.trim()) return;
    onAddReminder({
      id: createId('rem'),
      title: title.trim(),
      notes: notes.trim(),
      dueAt: dueAt || '',
      priority,
      category,
      completed: false,
      notified: false,
      createdAt: new Date().toISOString(),
    });
    onLogSignal('create_reminder', `Added ${priority} ${category} reminder: ${title.trim()}`);
    setTitle('');
    setDueAt('');
    setNotes('');
  };

  const handleScheduleCalendarEvent = () => {
    if (!evSummary.trim() || !evStart) return;
    const startDate = new Date(evStart);
    if (Number.isNaN(startDate.getTime())) return;
    const endDate = new Date(startDate.getTime() + Number(evDurationMins || 30) * 60000);

    onRequestConfirm({
      title: 'Create Google Calendar Event?',
      description: 'Confirm the event details below before MOE adds this to your primary Google Calendar.',
      details: [
        { label: 'Event', value: evSummary.trim() },
        { label: 'Starts', value: startDate.toLocaleString() },
        { label: 'Ends', value: endDate.toLocaleString() },
        ...(evLocation.trim() ? [{ label: 'Location', value: evLocation.trim() }] : []),
      ],
      confirmLabel: 'Add to Google Calendar',
      onConfirm: async () => {
        await onCreateCalendarEventConfirmed({
          summary: evSummary.trim(),
          location: evLocation.trim() || undefined,
          startIso: startDate.toISOString(),
          endIso: endDate.toISOString(),
        });
        onLogSignal('calendar_event', `Scheduled calendar event: ${evSummary.trim()}`);
        setEvSummary('');
        setEvStart('');
        setEvLocation('');
      },
    });
  };

  const handleDeleteCalendarEvent = (ev: CalendarEventSummary) => {
    onRequestConfirm({
      title: 'Delete Google Calendar Event?',
      description: 'This permanently removes the event from your primary Google Calendar.',
      details: [
        { label: 'Event', value: ev.summary },
        { label: 'Time', value: ev.start ? new Date(ev.start).toLocaleString() : 'Unspecified' },
      ],
      confirmLabel: 'Delete Event',
      destructive: true,
      onConfirm: async () => {
        await onDeleteCalendarEventConfirmed(ev.id);
      },
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Local Reminders & Tasks */}
      <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3E] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Local Reminders &amp; Tasks
            </h2>
            <p className="text-xs text-slate-400">
              {reminders.filter((r) => !r.completed).length} open · stored privately on this device
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-[#0B111E] p-1">
            {(['open', 'completed', 'all'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                  filter === f ? 'bg-[#1B273D] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateReminder();
            }}
            placeholder="New reminder or business task..."
            className="w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-1.5 font-mono text-xs text-slate-200 outline-none focus:border-cyan-500"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'high' | 'normal' | 'low')}
              className="rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
            >
              <option value="high">High priority</option>
              <option value="normal">Normal priority</option>
              <option value="low">Low priority</option>
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'business' | 'personal')}
              className="rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
            >
              <option value="business">Business</option>
              <option value="personal">Personal</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note..."
              className="flex-1 rounded-lg border border-[#24324B] bg-[#111827] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={handleCreateReminder}
              disabled={!title.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {filteredReminders.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              No reminders in this list. Add one above or ask MOE by voice.
            </p>
          ) : (
            filteredReminders.map((task) => {
              const isOverdue = task.dueAt && !task.completed && new Date(task.dueAt).getTime() < Date.now();
              return (
                <div
                  key={task.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3.5 py-3"
                >
                  <button
                    type="button"
                    onClick={() => onToggleReminder(task.id)}
                    className="mt-0.5 text-slate-400 hover:text-cyan-400"
                    aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Circle className="h-4 w-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${task.completed ? 'line-through text-slate-500' : 'font-medium text-slate-100'}`}>
                      {task.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className={task.priority === 'high' ? 'text-amber-400' : 'text-slate-400'}>
                        {task.priority} priority
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{task.category}</span>
                      {task.dueAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className={`font-mono tabular-nums ${isOverdue ? 'text-red-400' : 'text-slate-300'}`}>
                            {new Date(task.dueAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </>
                      )}
                    </div>
                    {task.notes && <p className="mt-1 text-xs text-slate-500">{task.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(task.id)}
                    className="rounded p-1 text-slate-500 hover:text-red-400"
                    title="Delete reminder"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Live Google Calendar Agenda */}
      <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#1F2A3E] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Live Google Calendar
            </h2>
            <p className="text-xs text-slate-400">
              {calendarConnected ? `${calendarEvents.length} upcoming events` : 'Connect Google to view live events'}
            </p>
          </div>
          {calendarConnected && (
            <button
              type="button"
              onClick={onRefreshCalendar}
              disabled={isLoadingCalendar}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingCalendar ? 'animate-spin' : ''}`} />
              Sync
            </button>
          )}
        </div>

        {!calendarConnected ? (
          <div className="rounded-lg border border-dashed border-[#24324B] p-8 text-center">
            <Calendar className="mx-auto h-7 w-7 text-cyan-400" />
            <p className="mt-2 text-sm font-medium text-slate-200">Google Calendar Not Connected</p>
            <p className="mt-1 text-xs text-slate-400">
              Sign in with Google to view your live schedule and create or remove events with explicit confirmation.
            </p>
            <button
              type="button"
              onClick={onConnectGoogle}
              className="mt-4 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Sign in with Google
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-2.5 rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-4">
              <p className="text-xs font-medium text-slate-300">Schedule New Calendar Event</p>
              <input
                type="text"
                value={evSummary}
                onChange={(e) => setEvSummary(e.target.value)}
                placeholder="Meeting or appointment title"
                className="w-full rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="datetime-local"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-1.5 font-mono text-xs text-slate-200 outline-none focus:border-cyan-500"
                />
                <select
                  value={evDurationMins}
                  onChange={(e) => setEvDurationMins(e.target.value)}
                  className="rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="15">15 min</option>
                  <option value="30">30 min</option>
                  <option value="45">45 min</option>
                  <option value="60">1 hour</option>
                  <option value="90">1.5 hours</option>
                </select>
                <input
                  type="text"
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder="Location / link"
                  className="rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleScheduleCalendarEvent}
                  disabled={!evSummary.trim() || !evStart}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Review &amp; Schedule
                </button>
              </div>
            </div>

            {calendarError && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                {calendarError}
              </div>
            )}

            <div className="space-y-2">
              {isLoadingCalendar ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-[#0B111E]" />
                ))
              ) : calendarEvents.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Your upcoming Google Calendar is completely clear.
                </p>
              ) : (
                calendarEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white">{ev.summary}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-cyan-300">
                          <Clock className="h-3 w-3" />
                          {ev.start ? new Date(ev.start).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'All day'}
                        </span>
                        {ev.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{ev.location}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded p-1.5 text-slate-400 hover:text-cyan-400"
                          title="Open in Google Calendar"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteCalendarEvent(ev)}
                        className="rounded p-1.5 text-slate-400 hover:text-red-400"
                        title="Delete event"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

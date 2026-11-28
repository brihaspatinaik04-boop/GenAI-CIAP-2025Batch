import React, { useState, useEffect } from 'react';
import { ActiveScreen, Meeting } from '../types';
import { storageService } from '../services/storageService';
import { aiService } from '../services/aiService';
import { useToast } from '../components/common/Toast';
import { Card, CardHeader } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge, PriorityBadge, StatusBadge } from '../components/common/Badge';
import { 
  LayoutDashboard, 
  FileText, 
  Mic, 
  CheckSquare, 
  ShieldCheck, 
  Clock, 
  ArrowRight, 
  Sparkles, 
  TrendingUp
} from 'lucide-react';

interface DashboardViewProps {
  onNavigate: (screen: ActiveScreen) => void;
  onSelectMeeting: (meeting: Meeting) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectMeeting
}) => {
  const { addToast } = useToast();
  const [meetings, setMeetings] = useState<Meeting[]>(() => storageService.getMeetings());
  const [serverStatus, setServerStatus] = useState<{ configured: boolean; reachable: boolean; model: string } | null>(null);
  const activeKey = storageService.getActiveApiKey();
  const webhooks = storageService.getWebhooks();

  useEffect(() => {
    aiService.checkServerHealth().then(res => {
      setServerStatus({
        configured: res.configured,
        reachable: res.reachable,
        model: res.model
      });
    }).catch(() => {});
  }, []);

  // Metrics computation
  const totalMeetings = meetings.length;
  const allActionItems = meetings.flatMap(m => m.actionItems);
  const pendingActions = allActionItems.filter(a => a.status !== 'completed');
  const completedActions = allActionItems.filter(a => a.status === 'completed');
  const highPriorityPending = pendingActions.filter(a => a.priority === 'high');
  const totalDecisions = meetings.reduce((acc, m) => acc + m.decisions.length, 0);

  const completionRate = allActionItems.length > 0 
    ? Math.round((completedActions.length / allActionItems.length) * 100) 
    : 100;

  const handleToggleAction = (meetingId: string, actionId: string) => {
    const meeting = meetings.find(m => m.id === meetingId);
    if (!meeting) return;
    const action = meeting.actionItems.find(a => a.id === actionId);
    if (!action) return;

    const nextStatus = action.status === 'completed' ? 'pending' : 'completed';
    storageService.updateActionItem(meetingId, actionId, { status: nextStatus });
    setMeetings(storageService.getMeetings());
    addToast('info', 'Action Updated', `Marked task as ${nextStatus}.`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {/* Top Banner / Welcome */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-brand-500/10 text-brand-300 border border-brand-500/20 text-xs font-semibold mb-2">
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Workspace Overview</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">Meeting Intelligence Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time tracking of decisions, executive summaries, and action item follow-through.
          </p>
        </div>

        {/* Quick Launch Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="primary"
            size="sm"
            onClick={() => onNavigate('new-transcript')}
            leftIcon={<FileText className="w-3.5 h-3.5" />}
          >
            Paste Transcript
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('new-audio')}
            leftIcon={<Mic className="w-3.5 h-3.5 text-cyan-400" />}
          >
            Upload Audio
          </Button>
        </div>
      </div>

      {/* High Level Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-brand-500/30 bg-gradient-to-b from-brand-950/20 to-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-400">Total Meetings</span>
            <div className="p-2 rounded-lg bg-brand-500/10 text-brand-400">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-white">{totalMeetings}</span>
            <span className="text-xs text-slate-400 ml-2">archived</span>
          </div>
        </Card>

        <Card className="border-cyan-500/30 bg-gradient-to-b from-cyan-950/20 to-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-400">Action Items</span>
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
              <CheckSquare className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div>
              <span className="text-3xl font-extrabold text-white">{pendingActions.length}</span>
              <span className="text-xs text-slate-400 ml-2">pending</span>
            </div>
            <span className="text-xs font-bold text-cyan-400">{completionRate}% done</span>
          </div>
        </Card>

        <Card className="border-emerald-500/30 bg-gradient-to-b from-emerald-950/20 to-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-400">Decisions Made</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-extrabold text-white">{totalDecisions}</span>
            <span className="text-xs text-slate-400 ml-2">consensus logged</span>
          </div>
        </Card>
      </div>

      {/* 2-Column Section: Priority Action Items & Recent Meetings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Urgent Action Items */}
        <Card className="space-y-4">
          <CardHeader
            title="Urgent & High Priority Action Items"
            subtitle={`${highPriorityPending.length} high priority tasks requiring attention`}
            action={
              <button
                onClick={() => onNavigate('meeting-history')}
                className="text-xs text-brand-400 hover:text-brand-300 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />

          {highPriorityPending.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              <CheckSquare className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              All high-priority tasks are cleared!
            </div>
          ) : (
            <div className="space-y-2.5">
              {meetings.flatMap(m =>
                m.actionItems
                  .filter(a => a.priority === 'high' && a.status !== 'completed')
                  .map(action => (
                    <div
                      key={action.id}
                      className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={action.status === 'completed'}
                          onChange={() => handleToggleAction(m.id, action.id)}
                          className="mt-0.5 rounded bg-slate-900 border-slate-700 text-brand-600 focus:ring-0 cursor-pointer"
                        />
                        <div>
                          <p className="font-semibold text-slate-100">{action.task}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {action.assignee} • Due: {action.dueDate} • From: {m.title.slice(0, 30)}...
                          </p>
                        </div>
                      </div>
                      <PriorityBadge priority={action.priority} />
                    </div>
                  ))
              )}
            </div>
          )}
        </Card>

        {/* Recent Meetings */}
        <Card className="space-y-4">
          <CardHeader
            title="Recent Meeting Sessions"
            subtitle="Most recently generated meeting minutes"
            action={
              <button
                onClick={() => onNavigate('meeting-history')}
                className="text-xs text-brand-400 hover:text-brand-300 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>Full Archive</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />

          <div className="space-y-2.5">
            {meetings.slice(0, 4).map(m => (
              <div
                key={m.id}
                onClick={() => onSelectMeeting(m)}
                className="p-3 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 cursor-pointer transition-colors flex items-center justify-between gap-3 text-xs group"
              >
                <div className="space-y-1">
                  <h4 className="font-bold text-slate-200 group-hover:text-brand-300 transition-colors line-clamp-1">
                    {m.title}
                  </h4>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span>{m.date}</span>
                    <span>•</span>
                    <span>{m.duration}</span>
                    <span>•</span>
                    <span>{m.decisions.length} decisions</span>
                  </div>
                </div>

                <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-white transition-colors shrink-0" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

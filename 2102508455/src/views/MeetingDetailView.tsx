import React, { useState } from 'react';
import { ActiveScreen, Meeting, ActionItem, Priority, ActionStatus, Impact } from '../types';
import { storageService } from '../services/storageService';
import { useToast } from '../components/common/Toast';
import { Card, CardHeader } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge, PriorityBadge, StatusBadge, ImpactBadge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { 
  ArrowLeft, 
  Download, 
  Copy, 
  Send, 
  CheckSquare, 
  Calendar, 
  Clock, 
  Users, 
  ShieldCheck, 
  Sparkles, 
  Plus, 
  Trash2, 
  Edit3, 
  FileText
} from 'lucide-react';

interface MeetingDetailViewProps {
  meeting: Meeting;
  onNavigate: (screen: ActiveScreen) => void;
  onMeetingUpdated: (meeting: Meeting) => void;
}

export const MeetingDetailView: React.FC<MeetingDetailViewProps> = ({
  meeting,
  onNavigate,
  onMeetingUpdated
}) => {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<'summary' | 'decisions' | 'actions' | 'transcript'>('summary');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Add Action Item Modal
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [newTask, setNewTask] = useState('');
  const [newAssignee, setNewAssignee] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');

  const handleToggleActionStatus = (actionId: string, currentStatus: ActionStatus) => {
    const nextStatus: ActionStatus = currentStatus === 'completed' ? 'pending' : 'completed';
    storageService.updateActionItem(meeting.id, actionId, { status: nextStatus });
    
    const updated = {
      ...meeting,
      actionItems: meeting.actionItems.map(a =>
        a.id === actionId ? { ...a, status: nextStatus } : a
      )
    };
    onMeetingUpdated(updated);
    addToast('info', 'Status Updated', `Action item marked as ${nextStatus}.`);
  };

  const handleAddActionItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;

    const newAction: ActionItem = {
      id: `act-${Date.now()}`,
      task: newTask.trim(),
      assignee: newAssignee.trim() || 'Unassigned',
      dueDate: newDueDate.trim() || 'TBD',
      priority: newPriority,
      status: 'pending'
    };

    const updated = {
      ...meeting,
      actionItems: [...meeting.actionItems, newAction]
    };

    storageService.saveMeeting(updated);
    onMeetingUpdated(updated);
    setIsActionModalOpen(false);
    setNewTask('');
    setNewAssignee('');
    setNewDueDate('');
    addToast('success', 'Action Item Added', 'New action item registered.');
  };

  const handleDeleteActionItem = (actionId: string) => {
    const updated = {
      ...meeting,
      actionItems: meeting.actionItems.filter(a => a.id !== actionId)
    };
    storageService.saveMeeting(updated);
    onMeetingUpdated(updated);
    addToast('info', 'Item Removed', 'Action item removed.');
  };

  const handleCopyToClipboard = () => {
    const markdown = generateMarkdown();
    navigator.clipboard.writeText(markdown);
    addToast('success', 'Copied to Clipboard', 'Full meeting minutes copied as Markdown.');
  };

  const handleExportMarkdown = () => {
    const markdown = generateMarkdown();
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meeting.title.replace(/\s+/g, '-').toLowerCase()}-minutes.md`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'Export Downloaded', 'Meeting minutes saved as .md file.');
  };

  const generateMarkdown = (): string => {
    return `# ${meeting.title}
**Date:** ${meeting.date} | **Duration:** ${meeting.duration}
**Attendees:** ${meeting.attendees.join(', ')}

## Executive Summary
${meeting.summary}

## Key Topics Discussed
${meeting.keyTopics.map(t => `- ${t}`).join('\n')}

## Decisions Made
${meeting.decisions.map(d => `### [${d.impact.toUpperCase()} IMPACT] ${d.decision}
- **Rationale:** ${d.rationale}`).join('\n\n')}

## Action Items
| Status | Priority | Task | Assignee | Due Date |
| --- | --- | --- | --- | --- |
${meeting.actionItems.map(a => `| ${a.status === 'completed' ? '✅ Done' : '⏳ Pending'} | ${a.priority.toUpperCase()} | ${a.task} | ${a.assignee} | ${a.dueDate} |`).join('\n')}
`;
  };

  const filteredActions = meeting.actionItems.filter(a => {
    if (filterPriority !== 'all' && a.priority !== filterPriority) return false;
    if (filterStatus !== 'all' && a.status !== filterStatus) return false;
    return true;
  });

  const completedCount = meeting.actionItems.filter(a => a.status === 'completed').length;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      {/* Top back navigation & actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Dashboard</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyToClipboard}
            leftIcon={<Copy className="w-3.5 h-3.5 text-slate-300" />}
          >
            Copy Markdown
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleExportMarkdown}
            leftIcon={<Download className="w-3.5 h-3.5 text-white" />}
          >
            Export .md
          </Button>
        </div>
      </div>

      {/* Meeting Header Card */}
      <Card className="space-y-4 bg-gradient-to-br from-slate-900 to-slate-900/90 border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {meeting.tags.map(t => (
              <Badge key={t} variant="brand">{t}</Badge>
            ))}
            {meeting.providerUsed && (
              <Badge variant="cyan" size="sm">Generated via {meeting.providerUsed.toUpperCase()}</Badge>
            )}
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              {meeting.date}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              {meeting.duration}
            </span>
          </div>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-white leading-tight">
          {meeting.title}
        </h1>

        {/* Attendees */}
        <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
          <Users className="w-4 h-4 text-slate-500 shrink-0" />
          <span className="font-semibold text-slate-300">Attendees:</span>
          <span className="truncate">{meeting.attendees.join(', ')}</span>
        </div>
      </Card>

      {/* Tabs navigation */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        {[
          { id: 'summary', label: 'Executive Summary', icon: Sparkles },
          { id: 'decisions', label: `Decisions (${meeting.decisions.length})`, icon: ShieldCheck },
          { id: 'actions', label: `Action Items (${completedCount}/${meeting.actionItems.length})`, icon: CheckSquare },
          ...(meeting.transcript ? [{ id: 'transcript', label: 'Raw Dialogue', icon: FileText }] : [])
        ].map((tab: any) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-brand-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT: Summary */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Executive Summary"
              subtitle="Comprehensive high-level synthesis of discussion and key takeaways"
            />
            <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line bg-slate-950/50 p-5 rounded-xl border border-slate-800">
              {meeting.summary}
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Key Discussion Topics"
              subtitle="Major subjects deliberated during the session"
            />
            <ul className="space-y-2.5">
              {meeting.keyTopics.map((topic, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-slate-300">
                  <span className="w-5 h-5 rounded-full bg-brand-500/10 text-brand-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 border border-brand-500/20">
                    {i + 1}
                  </span>
                  <span>{topic}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {/* TAB CONTENT: Decisions */}
      {activeTab === 'decisions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white">Log of Approved Decisions ({meeting.decisions.length})</h3>
          </div>

          {meeting.decisions.length === 0 ? (
            <Card className="text-center py-8 text-xs text-slate-500">
              No formal decisions logged for this meeting.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {meeting.decisions.map(d => (
                <Card key={d.id} className="hover:border-slate-700">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-2 max-w-3xl">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                        <h4 className="font-bold text-sm text-white">{d.decision}</h4>
                      </div>
                      <p className="text-xs text-slate-300 pl-6 leading-relaxed">
                        <span className="text-slate-500 font-semibold">Rationale: </span>
                        {d.rationale}
                      </p>
                    </div>
                    <ImpactBadge impact={d.impact} />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: Action Items */}
      {activeTab === 'actions' && (
        <div className="space-y-4">
          {/* Action filters & add button */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-400 font-semibold">Filters:</span>
              <select
                value={filterPriority}
                onChange={e => setFilterPriority(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-200"
              >
                <option value="all">All Priorities</option>
                <option value="high">High Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="low">Low Priority</option>
              </select>

              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-200"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsActionModalOpen(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Add Action Item
            </Button>
          </div>

          {/* Action items list */}
          <div className="space-y-2.5">
            {filteredActions.map(action => (
              <div
                key={action.id}
                className={`p-4 rounded-xl border transition-all flex flex-wrap items-center justify-between gap-4 ${
                  action.status === 'completed'
                    ? 'bg-slate-950/40 border-slate-800/60 opacity-70'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700 shadow-sm'
                }`}
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-[280px]">
                  <input
                    type="checkbox"
                    checked={action.status === 'completed'}
                    onChange={() => handleToggleActionStatus(action.id, action.status)}
                    className="mt-1 w-4 h-4 rounded bg-slate-950 border-slate-700 text-brand-600 focus:ring-0 cursor-pointer"
                  />
                  <div>
                    <p className={`text-sm font-semibold ${action.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                      {action.task}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-400">
                      <span>Assignee: <strong className="text-slate-200">{action.assignee}</strong></span>
                      <span>•</span>
                      <span>Due: <strong className="text-slate-200">{action.dueDate}</strong></span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <PriorityBadge priority={action.priority} />
                  <StatusBadge status={action.status} />
                  <button
                    onClick={() => handleDeleteActionItem(action.id)}
                    className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: Transcript */}
      {activeTab === 'transcript' && meeting.transcript && (
        <Card>
          <CardHeader
            title="Raw Meeting Dialogue"
            subtitle="Original verbatim text used for AI generation"
          />
          <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-[600px]">
            {meeting.transcript}
          </pre>
        </Card>
      )}

      {/* Add Action Item Modal */}
      <Modal
        isOpen={isActionModalOpen}
        onClose={() => setIsActionModalOpen(false)}
        title="Add Action Item"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsActionModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleAddActionItem}>
              Save Item
            </Button>
          </>
        }
      >
        <form onSubmit={handleAddActionItem} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Task Description
            </label>
            <textarea
              required
              rows={3}
              value={newTask}
              onChange={e => setNewTask(e.target.value)}
              placeholder="Describe the actionable task..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Assignee
              </label>
              <input
                type="text"
                value={newAssignee}
                onChange={e => setNewAssignee(e.target.value)}
                placeholder="e.g. David Kim"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={newDueDate}
                onChange={e => setNewDueDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Priority
            </label>
            <select
              value={newPriority}
              onChange={e => setNewPriority(e.target.value as Priority)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-brand-500"
            >
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
};

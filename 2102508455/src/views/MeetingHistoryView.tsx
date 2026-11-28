import React, { useState } from 'react';
import { ActiveScreen, Meeting } from '../types';
import { storageService } from '../services/storageService';
import { useToast } from '../components/common/Toast';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { 
  History, 
  Search, 
  Calendar, 
  Clock, 
  Trash2, 
  ArrowRight, 
  Download, 
  Plus, 
  Filter,
  Users
} from 'lucide-react';

interface MeetingHistoryViewProps {
  onNavigate: (screen: ActiveScreen) => void;
  onSelectMeeting: (meeting: Meeting) => void;
}

export const MeetingHistoryView: React.FC<MeetingHistoryViewProps> = ({
  onNavigate,
  onSelectMeeting
}) => {
  const { addToast } = useToast();
  const [meetings, setMeetings] = useState<Meeting[]>(() => storageService.getMeetings());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');

  const handleDelete = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm(`Delete meeting minutes for "${title}"?`)) {
      storageService.deleteMeeting(id);
      setMeetings(storageService.getMeetings());
      addToast('info', 'Meeting Deleted', `Removed "${title}".`);
    }
  };

  const handleExportAll = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(meetings, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `minutecraft-all-meetings-${new Date().toISOString().split('T')[0]}.json`);
    downloadAnchor.click();
    addToast('success', 'Backup Exported', `Exported ${meetings.length} meeting records.`);
  };

  // Collect all unique tags
  const allTags = Array.from(new Set(meetings.flatMap(m => m.tags)));

  const filteredMeetings = meetings.filter(m => {
    const matchesSearch = 
      m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.attendees.some(a => a.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesTag = selectedTag === 'all' || m.tags.includes(selectedTag);
    return matchesSearch && matchesTag;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/20 text-xs font-semibold mb-2">
            <History className="w-3.5 h-3.5" />
            <span>Searchable Archives</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">Meeting History</h1>
          <p className="text-sm text-slate-400 mt-1">
            Browse and retrieve previous meeting minutes, decisions, and action items.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {meetings.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportAll}
              leftIcon={<Download className="w-3.5 h-3.5 text-cyan-400" />}
            >
              Export JSON Backup
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => onNavigate('new-transcript')}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New Meeting
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/70 p-4 rounded-xl border border-slate-800">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search meetings by keyword, title, topic, or attendee..."
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500"
          />
        </div>

        {/* Tag filter pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            onClick={() => setSelectedTag('all')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              selectedTag === 'all'
                ? 'bg-brand-600 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            All Tags
          </button>
          {allTags.map(tag => (
            <button
              key={tag}
              onClick={() => setSelectedTag(tag)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                selectedTag === tag
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Meetings Grid */}
      {filteredMeetings.length === 0 ? (
        <Card className="text-center py-16 border-dashed">
          <History className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-300">No Meetings Found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {searchQuery ? 'Try adjusting your search query or filters.' : 'Generate your first meeting minutes from a transcript or audio.'}
          </p>
          <Button
            variant="primary"
            size="sm"
            className="mt-5"
            onClick={() => onNavigate('new-transcript')}
          >
            Create New Minutes
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMeetings.map(m => {
            const completedCount = m.actionItems.filter(a => a.status === 'completed').length;
            return (
              <Card
                key={m.id}
                hoverable
                onClick={() => onSelectMeeting(m)}
                className="flex flex-col justify-between group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.tags.slice(0, 2).map(t => (
                        <Badge key={t} variant="brand" size="sm">{t}</Badge>
                      ))}
                    </div>
                    <button
                      onClick={e => handleDelete(m.id, m.title, e)}
                      className="text-slate-500 hover:text-rose-400 p-1.5 rounded-md hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-white group-hover:text-brand-300 transition-colors line-clamp-2">
                      {m.title}
                    </h3>
                    <p className="text-xs text-slate-400 line-clamp-3 mt-1.5 leading-relaxed">
                      {m.summary}
                    </p>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      {m.date}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      {m.duration}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant="emerald" size="sm">
                      {m.decisions.length} Dec
                    </Badge>
                    <Badge variant="cyan" size="sm">
                      {completedCount}/{m.actionItems.length} Done
                    </Badge>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

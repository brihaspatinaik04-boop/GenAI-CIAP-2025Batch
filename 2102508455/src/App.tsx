import React, { useState, useEffect } from 'react';
import { ActiveScreen, Meeting } from './types';
import { storageService } from './services/storageService';
import { aiService } from './services/aiService';
import { ToastProvider } from './components/common/Toast';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { LandingPage } from './views/LandingPage';
import { DashboardView } from './views/DashboardView';
import { TranscriptInputView } from './views/TranscriptInputView';
import { AudioUploadView } from './views/AudioUploadView';
import { MeetingDetailView } from './views/MeetingDetailView';
import { MeetingHistoryView } from './views/MeetingHistoryView';
import { ApiKeyManagementView } from './views/ApiKeyManagementView';
import { WebhookManagementView } from './views/WebhookManagementView';

export const AppContent: React.FC = () => {
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('landing');
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(() => {
    const list = storageService.getMeetings();
    return list.length > 0 ? list[0] : null;
  });
  const [meetingsCount, setMeetingsCount] = useState<number>(() => storageService.getMeetings().length);
  const [serverReady, setServerReady] = useState<boolean>(false);
  const activeKey = storageService.getActiveApiKey();

  useEffect(() => {
    aiService.checkServerHealth().then(res => {
      setServerReady(res.configured);
    }).catch(() => {});
  }, []);

  const handleNavigate = (screen: ActiveScreen) => {
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setMeetingsCount(storageService.getMeetings().length);
  };

  const handleSelectMeeting = (meeting: Meeting) => {
    setSelectedMeeting(meeting);
    setActiveScreen('meeting-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMeetingGenerated = (meeting: Meeting) => {
    setSelectedMeeting(meeting);
    setMeetingsCount(storageService.getMeetings().length);
    setActiveScreen('meeting-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMeetingUpdated = (updatedMeeting: Meeting) => {
    setSelectedMeeting(updatedMeeting);
    setMeetingsCount(storageService.getMeetings().length);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-brand-500 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        activeScreen={activeScreen}
        onNavigate={handleNavigate}
        hasActiveApiKey={!!activeKey || serverReady}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar (shown on desktop for all screens except pure landing full width if desired, or persistent for easy jumps) */}
        {activeScreen !== 'landing' && (
          <Sidebar
            activeScreen={activeScreen}
            onNavigate={handleNavigate}
            meetingsCount={meetingsCount}
          />
        )}

        {/* View Container */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8">
          {activeScreen === 'landing' && (
            <LandingPage
              onNavigate={handleNavigate}
              hasApiKey={!!activeKey}
            />
          )}

          {activeScreen === 'dashboard' && (
            <DashboardView
              onNavigate={handleNavigate}
              onSelectMeeting={handleSelectMeeting}
            />
          )}

          {activeScreen === 'new-transcript' && (
            <TranscriptInputView
              onNavigate={handleNavigate}
              onMeetingGenerated={handleMeetingGenerated}
            />
          )}

          {activeScreen === 'new-audio' && (
            <AudioUploadView
              onNavigate={handleNavigate}
              onMeetingGenerated={handleMeetingGenerated}
            />
          )}

          {activeScreen === 'meeting-detail' && selectedMeeting && (
            <MeetingDetailView
              meeting={selectedMeeting}
              onNavigate={handleNavigate}
              onMeetingUpdated={handleMeetingUpdated}
            />
          )}

          {activeScreen === 'meeting-history' && (
            <MeetingHistoryView
              onNavigate={handleNavigate}
              onSelectMeeting={handleSelectMeeting}
            />
          )}

          {activeScreen === 'api-keys' && (
            <ApiKeyManagementView />
          )}

          {activeScreen === 'webhooks' && (
            <WebhookManagementView />
          )}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}

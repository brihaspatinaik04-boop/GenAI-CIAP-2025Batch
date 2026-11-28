import React, { useState, useEffect, useRef } from 'react';
import { ActiveScreen, Meeting } from '../types';
import { storageService } from '../services/storageService';
import { aiService } from '../services/aiService';
import { webhookService } from '../services/webhookService';
import { useToast } from '../components/common/Toast';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { 
  FileText, 
  Mic, 
  MicOff, 
  Sparkles, 
  Upload, 
  Tag, 
  Users, 
  AlertCircle, 
  KeyRound, 
  Bookmark, 
  ArrowRight,
  Layers
} from 'lucide-react';

interface TranscriptInputViewProps {
  onNavigate: (screen: ActiveScreen) => void;
  onMeetingGenerated: (meeting: Meeting) => void;
}

const SAMPLE_TRANSCRIPTS = [
  {
    name: 'Sprint Retrospective & Incident Postmortem',
    title: 'Sprint 44 Retro & Database Outage Postmortem',
    text: `Marcus (Engineering Lead): Thanks everyone for joining. Let's cover two items: our Sprint 44 achievements and the root-cause analysis of Tuesday's 18-minute Redis cache crash.
Chloe (Senior Backend): The Redis outage occurred because our background cache warm-up cron ran without a key expiration batch limit, which pushed Redis memory past the 16GB threshold and triggered an OOM kill.
Marcus: What do we do to prevent this from ever happening again?
Chloe: I propose we implement strict maxmemory eviction policy with volatile-lru, and decouple cache warming into a throttled queue worker.
Marcus: Approved. Let's lock that decision in. Chloe, can you own that rollout by Friday?
Chloe: Yes, I will submit the PR tomorrow and deploy with monitoring.
Liam (QA Lead): On the Sprint 44 front, the mobile checkout flow passed all regression tests, but we noticed latency in the Stripe 3DS confirmation dialog.
Marcus: Okay, Liam, please profile the mobile network payloads and coordinate with payments team by next Tuesday. Also, let's designate Sarah to document this outage in our customer incident status report by tomorrow at 5 PM.`
  },
  {
    name: 'Enterprise Customer Success & QBR Review',
    title: 'Acme Corp Quarterly Business Review & Renewal Strategy',
    duration: '35 mins',
    text: `Rachel (VP Customer Success): Good morning team. Acme Corp is up for an annual $250k enterprise renewal in 60 days. John, what is their current sentiment?
John (Account Director): Their VP of Data loves the platform, but their security compliance officer has flagged SOC 2 Type II audit report delays and asked for SAML SSO single-logout support.
Rachel: We cannot risk this account. Security compliance is a hard blocker.
Devon (Security Eng): We received our SOC 2 Type II final report yesterday afternoon from our auditors. I can share the signed PDF with John immediately.
Rachel: Perfect. Decision: John will send the SOC 2 certification to Acme today, along with an executive invite to their CISO.
Devon: For SAML single-logout, that requires 2 days of work on our Okta integration. I will schedule this for the upcoming sprint starting Monday.
Rachel: Great. John, schedule the renewal review meeting with Acme's procurement team by December 8th. Devon, complete the SAML feature by December 12th.`
  },
  {
    name: 'Strategic Architecture & Security Sync (45 mins)',
    title: 'Enterprise Architecture & Q1 Security Hardening',
    duration: '45 mins',
    text: `Elena (Director of Architecture): Welcome everyone. We have 45 minutes to lock in our Q1 infrastructure roadmap.
David (Security Architect): Let's start with our authentication gateway. We need to mandate mutual TLS across all internal microservice communication to comply with ISO 27001.
Elena: Agreed. Decision approved: Mandate mTLS across all cluster services by January 20th. David, can you generate the service mesh SPIFFE certificates and draft the runbook?
David: Yes, I will deliver the certificates and runbook by January 15th.
Sarah (Cloud Ops): On the database side, our primary PostgreSQL cluster needs an automated read-replica failover test. We cannot risk downtime during our upcoming peak season.
Elena: Approved. Sarah, schedule and execute the zero-downtime failover test on staging by next Friday at 4 PM.
David: I will also coordinate with the external pen-testing firm for the quarterly audit by January 25th.`
  }
];

export const TranscriptInputView: React.FC<TranscriptInputViewProps> = ({
  onNavigate,
  onMeetingGenerated
}) => {
  const { addToast } = useToast();
  const [title, setTitle] = useState('');
  const [transcript, setTranscript] = useState('');
  const [attendees, setAttendees] = useState('');
  const [duration, setDuration] = useState('45 mins');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState('');
  
  // Speech recognition state
  const [isListening, setIsListening] = useState(false);
  const [serverStatus, setServerStatus] = useState<{ configured: boolean; reachable: boolean; model: string } | null>(null);
  const recognitionRef = useRef<any>(null);

  const activeApiKey = storageService.getActiveApiKey();

  // Check server health on mount
  useEffect(() => {
    aiService.checkServerHealth().then(res => {
      setServerStatus({
        configured: res.configured,
        reachable: res.reachable,
        model: res.model
      });
    }).catch(() => setServerStatus(null));
  }, []);

  // Setup Web Speech API if supported
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let currentTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            currentTranscript += event.results[i][0].transcript + ' ';
          }
        }
        if (currentTranscript) {
          setTranscript(prev => (prev ? `${prev}\n${currentTranscript.trim()}` : currentTranscript.trim()));
        }
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        addToast('error', 'Microphone Error', `Speech recognition error: ${event.error}`);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, [addToast]);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      addToast('error', 'Not Supported', 'Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
      addToast('info', 'Microphone Stopped', 'Dictation ended.');
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
        addToast('success', 'Listening...', 'Speak clearly into your microphone.');
      } catch (err: any) {
        addToast('error', 'Microphone Error', err.message);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }

    const reader = new FileReader();
    reader.onload = event => {
      const content = event.target?.result as string;
      setTranscript(content);
      addToast('success', 'File Loaded', `Imported ${file.name} (${content.split(/\s+/).length} words).`);
    };
    reader.readAsText(file);
  };

  const handleApplySample = (sample: typeof SAMPLE_TRANSCRIPTS[0]) => {
    setTitle(sample.title);
    setTranscript(sample.text);
    if ((sample as any).duration) {
      setDuration((sample as any).duration);
    }
    addToast('info', 'Sample Loaded', `Loaded sample "${sample.name}"`);
  };

  const handleGenerate = async () => {
    if (!transcript.trim()) {
      addToast('error', 'Missing Content', 'Please provide or paste a meeting transcript first.');
      return;
    }

    setIsGenerating(true);
    setGenerationStep('Analyzing dialogue structure and extracting context...');

    try {
      const modeText = serverStatus?.model ? `Server Gemini (${serverStatus.model})` : 'Google Gemini';
      setGenerationStep(`Executing LLM inference via ${modeText}...`);
      
      const parsedResult = await aiService.generateMeetingMinutes({
        title: title.trim() || undefined,
        transcript: transcript.trim(),
        providerConfig: activeApiKey
      });

      setGenerationStep('Synthesizing decisions, action items, and saving record...');

      // Combine user provided attendees if specified
      const combinedAttendees = Array.from(new Set([
        ...parsedResult.attendees,
        ...(attendees.split(',').map(a => a.trim()).filter(Boolean))
      ]));

      const newMeeting: Meeting = {
        id: `meet-${Date.now()}`,
        title: parsedResult.title || title || 'Untitled Meeting Minutes',
        date: new Date().toISOString().split('T')[0],
        duration: duration.trim() || parsedResult.duration || '45 mins',
        attendees: combinedAttendees.length > 0 ? combinedAttendees : ['Team Members'],
        tags: parsedResult.tags || ['Meeting'],
        transcript: transcript.trim(),
        summary: parsedResult.summary,
        keyTopics: parsedResult.keyTopics,
        decisions: parsedResult.decisions,
        actionItems: parsedResult.actionItems,
        createdAt: new Date().toISOString(),
        providerUsed: (activeApiKey?.provider || 'gemini')
      };

      storageService.saveMeeting(newMeeting);

      // Trigger automatic webhooks in background
      webhookService.dispatchEvent('meeting.completed', newMeeting).catch(console.error);

      addToast('success', 'Minutes Generated!', `Extracted ${newMeeting.decisions.length} decisions and ${newMeeting.actionItems.length} action items.`);
      onMeetingGenerated(newMeeting);
    } catch (err: any) {
      console.error(err);
      addToast('error', 'Generation Error', err.message || 'Failed to generate meeting minutes.');
    } finally {
      setIsGenerating(false);
      setGenerationStep('');
    }
  };

  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-brand-500/10 text-brand-300 border border-brand-500/20 text-xs font-semibold mb-2">
            <FileText className="w-3.5 h-3.5" />
            <span>Smart Transcript Ingestion</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">Generate from Transcript</h1>
          <p className="text-sm text-slate-400 mt-1">
            Paste meeting notes, upload .txt/.vtt transcripts, or dictate live with your microphone.
          </p>
        </div>
      </div>

      {/* Sample presets bar */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-900/60 p-3 rounded-xl border border-slate-800 text-xs">
        <span className="text-slate-400 font-semibold flex items-center gap-1.5">
          <Bookmark className="w-3.5 h-3.5 text-brand-400" />
          Test with Sample Transcripts:
        </span>
        {SAMPLE_TRANSCRIPTS.map((s, idx) => (
          <button
            key={idx}
            onClick={() => handleApplySample(s)}
            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* Main Form Card */}
      <Card className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Meeting Title (Optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Q4 Executive Planning or Sprint Retro"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Attendees (Comma separated)
            </label>
            <input
              type="text"
              value={attendees}
              onChange={e => setAttendees(e.target.value)}
              placeholder="Alex Chen, Sarah, David..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Duration
            </label>
            <input
              type="text"
              value={duration}
              onChange={e => setDuration(e.target.value)}
              placeholder="e.g. 45 mins"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500 font-mono text-brand-300"
            />
          </div>
        </div>

        {/* Textarea & Dictation controls */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold text-slate-300">Meeting Dialogue or Raw Transcript</span>
            <div className="flex items-center gap-3">
              <span>{wordCount} words</span>
              {/* File upload trigger */}
              <label className="inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .txt/.vtt</span>
                <input
                  type="file"
                  accept=".txt,.vtt,.srt,.md"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {/* Web Speech Dictation button */}
              <button
                type="button"
                onClick={toggleListening}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  isListening
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    <span>Stop Recording</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-brand-400" />
                    <span>Live Dictate</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <textarea
            rows={12}
            value={transcript}
            onChange={e => setTranscript(e.target.value)}
            placeholder="Paste raw conversation, meeting notes, or speaker-labeled dialogues here..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500 font-mono leading-relaxed resize-y"
          />
        </div>

        {/* Live Processing status indicator */}
        {isGenerating && (
          <div className="p-4 rounded-xl bg-brand-950/40 border border-brand-800/60 flex items-center gap-3">
            <div className="w-5 h-5 rounded-full border-2 border-brand-400 border-t-transparent animate-spin shrink-0" />
            <div className="text-xs">
              <p className="font-semibold text-brand-300">Processing with Real AI...</p>
              <p className="text-slate-400 mt-0.5">{generationStep}</p>
            </div>
          </div>
        )}

        {/* Submit Bar */}
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500">
            Generates executive summary, key topics, decisions log, and tracked action items.
          </p>

          <Button
            variant="primary"
            size="lg"
            onClick={handleGenerate}
            isLoading={isGenerating}
            rightIcon={<Sparkles className="w-4 h-4" />}
          >
            Generate Minutes & Action Items
          </Button>
        </div>
      </Card>
    </div>
  );
};

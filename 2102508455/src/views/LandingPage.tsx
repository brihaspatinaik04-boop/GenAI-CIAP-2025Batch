import React from 'react';
import { ActiveScreen } from '../types';
import { 
  Sparkles, 
  ArrowRight, 
  CheckCircle2, 
  FileText, 
  Mic, 
  ShieldCheck, 
  Zap, 
  Layers, 
  CheckSquare, 
  Clock, 
  Share2 
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';

interface LandingPageProps {
  onNavigate: (screen: ActiveScreen) => void;
  hasApiKey: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  hasApiKey
}) => {
  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="relative pt-12 md:pt-20 text-center max-w-4xl mx-auto px-4">
        {/* Glow background decoration */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-500/10 border border-brand-500/30 text-brand-300 text-xs font-semibold mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Real Multimodal AI • Google Gemini & OpenAI Native</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-[1.15]">
          Turn Messy Meeting Audio & Transcripts into{' '}
          <span className="bg-gradient-to-r from-brand-400 via-cyan-300 to-indigo-300 bg-clip-text text-transparent">
            Actionable Results
          </span>
        </h1>

        <p className="mt-6 text-lg sm:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed font-normal">
          Instant executive summaries, key decisions, and tracked action items with assignees and due dates. Powered by direct client-side LLM calls and instant webhook dispatch.
        </p>

        {/* Action Buttons */}
        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <Button
            size="lg"
            variant="primary"
            onClick={() => onNavigate('dashboard')}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Go to Dashboard
          </Button>

          <Button
            size="lg"
            variant="secondary"
            onClick={() => onNavigate('new-transcript')}
            leftIcon={<FileText className="w-4 h-4 text-brand-400" />}
          >
            Paste Transcript
          </Button>

          <Button
            size="lg"
            variant="outline"
            onClick={() => onNavigate('new-audio')}
            leftIcon={<Mic className="w-4 h-4 text-cyan-400" />}
          >
            Upload Audio
          </Button>
        </div>
      </section>

      {/* Interactive Live Sample Preview */}
      <section className="max-w-5xl mx-auto px-4">
        <div className="text-center mb-6">
          <h2 className="text-sm uppercase tracking-widest text-brand-400 font-bold">Live Output Preview</h2>
          <p className="text-slate-400 text-xs mt-1">What MinuteCraft AI produces from your meetings</p>
        </div>

        <div className="relative rounded-2xl border border-slate-700/80 bg-slate-900/90 shadow-2xl p-6 md:p-8 backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="brand">Product & Infra</Badge>
                <span className="text-xs text-slate-400">• Nov 25, 2026 • 42 mins</span>
              </div>
              <h3 className="text-xl font-bold text-white mt-1">
                Q4 Product Roadmap & Infrastructure Architecture Review
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="emerald">3 Decisions Logged</Badge>
              <Badge variant="cyan">4 Action Items</Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
            {/* Executive Summary */}
            <div className="md:col-span-2 space-y-4">
              <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-400" />
                Executive Summary
              </h4>
              <p className="text-sm text-slate-300 leading-relaxed bg-slate-950/50 p-4 rounded-xl border border-slate-800/80">
                The engineering leadership aligned on Q4 architecture priorities, focusing on transitioning the legacy billing monolith into an event-driven architecture powered by Kafka. The team officially approved RFC-104 for Kafka streaming with the prerequisite that DevOps upgrades the staging Kubernetes cluster to v1.31 first.
              </p>

              <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2 pt-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Approved Decisions
              </h4>
              <div className="space-y-2">
                <div className="p-3 rounded-lg bg-slate-950/40 border border-slate-800 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-white">Approved RFC-104: Adopt Kafka Event Streaming</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Eliminates 320ms database lock latency and decouples downstream analytics.</p>
                  </div>
                  <Badge variant="rose" size="sm">High Impact</Badge>
                </div>
              </div>
            </div>

            {/* Action Items Sample */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-cyan-400" />
                Assigned Action Items
              </h4>
              <div className="space-y-2.5">
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">Finalize Kafka topic schemas</span>
                    <Badge variant="rose">High</Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Assignee: David Kim</span>
                    <span>Due: Dec 05</span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">Upgrade staging cluster to K8s 1.31</span>
                    <Badge variant="rose">High</Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Assignee: Elena Rostova</span>
                    <span>Due: Dec 02</span>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">Maintenance window notice</span>
                    <Badge variant="amber">Medium</Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Assignee: Sarah Miller</span>
                    <span>Due: Dec 10</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights Grid */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Built for High-Velocity Teams</h2>
          <p className="text-slate-400 text-sm mt-2">Zero fluff. Everything you need to turn spoken conversations into execution.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="hover:border-brand-500/40">
            <div className="w-10 h-10 rounded-lg bg-brand-500/20 text-brand-400 flex items-center justify-center mb-4">
              <Mic className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white mb-2">Multimodal Audio Processing</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Upload recordings directly (.mp3, .wav, .m4a). Powered by Google Gemini audio ingestion—no separate whisper transcription step required.
            </p>
          </Card>

          <Card className="hover:border-cyan-500/40">
            <div className="w-10 h-10 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center mb-4">
              <CheckSquare className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white mb-2">Action Items & Due Dates</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Dissects complex group discussions to extract explicit assignments, due dates, priorities, and unresolved blockers with zero hallucination.
            </p>
          </Card>

          <Card className="hover:border-emerald-500/40">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-4">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white mb-2">MP4 Video & Audio Intelligence</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Upload recordings directly (.mp4, .m4a, .mp3, .wav). Powered by Google Gemini multimodal ingestion with high-speed video processing.
            </p>
          </Card>

          <Card className="hover:border-purple-500/40">
            <div className="w-10 h-10 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center mb-4">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white mb-2">Complete Meeting History</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Search, filter, and review all previous meeting minutes, tag topics, and export to formatted Markdown or JSON in one click.
            </p>
          </Card>

          <Card className="hover:border-rose-500/40">
            <div className="w-10 h-10 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center mb-4">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-white mb-2">Live Speech Dictation</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Use your microphone to dictate notes or meetings in real time using native browser speech recognition before generating the minutes.
            </p>
          </Card>
        </div>
      </section>

      {/* CTA Footer */}
      <section className="max-w-4xl mx-auto px-4 text-center">
        <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-b from-brand-950/60 to-slate-900 border border-brand-800/40">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Ready to elevate your meeting efficiency?</h2>
          <p className="text-slate-400 text-sm mt-3 max-w-lg mx-auto">
            Get started right now. Paste transcript notes or upload video/audio to generate clean minutes in seconds.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button
              size="lg"
              variant="primary"
              onClick={() => onNavigate('dashboard')}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Start Generating
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => onNavigate('new-transcript')}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              New Meeting
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};

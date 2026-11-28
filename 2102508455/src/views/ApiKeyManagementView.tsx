import React, { useState, useEffect } from 'react';
import { AIProvider, ApiKeyConfig } from '../types';
import { storageService } from '../services/storageService';
import { aiService } from '../services/aiService';
import { useToast } from '../components/common/Toast';
import { Card, CardHeader } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { 
  KeyRound, 
  CheckCircle2, 
  AlertCircle, 
  Eye, 
  EyeOff, 
  ExternalLink, 
  ShieldAlert, 
  Sparkles,
  RefreshCw,
  Cpu,
  Server,
  Lock,
  Check,
  Plus,
  Copy,
  Trash2,
  ShieldCheck,
  XCircle
} from 'lucide-react';

interface ProviderMeta {
  id: AIProvider;
  name: string;
  tagline: string;
  models: { id: string; name: string; notes?: string }[];
  defaultModel: string;
  getKeyUrl: string;
  instructions: string;
  supportsAudio: boolean;
}

const PROVIDERS: ProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    tagline: 'Client-Side BYOK Mode',
    models: [
      { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (Recommended, Latest)', notes: 'Ultra-low latency, multimodal' },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash (Fast, High Quality)', notes: 'Best for standard transcripts & audio' },
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro (Deep Reasoning)', notes: 'Complex executive meetings' },
    ],
    defaultModel: 'gemini-2.5-flash',
    getKeyUrl: 'https://aistudio.google.com/app/apikey',
    instructions: 'Get a free API key from Google AI Studio. Gemini natively accepts direct audio file uploads without separate transcription.',
    supportsAudio: true,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    tagline: 'Industry Standard Text Analysis',
    models: [
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini (Cost Effective & Fast)', notes: 'High speed transcript processing' },
      { id: 'gpt-4o', name: 'GPT-4o (Omni High Intelligence)', notes: 'Maximum nuance and detail' },
    ],
    defaultModel: 'gpt-4o-mini',
    getKeyUrl: 'https://platform.openai.com/api-keys',
    instructions: 'Get an API key from OpenAI Platform. Best for text transcripts.',
    supportsAudio: false,
  },
  {
    id: 'groq',
    name: 'Groq Cloud',
    tagline: 'Ultra Fast LPU Inference',
    models: [
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B Versatile', notes: 'Top open weights reasoning speed' },
      { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B (32k context)', notes: 'Long meeting transcript context' },
    ],
    defaultModel: 'llama-3.3-70b-versatile',
    getKeyUrl: 'https://console.groq.com/keys',
    instructions: 'Get a free API key from Groq Console. Ultra-fast text transcript processing in under 2 seconds.',
    supportsAudio: false,
  }
];

interface ProductionKeyItem {
  id: string;
  name: string;
  prefix: string;
  maskedKey: string;
  scopes: ('read' | 'write' | 'admin')[];
  status: 'active' | 'revoked';
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

export const ApiKeyManagementView: React.FC = () => {
  const { addToast } = useToast();
  const [configs, setConfigs] = useState<ApiKeyConfig[]>([]);
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [validating, setValidating] = useState<Record<string, boolean>>({});
  const [validationResults, setValidationResults] = useState<Record<string, { valid: boolean; message: string }>>({});

  // Server health state
  const [checkingServer, setCheckingServer] = useState(false);
  const [serverHealth, setServerHealth] = useState<{
    configured: boolean;
    model: string;
    reachable: boolean;
    message: string;
  } | null>(null);

  // Production API Key Management State
  const [productionKeys, setProductionKeys] = useState<ProductionKeyItem[]>([]);
  const [loadingProdKeys, setLoadingProdKeys] = useState(false);
  const [isCreateKeyModalOpen, setIsCreateKeyModalOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopes, setNewKeyScopes] = useState<('read' | 'write' | 'admin')[]>(['read', 'write']);
  const [createdRawSecret, setCreatedRawSecret] = useState<{ key: string; name: string } | null>(null);

  useEffect(() => {
    loadConfigs();
    checkServer();
    fetchProductionKeys();
  }, []);

  const loadConfigs = () => {
    const keys = storageService.getApiKeys();
    setConfigs(keys);
  };

  const checkServer = async () => {
    setCheckingServer(true);
    try {
      const health = await aiService.checkServerHealth();
      setServerHealth(health);
    } catch {
      setServerHealth({
        configured: false,
        model: 'gemini-2.5-flash',
        reachable: false,
        message: 'Server endpoint unreachable'
      });
    } finally {
      setCheckingServer(false);
    }
  };

  const fetchProductionKeys = async () => {
    setLoadingProdKeys(true);
    try {
      const res = await fetch('/api/auth/keys', {
        headers: { 'X-API-Key': 'minutecraft_sec_key_2026' }
      });
      if (res.ok) {
        const json = await res.json();
        setProductionKeys(json.data?.items || []);
      }
    } catch (err) {
      console.warn('Could not load production keys:', err);
    } finally {
      setLoadingProdKeys(false);
    }
  };

  const handleCreateProductionKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) {
      addToast('error', 'Key Name Required', 'Please provide a name for this API key.');
      return;
    }

    try {
      const res = await fetch('/api/auth/keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': 'minutecraft_sec_key_2026'
        },
        body: JSON.stringify({
          name: newKeyName.trim(),
          scopes: newKeyScopes
        })
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to create API key');
      }

      setCreatedRawSecret({
        key: json.data.apiKey,
        name: newKeyName.trim()
      });
      setIsCreateKeyModalOpen(false);
      setNewKeyName('');
      setNewKeyScopes(['read', 'write']);
      fetchProductionKeys();
      addToast('success', 'API Key Generated', 'Store your key now. It will never be displayed again.');
    } catch (err: any) {
      addToast('error', 'Creation Error', err.message);
    }
  };

  const handleRevokeKey = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to permanently revoke API key "${name}"? Any client using this key will be rejected immediately with HTTP 403 Forbidden.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/auth/keys/${id}/revoke`, {
        method: 'POST',
        headers: { 'X-API-Key': 'minutecraft_sec_key_2026' }
      });
      if (res.ok) {
        addToast('info', 'Key Revoked', `API key "${name}" has been permanently disabled.`);
        fetchProductionKeys();
      } else {
        const json = await res.json();
        addToast('error', 'Revocation Failed', json.error?.message);
      }
    } catch (err: any) {
      addToast('error', 'Revocation Error', err.message);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    addToast('success', 'Copied to Clipboard', label);
  };

  const handleKeyChange = (provider: AIProvider, value: string) => {
    setConfigs(prev =>
      prev.map(c => (c.provider === provider ? { ...c, apiKey: value } : c))
    );
  };

  const handleModelChange = (provider: AIProvider, model: string) => {
    setConfigs(prev =>
      prev.map(c => (c.provider === provider ? { ...c, selectedModel: model } : c))
    );
  };

  const handleSetActive = (provider: AIProvider) => {
    storageService.setActiveProvider(provider);
    loadConfigs();
    addToast('success', 'Active Provider Updated', `Now using ${provider.toUpperCase()} as your client AI engine.`);
  };

  const handleSave = (provider: AIProvider) => {
    const config = configs.find(c => c.provider === provider);
    if (!config) return;
    storageService.saveApiKey(config);
    addToast('success', 'Configuration Saved', `${provider.toUpperCase()} settings saved locally.`);
  };

  const handleTestKey = async (provider: AIProvider) => {
    const config = configs.find(c => c.provider === provider);
    if (!config || !config.apiKey.trim()) {
      addToast('error', 'Missing Key', `Please enter an API key for ${provider.toUpperCase()} before testing.`);
      return;
    }

    setValidating(prev => ({ ...prev, [provider]: true }));
    try {
      const result = await aiService.validateApiKey(provider, config.apiKey, config.selectedModel);
      setValidationResults(prev => ({ ...prev, [provider]: result }));

      if (result.valid) {
        config.lastValidatedAt = new Date().toISOString();
        storageService.saveApiKey(config);
        addToast('success', 'Key Validated!', result.message);
      } else {
        addToast('error', 'Validation Failed', result.message);
      }
    } catch (err: any) {
      addToast('error', 'Validation Error', err.message || 'Failed to reach API endpoint.');
    } finally {
      setValidating(prev => ({ ...prev, [provider]: false }));
    }
  };

  const toggleShowKey = (provider: string) => {
    setShowKeys(prev => ({ ...prev, [provider]: !prev[provider] }));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
      {/* Page Header */}
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-brand-500/10 text-brand-300 border border-brand-500/20 text-xs font-semibold mb-2">
          <KeyRound className="w-3.5 h-3.5" />
          <span>Production Security & Zero-Leakage Architecture</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white">API Key & Authentication Security</h1>
        <p className="text-sm text-slate-400 mt-1 max-w-2xl">
          Manage production API keys for external applications, bots, and REST clients. Enforces SHA-256 cryptographic hashing, one-time display, scope authorization, and instant key revocation.
        </p>
      </div>

      {/* Production REST Client API Keys Management */}
      <Card className="border border-slate-700/80 bg-slate-900/90 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center border border-purple-500/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white">External Application API Keys</h3>
                <Badge variant="purple" size="sm">X-API-Key</Badge>
              </div>
              <p className="text-xs text-slate-400">
                Cryptographically hashed before storage (SHA-256) • Raw secrets never stored on disk
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateKeyModalOpen(true)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Generate New API Key
          </Button>
        </div>

        {/* Keys List */}
        <div className="mt-5 space-y-3">
          {productionKeys.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              No custom API keys generated yet. Click &quot;Generate New API Key&quot; to issue your first key.
            </div>
          ) : (
            productionKeys.map(k => (
              <div
                key={k.id}
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition-colors flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1.5 min-w-[240px]">
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-sm text-white">{k.name}</span>
                    <Badge variant={k.status === 'active' ? 'emerald' : 'rose'} size="sm">
                      {k.status.toUpperCase()}
                    </Badge>
                    {k.scopes.map(s => (
                      <span key={s} className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-400 border border-slate-700">
                        {s}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 font-mono text-slate-300">
                    <span className="text-slate-500">Token:</span>
                    <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800 text-cyan-300">{k.maskedKey}</span>
                  </div>

                  <p className="text-[11px] text-slate-500">
                    Created {new Date(k.createdAt).toLocaleDateString()}
                    {k.lastUsedAt && ` • Last used: ${new Date(k.lastUsedAt).toLocaleString()}`}
                    {k.revokedAt && ` • Revoked: ${new Date(k.revokedAt).toLocaleString()}`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {k.status === 'active' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleRevokeKey(k.id, k.name)}
                      className="border-rose-700/50 text-rose-300 hover:bg-rose-950"
                      leftIcon={<XCircle className="w-3.5 h-3.5" />}
                    >
                      Revoke Key
                    </Button>
                  ) : (
                    <span className="text-xs text-rose-400 italic font-semibold">Permanently Revoked</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Direct Server-Side Gemini API Card */}
      <Card className="border-2 border-brand-500/50 bg-gradient-to-br from-brand-950/40 via-slate-900 to-slate-900 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand-600/20 text-brand-400 flex items-center justify-center border border-brand-500/30">
              <Server className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-white">Direct Server-Side Gemini API</h3>
                {serverHealth?.configured ? (
                  <Badge variant="emerald" size="sm">
                    <Check className="w-3 h-3 inline mr-1" />
                    Environment Key Configured
                  </Badge>
                ) : (
                  <Badge variant="amber" size="sm">
                    Awaiting .env GEMINI_API_KEY
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Official @google/genai SDK • Endpoint: <span className="font-mono text-cyan-400">/api/gemini/generate</span>
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={checkServer}
            isLoading={checkingServer}
            leftIcon={<RefreshCw className="w-3.5 h-3.5 text-brand-400" />}
          >
            Check Server Health
          </Button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-200">Secure Server Environment</p>
                <p className="text-slate-400 mt-0.5 leading-relaxed">
                  Key resides in <span className="font-mono text-slate-300">.env</span> as <span className="font-mono text-brand-300">GEMINI_API_KEY</span>. Never exposed to browser clients or logs.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-200">Zero-Hallucination Schema Guard</p>
                <p className="text-slate-400 mt-0.5 leading-relaxed">
                  Strict Zod validation enforces that unmentioned assignees and deadlines are returned strictly as <span className="font-mono text-cyan-300">null</span>.
                </p>
              </div>
            </div>
          </div>

          {serverHealth && (
            <div className={`p-3 rounded-lg flex items-center justify-between text-xs ${
              serverHealth.reachable
                ? 'bg-emerald-950/50 border border-emerald-700/60 text-emerald-300'
                : serverHealth.configured
                ? 'bg-amber-950/50 border border-amber-700/60 text-amber-300'
                : 'bg-slate-950 border border-slate-800 text-slate-400'
            }`}>
              <div className="flex items-center gap-2">
                {serverHealth.reachable ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                )}
                <span>{serverHealth.message}</span>
              </div>
              <span className="font-mono text-[11px] text-slate-500">Model: {serverHealth.model}</span>
            </div>
          )}
        </div>
      </Card>

      {/* Providers list */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-slate-200">Client-Side BYOK (Bring Your Own Key) Fallbacks</h2>
        <p className="text-xs text-slate-400">
          Optionally provide keys for direct browser-to-API execution or alternate LLM providers (OpenAI, Groq).
        </p>

        {PROVIDERS.map(meta => {
          const config = configs.find(c => c.provider === meta.id) || {
            provider: meta.id,
            apiKey: '',
            selectedModel: meta.defaultModel,
            isActive: meta.id === 'gemini'
          };

          const isVisible = showKeys[meta.id] || false;
          const isValidating = validating[meta.id] || false;
          const validationResult = validationResults[meta.id];

          return (
            <Card
              key={meta.id}
              className={`transition-all duration-200 border-2 ${
                config.isActive
                  ? 'border-brand-500 bg-slate-900 shadow-brand-500/10 shadow-xl'
                  : 'border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-brand-400 border border-slate-700">
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-white">{meta.name}</h3>
                      {config.isActive && (
                        <Badge variant="brand" size="sm">Active Client Engine</Badge>
                      )}
                      {meta.supportsAudio && (
                        <Badge variant="emerald" size="sm">Direct Audio Multimodal</Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">{meta.tagline}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!config.isActive && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSetActive(meta.id)}
                    >
                      Set as Active
                    </Button>
                  )}
                  <a
                    href={meta.getKeyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-brand-400 hover:text-brand-300 font-medium px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700 transition-colors"
                  >
                    <span>Get Key</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Form elements */}
              <div className="mt-5 space-y-4">
                <p className="text-xs text-slate-400 leading-relaxed">
                  {meta.instructions}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      {meta.name} API Key
                    </label>
                    <div className="relative">
                      <input
                        type={isVisible ? 'text' : 'password'}
                        value={config.apiKey}
                        onChange={e => handleKeyChange(meta.id, e.target.value)}
                        placeholder={`Enter your ${meta.name} API key...`}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500 font-mono pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => toggleShowKey(meta.id)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                      >
                        {isVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      Model Selection
                    </label>
                    <select
                      value={config.selectedModel}
                      onChange={e => handleModelChange(meta.id, e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-brand-500"
                    >
                      {meta.models.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {validationResult && (
                  <div
                    className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                      validationResult.valid
                        ? 'bg-emerald-950/50 border border-emerald-700/60 text-emerald-300'
                        : 'bg-rose-950/50 border border-rose-700/60 text-rose-300'
                    }`}
                  >
                    {validationResult.valid ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    )}
                    <span>{validationResult.message}</span>
                  </div>
                )}

                {config.lastValidatedAt && (
                  <p className="text-[11px] text-slate-500">
                    Last validated: {new Date(config.lastValidatedAt).toLocaleString()}
                  </p>
                )}

                <div className="pt-2 flex items-center justify-end gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleTestKey(meta.id)}
                    isLoading={isValidating}
                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                  >
                    Test Live Connection
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleSave(meta.id)}
                  >
                    Save Changes
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Modal: Generate Key */}
      <Modal
        isOpen={isCreateKeyModalOpen}
        onClose={() => setIsCreateKeyModalOpen(false)}
        title="Generate Production API Key"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsCreateKeyModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleCreateProductionKey}>
              Generate Key
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateProductionKey} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-300 mb-1">
              Key Name / Purpose
            </label>
            <input
              type="text"
              required
              value={newKeyName}
              onChange={e => setNewKeyName(e.target.value)}
              placeholder="e.g. Zapier Production Sync, Slack Integration, CI/CD"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-300 mb-2">
              Permissions & Scopes
            </label>
            <div className="space-y-2 bg-slate-950 p-3 rounded-xl border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newKeyScopes.includes('read')}
                  onChange={e => {
                    setNewKeyScopes(prev => e.target.checked ? [...prev, 'read'] : prev.filter(s => s !== 'read'));
                  }}
                  className="rounded bg-slate-900 border-slate-700 text-brand-600"
                />
                <div>
                  <span className="font-semibold text-slate-200">read</span>
                  <p className="text-slate-500 text-[11px]">List and retrieve meetings, summaries, decisions, and action items</p>
                </div>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newKeyScopes.includes('write')}
                  onChange={e => {
                    setNewKeyScopes(prev => e.target.checked ? [...prev, 'write'] : prev.filter(s => s !== 'write'));
                  }}
                  className="rounded bg-slate-900 border-slate-700 text-brand-600"
                />
                <div>
                  <span className="font-semibold text-slate-200">write</span>
                  <p className="text-slate-500 text-[11px]">Generate new meeting minutes, create meetings, update action items</p>
                </div>
              </label>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal: One-Time Key Display */}
      {createdRawSecret && (
        <Modal
          isOpen={!!createdRawSecret}
          onClose={() => setCreatedRawSecret(null)}
          title="Save Your API Key"
          footer={
            <Button variant="primary" size="sm" onClick={() => setCreatedRawSecret(null)}>
              I Have Saved My Secret Key
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-amber-950/60 border border-amber-800/80 text-amber-200 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-sm">One-Time Secret Key Display</p>
                <p className="text-[11px] text-amber-300/80 mt-1 leading-relaxed">
                  Please copy your API key now and store it securely. For your security, this key is cryptographically hashed with SHA-256 before storage and <strong>will never be shown again</strong>.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-slate-400 mb-1.5 font-semibold">
                Secret API Key for &quot;{createdRawSecret.name}&quot;
              </label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={createdRawSecret.key}
                  className="w-full bg-slate-950 border border-brand-500/80 rounded-lg p-2.5 font-mono text-xs text-brand-300 font-bold tracking-wide select-all"
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => copyToClipboard(createdRawSecret.key, 'API Key copied to clipboard!')}
                  leftIcon={<Copy className="w-3.5 h-3.5" />}
                >
                  Copy
                </Button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Use this key by passing the HTTP header: <code className="bg-slate-950 px-1 py-0.5 rounded text-slate-300">X-API-Key: {createdRawSecret.key.slice(0, 15)}...</code>
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
};

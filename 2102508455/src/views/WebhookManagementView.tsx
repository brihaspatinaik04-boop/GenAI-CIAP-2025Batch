import React, { useState, useEffect } from 'react';
import { WebhookConfig, WebhookEvent, WebhookLog } from '../types';
import { storageService } from '../services/storageService';
import { webhookService } from '../services/webhookService';
import { useToast } from '../components/common/Toast';
import { Card, CardHeader } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { 
  Webhook, 
  Plus, 
  Send, 
  Trash2, 
  Edit3, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Code2, 
  Activity, 
  RotateCw,
  ExternalLink
} from 'lucide-react';

export const WebhookManagementView: React.FC = () => {
  const { addToast } = useToast();
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [logs, setLogs] = useState<WebhookLog[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWebhook, setEditingWebhook] = useState<WebhookConfig | null>(null);
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<WebhookLog | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [events, setEvents] = useState<WebhookEvent[]>(['meeting.completed', 'action_items.generated']);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setWebhooks(storageService.getWebhooks());
    setLogs(storageService.getWebhookLogs());
  };

  const handleOpenModal = (wh?: WebhookConfig) => {
    if (wh) {
      setEditingWebhook(wh);
      setName(wh.name);
      setUrl(wh.url);
      setSecret(wh.secret);
      setEvents(wh.events);
      setIsActive(wh.isActive);
    } else {
      setEditingWebhook(null);
      setName('');
      setUrl('');
      setSecret(`whsec_${Math.random().toString(36).substring(2, 12)}`);
      setEvents(['meeting.completed', 'action_items.generated']);
      setIsActive(true);
    }
    setIsModalOpen(true);
  };

  const handleSaveWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim()) {
      addToast('error', 'Missing Fields', 'Please specify a name and valid destination URL.');
      return;
    }

    const newConfig: WebhookConfig = {
      id: editingWebhook ? editingWebhook.id : `wh-${Date.now()}`,
      name: name.trim(),
      url: url.trim(),
      secret: secret.trim(),
      events,
      isActive,
      createdAt: editingWebhook ? editingWebhook.createdAt : new Date().toISOString(),
      lastStatus: editingWebhook?.lastStatus,
      lastTriggeredAt: editingWebhook?.lastTriggeredAt
    };

    storageService.saveWebhook(newConfig);
    loadData();
    setIsModalOpen(false);
    addToast('success', editingWebhook ? 'Webhook Updated' : 'Webhook Created', `Configured ${name.trim()} successfully.`);
  };

  const handleDeleteWebhook = (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete webhook "${name}"?`)) {
      storageService.deleteWebhook(id);
      loadData();
      addToast('info', 'Webhook Deleted', `Removed ${name}.`);
    }
  };

  const handleToggleEvent = (ev: WebhookEvent) => {
    setEvents(prev =>
      prev.includes(ev) ? prev.filter(e => e !== ev) : [...prev, ev]
    );
  };

  const handleTestWebhook = async (webhook: WebhookConfig) => {
    setTestingWebhookId(webhook.id);
    try {
      const log = await webhookService.testWebhook(webhook);
      loadData();
      if (log.status === 'success') {
        addToast('success', 'Test Dispatched', `Endpoint returned HTTP ${log.responseCode || 200}`);
      } else {
        addToast('error', 'Test Failed', log.error || `HTTP ${log.responseCode || 'Failed'}`);
      }
    } catch (err: any) {
      addToast('error', 'Dispatch Error', err.message);
    } finally {
      setTestingWebhookId(null);
    }
  };

  const handleClearLogs = () => {
    storageService.clearWebhookLogs();
    setLogs([]);
    addToast('info', 'Logs Cleared', 'Webhook delivery history has been reset.');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-xs font-semibold mb-2">
            <Webhook className="w-3.5 h-3.5" />
            <span>Event Automation & Integrations</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white">Webhook Management</h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Automatically broadcast finalized meeting minutes, decisions, and action items to Slack, Discord, Zapier, Make, Jira, or custom HTTP endpoints.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => handleOpenModal()}
          leftIcon={<Plus className="w-4 h-4" />}
        >
          Add Webhook
        </Button>
      </div>

      {/* Webhook Endpoints List */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
          <Activity className="w-4 h-4 text-brand-400" />
          Configured Endpoints ({webhooks.length})
        </h2>

        {webhooks.length === 0 ? (
          <Card className="text-center py-12 border-dashed">
            <Webhook className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-300">No Webhooks Configured</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Add a webhook URL to automatically push summaries and action items into your team workflows.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => handleOpenModal()}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Configure First Webhook
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {webhooks.map(wh => {
              const isTesting = testingWebhookId === wh.id;
              return (
                <Card key={wh.id} className="hover:border-slate-700">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <h3 className="font-bold text-base text-white">{wh.name}</h3>
                        <Badge variant={wh.isActive ? 'emerald' : 'slate'} size="sm">
                          {wh.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                        {wh.lastStatus && (
                          <Badge variant={wh.lastStatus === 'success' ? 'emerald' : 'rose'} size="sm">
                            Last: {wh.lastStatus.toUpperCase()}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-xs font-mono text-slate-400 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 max-w-xl truncate">
                        <span className="text-cyan-400 font-bold">POST</span>
                        <span className="truncate">{wh.url}</span>
                      </div>

                      {/* Event chips */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] text-slate-500 font-medium">Subscribed events:</span>
                        {wh.events.map(ev => (
                          <span
                            key={ev}
                            className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700"
                          >
                            {ev}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleTestWebhook(wh)}
                        isLoading={isTesting}
                        leftIcon={<Send className="w-3.5 h-3.5 text-brand-400" />}
                      >
                        Send Test Ping
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenModal(wh)}
                      >
                        <Edit3 className="w-4 h-4 text-slate-400" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteWebhook(wh.id, wh.name)}
                      >
                        <Trash2 className="w-4 h-4 text-rose-400" />
                      </Button>
                    </div>
                  </div>

                  {wh.lastTriggeredAt && (
                    <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] text-slate-500 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Last triggered: {new Date(wh.lastTriggeredAt).toLocaleString()}</span>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Webhook Delivery Logs */}
      <div className="space-y-4 pt-6 border-t border-slate-800">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
              <Code2 className="w-4 h-4 text-cyan-400" />
              Recent Dispatch & Delivery Logs ({logs.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">Real HTTP delivery audit trail and response status</p>
          </div>
          {logs.length > 0 && (
            <Button variant="ghost" size="sm" onClick={handleClearLogs}>
              Clear History
            </Button>
          )}
        </div>

        {logs.length === 0 ? (
          <Card className="text-center py-8 text-xs text-slate-500">
            No delivery events recorded yet. Trigger a meeting or click &quot;Send Test Ping&quot; above.
          </Card>
        ) : (
          <div className="space-y-2">
            {logs.slice(0, 10).map(log => (
              <div
                key={log.id}
                onClick={() => setSelectedLog(log)}
                className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 cursor-pointer transition-colors flex items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3">
                  {log.status === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <span className="font-semibold text-slate-200">{log.webhookName}</span>
                    <span className="text-slate-500 ml-2 font-mono">[{log.event}]</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-slate-400">
                  {log.responseCode && (
                    <span className={`font-mono font-bold px-1.5 py-0.5 rounded ${log.status === 'success' ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'}`}>
                      {log.responseCode}
                    </span>
                  )}
                  <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Webhook Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingWebhook ? 'Edit Webhook Endpoint' : 'Register New Webhook'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={handleSaveWebhook}>
              Save Webhook
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveWebhook} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Webhook Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. Slack Engineering Alerts or Zapier Pipeline"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Target Payload URL (POST)
            </label>
            <input
              type="url"
              required
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/... or https://webhook.site/..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Signing Secret (Header: X-MinuteCraft-Secret)
            </label>
            <input
              type="text"
              value={secret}
              onChange={e => setSecret(e.target.value)}
              placeholder="whsec_..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2">
              Event Subscriptions
            </label>
            <div className="space-y-2">
              {[
                { id: 'meeting.completed' as WebhookEvent, label: 'meeting.completed (Fired when minutes and summaries are finalized)' },
                { id: 'action_items.generated' as WebhookEvent, label: 'action_items.generated (Fired when action items are extracted)' },
                { id: 'decision.logged' as WebhookEvent, label: 'decision.logged (Fired when key decisions are identified)' },
              ].map(item => (
                <label key={item.id} className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={events.includes(item.id)}
                    onChange={() => handleToggleEvent(item.id)}
                    className="rounded bg-slate-950 border-slate-700 text-cyan-600 focus:ring-0"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2">
            <input
              type="checkbox"
              id="isActiveCheck"
              checked={isActive}
              onChange={e => setIsActive(e.target.checked)}
              className="rounded bg-slate-950 border-slate-700 text-cyan-600"
            />
            <label htmlFor="isActiveCheck" className="text-xs text-slate-300 cursor-pointer">
              Active and ready to receive dispatches
            </label>
          </div>
        </form>
      </Modal>

      {/* Inspect Log Modal */}
      {selectedLog && (
        <Modal
          isOpen={!!selectedLog}
          onClose={() => setSelectedLog(null)}
          title={`Delivery Log Details: ${selectedLog.webhookName}`}
          maxWidth="2xl"
          footer={
            <Button variant="outline" size="sm" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-4 bg-slate-950 p-3 rounded-xl border border-slate-800">
              <div>
                <span className="text-slate-500">Status:</span>
                <span className={`ml-2 font-bold ${selectedLog.status === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {selectedLog.status.toUpperCase()} ({selectedLog.responseCode || 'N/A'})
                </span>
              </div>
              <div>
                <span className="text-slate-500">Timestamp:</span>
                <span className="ml-2 text-slate-200">{new Date(selectedLog.timestamp).toLocaleString()}</span>
              </div>
            </div>

            {selectedLog.error && (
              <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300">
                <span className="font-bold">Error:</span> {selectedLog.error}
              </div>
            )}

            <div>
              <p className="font-semibold text-slate-300 mb-1">Payload Sent:</p>
              <pre className="bg-slate-950 p-3 rounded-lg border border-slate-800 overflow-x-auto text-[11px] text-slate-300 max-h-56">
                {JSON.stringify(selectedLog.payload, null, 2)}
              </pre>
            </div>

            {selectedLog.responseBody && (
              <div>
                <p className="font-semibold text-slate-300 mb-1">Response Body Preview:</p>
                <pre className="bg-slate-950 p-3 rounded-lg border border-slate-800 overflow-x-auto text-[11px] text-slate-400 max-h-32">
                  {selectedLog.responseBody}
                </pre>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

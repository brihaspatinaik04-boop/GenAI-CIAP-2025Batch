import { AIProvider, ApiKeyConfig, Decision, ActionItem, Meeting } from '../types';

interface GenerationInput {
  title?: string;
  transcript?: string;
  audioBase64?: string;
  audioMimeType?: string;
  providerConfig?: ApiKeyConfig;
  preferServer?: boolean;
}

interface ParsedAIResult {
  title: string;
  summary: string;
  keyTopics: string[];
  decisions: Decision[];
  actionItems: ActionItem[];
  attendees: string[];
  tags: string[];
  duration?: string;
}

const SYSTEM_INSTRUCTION = `You are an expert Executive Assistant and Technical Project Manager.
Analyze the provided meeting content and generate structured, comprehensive meeting minutes and actionable takeaways.

CRITICAL ACCURACY CONSTRAINTS:
1. NEVER invent, extrapolate, or hallucinate missing attendee names, assignees, or deadlines.
2. If a task does NOT explicitly specify an assignee in the transcript, set "assignee" strictly to null.
3. If a task does NOT explicitly mention a due date or deadline in the transcript, set "deadline" strictly to null.

You MUST output strictly a valid JSON object matching the schema:
{
  "title": "A concise and descriptive meeting title",
  "duration": "Estimated duration e.g. '35 mins'",
  "attendees": ["List of detected or identified attendees"],
  "tags": ["Relevant categorizing tags"],
  "summary": "Thorough, professional executive summary",
  "keyTopics": ["Discussion points"],
  "decisions": [
    {
      "id": "dec-1",
      "decision": "Concrete decision made",
      "rationale": "Clear rationale",
      "impact": "high" // or "medium" or "low"
    }
  ],
  "actionItems": [
    {
      "id": "act-1",
      "task": "Specific actionable task",
      "assignee": "Name of assigned person or null if unmentioned",
      "dueDate": "Explicit due date or null if unmentioned",
      "priority": "high", // or "medium" or "low"
      "status": "pending"
    }
  ]
}
Do NOT include markdown fences, output pure JSON only.`;

export const aiService = {
  /**
   * Check Server-Side Gemini API health & configuration status.
   */
  async checkServerHealth(): Promise<{ configured: boolean; model: string; reachable: boolean; message: string }> {
    try {
      const res = await fetch('/api/gemini/health');
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return {
          configured: data.configured ?? false,
          model: data.model ?? 'gemini-2.5-flash',
          reachable: false,
          message: data.message || `Server returned HTTP ${res.status}`
        };
      }
      const json = await res.json();
      const geminiInfo = json.data?.gemini || json;
      return {
        configured: Boolean(geminiInfo.configured),
        model: geminiInfo.model || 'gemini-2.5-flash',
        reachable: Boolean(geminiInfo.reachable ?? true),
        message: geminiInfo.message || 'Server online'
      };
    } catch (err: any) {
      return {
        configured: false,
        model: 'gemini-2.5-flash',
        reachable: false,
        message: 'Could not reach server health endpoint.'
      };
    }
  },

  /**
   * Execute meeting minutes generation via direct server-side Google Gemini endpoint.
   * Supports transcripts, audio recordings, or combined input.
   */
  async generateViaServer(
    transcript?: string, 
    title?: string, 
    audioBase64?: string, 
    audioMimeType?: string
  ): Promise<ParsedAIResult> {
    const cleanBase64 = audioBase64 
      ? (audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64)
      : undefined;

    const res = await fetch('/api/meetings/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        transcript: transcript || undefined, 
        title: title || undefined, 
        audioBase64: cleanBase64, 
        audioMimeType 
      })
    });

    const json = await res.json().catch(() => ({}));

    if (!res.ok || !json.success) {
      const err = json.error || {};
      throw new Error(err.message || `Server error (${res.status}): ${err.code || 'UNKNOWN'}`);
    }

    const data = json.data;
    const estDuration = transcript 
      ? `${Math.max(15, Math.round(transcript.split(/\s+/).length / 130))} mins`
      : '30 mins';

    return {
      title: data.title || title || 'Untitled Meeting Minutes',
      duration: data.duration || estDuration,
      summary: data.summary,
      keyTopics: data.keyPoints || [],
      decisions: (data.decisions || []).map((d: any, i: number) => ({
        id: d.id || `dec-${Date.now()}-${i}`,
        decision: d.decision,
        rationale: d.rationale,
        impact: d.impact || 'medium'
      })),
      actionItems: (data.actionItems || []).map((a: any, i: number) => ({
        id: a.id || `act-${Date.now()}-${i}`,
        task: a.task,
        assignee: a.assignee ?? 'Unassigned',
        dueDate: a.deadline ?? 'No deadline set',
        priority: a.priority || 'medium',
        status: a.status || 'pending'
      })),
      attendees: data.attendees || [],
      tags: data.tags || ['General']
    };
  },

  /**
   * Validate that a client API key is genuine by executing a live test query.
   */
  async validateApiKey(provider: AIProvider, apiKey: string, model: string): Promise<{ valid: boolean; message: string }> {
    if (!apiKey || apiKey.trim() === '') {
      return { valid: false, message: 'API key is required.' };
    }

    try {
      if (provider === 'gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Respond with exactly: OK' }] }],
            generationConfig: { maxOutputTokens: 10 }
          })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData.error?.message || `HTTP ${response.status}: ${response.statusText}`;
          return { valid: false, message: `Google Gemini validation failed: ${errMsg}` };
        }
        return { valid: true, message: 'Google Gemini API key verified successfully!' };
      }

      if (provider === 'openai') {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey.trim()}`
          },
          body: JSON.stringify({
            model: model || 'gpt-4o-mini',
            messages: [{ role: 'user', content: 'Respond with exactly: OK' }],
            max_tokens: 5
          })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData.error?.message || `HTTP ${response.status}: ${response.statusText}`;
          return { valid: false, message: `OpenAI validation failed: ${errMsg}` };
        }
        return { valid: true, message: 'OpenAI API key verified successfully!' };
      }

      if (provider === 'groq') {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey.trim()}`
          },
          body: JSON.stringify({
            model: model || 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: 'Respond with exactly: OK' }],
            max_tokens: 5
          })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData.error?.message || `HTTP ${response.status}: ${response.statusText}`;
          return { valid: false, message: `Groq validation failed: ${errMsg}` };
        }
        return { valid: true, message: 'Groq API key verified successfully!' };
      }

      return { valid: false, message: `Unsupported provider: ${provider}` };
    } catch (err: any) {
      return { valid: false, message: `Network/API error: ${err.message || 'Connection failed'}` };
    }
  },

  /**
   * Process meeting transcript or audio file.
   * Prioritizes direct server-side Gemini integration when transcript is provided and server is configured,
   * while supporting client-side BYOK and audio upload.
   */
  async generateMeetingMinutes(input: GenerationInput): Promise<ParsedAIResult> {
    const { providerConfig, transcript, audioBase64, audioMimeType, title } = input;

    // Check if server-side Gemini is available and preferred
    if (transcript || audioBase64) {
      const serverHealth = await this.checkServerHealth();
      if (serverHealth.configured && serverHealth.reachable) {
        return this.generateViaServer(transcript, title, audioBase64, audioMimeType);
      }
    }

    if (!providerConfig || !providerConfig.apiKey) {
      throw new Error('No active API key configured. Either set GEMINI_API_KEY in the server .env file or enter your API key in the API Key Management tab.');
    }

    if (!transcript && !audioBase64) {
      throw new Error('Please provide a meeting transcript or upload an audio file.');
    }

    let rawOutput = '';

    if (providerConfig.provider === 'gemini') {
      const parts: any[] = [];
      parts.push({
        text: `${SYSTEM_INSTRUCTION}\n\nMeeting Title Context: ${title || 'Meeting'}`
      });

      if (transcript) {
        parts.push({
          text: `Here is the meeting transcript:\n\n${transcript}`
        });
      }

      if (audioBase64) {
        const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
        parts.push({
          inlineData: {
            mimeType: audioMimeType || 'audio/mp3',
            data: cleanBase64
          }
        });
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${providerConfig.selectedModel || 'gemini-1.5-flash'}:generateContent?key=${providerConfig.apiKey.trim()}`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1
          }
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `Google Gemini API returned error ${response.status}`);
      }

      const data = await response.json();
      rawOutput = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (providerConfig.provider === 'openai' || providerConfig.provider === 'groq') {
      if (audioBase64 && !transcript) {
        throw new Error(`${providerConfig.provider.toUpperCase()} requires a transcript. Use Google Gemini for direct audio file upload processing or provide transcript text.`);
      }

      const endpoint = providerConfig.provider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : 'https://api.groq.com/openai/v1/chat/completions';

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${providerConfig.apiKey.trim()}`
        },
        body: JSON.stringify({
          model: providerConfig.selectedModel,
          messages: [
            { role: 'system', content: SYSTEM_INSTRUCTION },
            { role: 'user', content: `Meeting Title Context: ${title || 'Meeting'}\n\nTranscript:\n${transcript}` }
          ],
          response_format: { type: 'json_object' }
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `${providerConfig.provider.toUpperCase()} API returned error ${response.status}`);
      }

      const data = await response.json();
      rawOutput = data.choices?.[0]?.message?.content || '';
    }

    return this.parseAIResponse(rawOutput, title);
  },

  /**
   * Safely parses JSON response from LLM, cleaning any markdown fences.
   */
  parseAIResponse(raw: string, fallbackTitle?: string): ParsedAIResult {
    let cleaned = raw.trim();
    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```\s*/i, '').replace(/\s*```$/, '');
    }

    try {
      const parsed = JSON.parse(cleaned);
      return {
        title: parsed.title || fallbackTitle || 'Untitled Meeting Minutes',
        duration: parsed.duration || '30 mins',
        summary: parsed.summary || 'Summary could not be extracted.',
        keyTopics: Array.isArray(parsed.keyTopics) ? parsed.keyTopics : (Array.isArray(parsed.keyPoints) ? parsed.keyPoints : []),
        decisions: (parsed.decisions || []).map((d: any, i: number) => ({
          id: d.id || `dec-${Date.now()}-${i}`,
          decision: d.decision || String(d),
          rationale: d.rationale || 'Consensus reached during discussion.',
          impact: d.impact || 'medium'
        })),
        actionItems: (parsed.actionItems || []).map((a: any, i: number) => ({
          id: a.id || `act-${Date.now()}-${i}`,
          task: a.task || String(a),
          assignee: a.assignee ?? 'Unassigned',
          dueDate: a.dueDate || a.deadline || 'No deadline set',
          priority: a.priority || 'medium',
          status: a.status || 'pending'
        })),
        attendees: Array.isArray(parsed.attendees) ? parsed.attendees : [],
        tags: Array.isArray(parsed.tags) ? parsed.tags : ['General']
      };
    } catch (e) {
      console.error('Failed to parse AI JSON:', cleaned);
      throw new Error('AI returned an unparseable response structure. Please try again.');
    }
  }
};

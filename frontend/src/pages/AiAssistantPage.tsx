import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bot,
  Send,
  Wrench,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Loader2,
  Server,
  KeyRound,
  RotateCcw,
} from 'lucide-react';
import { apiRequest, streamAiChat } from '../services/api';
import { useToast } from '../contexts/ToastContext';

interface AiStatus {
  openAiConfigured: boolean;
  model: string;
  mcpServer: { reachable: boolean; toolsCount?: number };
  authorizedToolsCount: number;
}

interface ToolBadge {
  name: string;
  status: 'running' | 'ok' | 'error';
  summary?: string;
}

interface ConfirmationPrompt {
  confirmationId: string;
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
  expiresAt: string;
  state: 'PENDING' | 'EXECUTED' | 'CANCELLED' | 'FAILED';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tools?: ToolBadge[];
  confirmations?: ConfirmationPrompt[];
  error?: boolean;
}

const SAMPLE_QUESTIONS = [
  'Show all registered farmers.',
  'Find farmer Ajay Bhosale.',
  'Show the farmers from Kopargaon.',
  'How much sugarcane did Rahul Deshmukh supply?',
  'Show the pending payments of all farmers.',
  'Which farmer supplied the highest quantity of sugarcane?',
  'Calculate the total sugarcane supplied this season.',
  'Show the payment history of Ganesh Patil.',
  'Find farmers whose land area is greater than 5 acres.',
  'Generate a monthly sugarcane supply report.',
];

export default function AiAssistantPage() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [previousResponseId, setPreviousResponseId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  useEffect(() => {
    apiRequest<AiStatus>('/ai/status')
      .then(setStatus)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || streaming) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', content: prompt };
    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      tools: [],
      confirmations: [],
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput('');
    setStreaming(true);

    try {
      await streamAiChat({ message: prompt, previousResponseId }, (evt) => {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== assistantId) return m;
            if (evt.type === 'delta') {
              return { ...m, content: m.content + (evt.text ?? '') };
            }
            if (evt.type === 'tool_start' && evt.toolName) {
              return {
                ...m,
                tools: [...(m.tools ?? []), { name: evt.toolName, status: 'running' }],
              };
            }
            if (evt.type === 'tool_result' && evt.toolName) {
              const tools = [...(m.tools ?? [])];
              const idx = tools.findIndex((t) => t.name === evt.toolName && t.status === 'running');
              const updated: ToolBadge = {
                name: evt.toolName,
                status: evt.ok ? 'ok' : 'error',
                summary: evt.summary,
              };
              if (idx >= 0) tools[idx] = updated;
              else tools.push(updated);
              return { ...m, tools };
            }
            if (evt.type === 'confirmation_required' && evt.confirmationId && evt.toolName) {
              const c: ConfirmationPrompt = {
                confirmationId: evt.confirmationId,
                toolName: evt.toolName,
                args: evt.args ?? {},
                summary: evt.summary ?? '',
                expiresAt: evt.expiresAt ?? '',
                state: 'PENDING',
              };
              return { ...m, confirmations: [...(m.confirmations ?? []), c] };
            }
            if (evt.type === 'done' && evt.responseId) {
              setPreviousResponseId(evt.responseId);
              return m;
            }
            if (evt.type === 'error') {
              return {
                ...m,
                error: true,
                content: evt.message ?? 'AI Assistant encountered an error.',
              };
            }
            return m;
          })
        );
      });
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                error: true,
                content: err instanceof Error ? err.message : 'Unable to reach AI backend.',
              }
            : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  const handleConfirmation = async (msgId: string, confirmationId: string, action: 'confirm' | 'cancel') => {
    try {
      await apiRequest(`/ai/confirmations/${confirmationId}/${action}`, { method: 'POST' });
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId) return m;
          return {
            ...m,
            confirmations: (m.confirmations ?? []).map((c) =>
              c.confirmationId === confirmationId
                ? { ...c, state: action === 'confirm' ? 'EXECUTED' : 'CANCELLED' }
                : c
            ),
          };
        })
      );
      showToast(
        action === 'confirm'
          ? 'Action confirmed and executed securely via MCP server.'
          : 'Pending action cancelled.',
        action === 'confirm' ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to process confirmation', 'error');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const resetChat = () => {
    setMessages([]);
    setPreviousResponseId(null);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] gap-4">
      {/* Header & Live Integration Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-cane-950 flex items-center gap-2">
            <Bot className="h-6 w-6 text-cane-700" />
            AI Factory Assistant
          </h1>
          <p className="text-sm text-slate-500">
            OpenAI Responses API → MCP Client → Streamable HTTP MCP Server → PostgreSQL
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium border ${
              status?.openAiConfigured
                ? 'bg-cane-50 text-cane-800 border-cane-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {status?.openAiConfigured ? `OpenAI Ready (${status.model})` : 'OPENAI_API_KEY Not Set'}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium border ${
              status?.mcpServer.reachable
                ? 'bg-cane-50 text-cane-800 border-cane-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            {status?.mcpServer.reachable
              ? `MCP Online (${status.authorizedToolsCount} tools)`
              : 'MCP Unreachable'}
          </span>
          {messages.length > 0 && (
            <button onClick={resetChat} className="btn-secondary !py-1 !px-2.5 !text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              New Chat
            </button>
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="card flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-5 py-6">
              <div className="h-14 w-14 rounded-2xl bg-cane-100 text-cane-800 flex items-center justify-center">
                <Bot className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-cane-950">Ask about Farmers, Supply, Weighments or Payments</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Every answer fetches real-time data from PostgreSQL strictly through authorized MCP tools.
                  No unrestricted SQL access is ever given to the AI.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                {SAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendMessage(q)}
                    className="text-left rounded-lg border border-cane-200/80 bg-cane-50/50 px-3.5 py-2.5 text-xs font-medium text-cane-900 transition hover:bg-cane-100/70"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-cane-800 text-white'
                      : m.error
                      ? 'bg-red-50 border border-red-200 text-red-900'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {/* MCP Tool Trace Badges */}
                  {m.tools && m.tools.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      {m.tools.map((t, idx) => (
                        <span
                          key={`${t.name}-${idx}`}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono border ${
                            t.status === 'running'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : t.status === 'ok'
                              ? 'bg-cane-50 text-cane-800 border-cane-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {t.status === 'running' ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Wrench className="h-3 w-3" />
                          )}
                          {t.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Message Text */}
                  <div className="whitespace-pre-wrap break-words">
                    {m.content || (streaming && m.role === 'assistant' ? 'Thinking...' : '')}
                  </div>

                  {/* Confirmation Cards for Mutations */}
                  {m.confirmations &&
                    m.confirmations.map((c) => (
                      <div
                        key={c.confirmationId}
                        className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-slate-800"
                      >
                        <div className="flex items-center gap-2 font-semibold text-amber-900">
                          <ShieldAlert className="h-4 w-4 text-amber-700" />
                          Confirmation Required: <span className="font-mono">{c.toolName}</span>
                        </div>
                        <p className="mt-1.5 text-slate-700">{c.summary}</p>
                        <pre className="mt-2 rounded-lg bg-white/90 border border-amber-200 p-2 overflow-x-auto text-[11px]">
                          {JSON.stringify(c.args, null, 2)}
                        </pre>
                        {c.state === 'PENDING' ? (
                          <div className="mt-3 flex items-center gap-2">
                            <button
                              onClick={() => handleConfirmation(m.id, c.confirmationId, 'confirm')}
                              className="btn-primary !py-1.5 !px-3 !text-xs"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirm & Execute
                            </button>
                            <button
                              onClick={() => handleConfirmation(m.id, c.confirmationId, 'cancel')}
                              className="btn-secondary !py-1.5 !px-3 !text-xs"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <p className="mt-2 font-semibold text-cane-800">Status: {c.state}</p>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-white p-3.5 flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question (e.g., Show pending payments of all farmers)..."
            disabled={streaming}
            className="input-field flex-1"
          />
          <button type="submit" disabled={streaming || !input.trim()} className="btn-primary">
            {streaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}

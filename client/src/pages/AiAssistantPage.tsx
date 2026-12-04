import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, ShieldCheck, Sparkles, Trash2, User } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  meta?: { mode: string; model: string };
}

const SUGGESTED_QUESTIONS = [
  'What is the total loan portfolio?',
  'Which loan applications are pending approval?',
  'Identify customers with high-risk profiles.',
  "Summarize this month's financial performance.",
  'Which insurance policies are expiring soon?',
  'Show unusual transaction patterns in the sample dataset.',
  'Provide a summary of customer acquisition trends.',
];

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    '### Hello! I am FinNova AI\nI provide grounded analytical summaries across your BFSI portfolio using authorized server-side data.\n\n- Ask about loan portfolios, pending underwriting approvals, high-risk customers, expiring policies, or unusual transaction patterns.\n- I never invent financial figures or make autonomous lending, insurance, or compliance decisions.',
  timestamp: new Date().toISOString(),
};

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-sm font-bold text-[#10243A] pt-1">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <div key={idx} className="rounded-lg border-l-4 border-[#13B8A6] bg-teal-50/60 px-3 py-2 text-xs text-slate-700 italic">
              {renderInline(trimmed.slice(2))}
            </div>
          );
        }
        if (trimmed.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#13B8A6] shrink-0" />
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-[#10243A]">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function AiAssistantPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem('finnova_ai_chat');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [WELCOME_MESSAGE];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sessionStorage.setItem('finnova_ai_chat', JSON.stringify(messages));
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!promptText) setInput('');
    setLoading(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => m.id !== 'welcome')
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await apiRequest<{ reply: string; mode: string; model: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text, history: historyPayload }),
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toISOString(),
        meta: { mode: res.mode, model: res.model },
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      toast('FinNova AI Error', err instanceof Error ? err.message : 'Unable to reach FinNova AI.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const clearConversation = () => {
    setMessages([WELCOME_MESSAGE]);
    sessionStorage.removeItem('finnova_ai_chat');
    toast('Conversation Cleared', 'Started a fresh FinNova AI session.', 'info');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="FinNova AI Financial Assistant"
        description="Server-side Gemini-powered financial analyst grounded strictly in authorized FinNova portfolio data."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'AI Financial Assistant' }]}
        actions={
          <button
            type="button"
            onClick={clearConversation}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Conversation
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Suggested Prompts & Governance Sidebar */}
        <div className="lg:col-span-1 space-y-4">
          <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#10243A] mb-3">
              <Sparkles className="h-4 w-4 text-[#13B8A6]" />
              Suggested Questions
            </div>
            <div className="space-y-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => sendMessage(q)}
                  className="w-full text-left rounded-lg border border-slate-200 bg-slate-50 hover:border-[#13B8A6] hover:bg-teal-50/40 px-3 py-2 text-xs font-medium text-[#10243A] transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-xs text-slate-700 space-y-2">
            <div className="flex items-center gap-2 font-bold text-[#10243A]">
              <ShieldCheck className="h-4 w-4 text-[#13B8A6]" />
              AI Governance Guardrails
            </div>
            <p className="leading-relaxed">
              FinNova AI queries authorized backend metrics only and will clearly state when data is unavailable.
              It does <strong>not</strong> make autonomous lending, investment, insurance, or compliance decisions.
            </p>
          </div>
        </div>

        {/* Chat Thread */}
        <div className="lg:col-span-3 rounded-xl border border-slate-200/80 bg-white shadow-xs flex flex-col h-[640px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-[#10243A] text-[#13B8A6] flex items-center justify-center">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#10243A]">FinNova AI</p>
                <p className="text-[11px] text-slate-500">Signed in as {user?.name} ({user?.role})</p>
              </div>
            </div>
            <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[10px] font-bold text-[#0F9D8D]">
              GROUNDED SERVER ENDPOINT
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-start gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                    m.role === 'user' ? 'bg-[#10243A] text-white' : 'bg-[#13B8A6]/15 text-[#0F9D8D]'
                  }`}
                >
                  {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </div>
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 ${
                    m.role === 'user'
                      ? 'bg-[#10243A] text-white rounded-tr-xs'
                      : 'bg-slate-50 border border-slate-200/80 text-slate-800 rounded-tl-xs'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="text-sm">{m.content}</p>
                  ) : (
                    renderFormattedText(m.content)
                  )}
                  {m.meta && (
                    <p className="mt-2 text-[10px] text-slate-400">
                      Source: {m.meta.mode === 'gemini' ? `Gemini (${m.meta.model})` : 'FinNova Grounded Analytics Engine'}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-full bg-[#13B8A6]/15 text-[#0F9D8D] flex items-center justify-center">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#13B8A6] animate-ping" />
                  Querying authorized BFSI dataset...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="border-t border-slate-100 p-4 bg-white flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask FinNova AI about loans, deposits, risk profiles, policies, or transactions..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:bg-white focus:border-[#13B8A6] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#13B8A6] hover:bg-[#0F9D8D] px-4 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, MessageSquare, Send, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AppView } from '../lib/types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface AssistantWidgetProps {
  onNavigate: (view: AppView) => void;
}

const QUICK_PROMPTS = [
  'How do I sell or get shop offers?',
  'How does free donation work?',
  'How do I restyle an old garment?',
  'Which role should I sign in as?',
];

const SHORTCUTS: Array<{ label: string; view: AppView }> = [
  { label: 'Upload', view: 'upload' },
  { label: 'Shops', view: 'shops' },
  { label: 'Donate', view: 'donate' },
  { label: 'Restyle', view: 'restyle' },
  { label: 'Account', view: 'account' },
];

export function AssistantWidget({ onNavigate }: AssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to ReWear AI. Ask me anything about uploading clothes, getting shopkeeper bids, donating for free, restyling garments, or signing in.',
    },
  ]);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [open, messages, sending]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map(({ role, text }) => ({ role, text }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError('');
    setSending(true);

    try {
      const res = await apiRequest<{ reply: string }>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not get an answer right now. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleShortcut = (view: AppView) => {
    onNavigate(view);
    setOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end gap-3">
      {open && (
        <section
          aria-label="ReWear AI Assistant"
          className="w-[calc(100vw-2.5rem)] sm:w-[390px] h-[min(560px,calc(100vh-7rem))] bg-[#FAF8F4] border border-[#D8D1C4] shadow-xl rounded-lg flex flex-col overflow-hidden animate-fade-up"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#1F4A38] text-white flex items-center justify-between gap-3 shrink-0">
            <div>
              <h2 className="font-display text-lg font-medium leading-tight">ReWear Assistant</h2>
              <p className="text-[11px] text-white/80">Ask anything about using the app</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI assistant"
              className="w-8 h-8 inline-flex items-center justify-center rounded-md text-white/85 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Page Shortcuts */}
          <div className="px-3 py-2 bg-white border-b border-[#E4DFD5] flex items-center gap-1.5 overflow-x-auto shrink-0">
            {SHORTCUTS.map((s) => (
              <button
                key={s.view}
                type="button"
                onClick={() => handleShortcut(s.view)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#1F4A38] bg-[#EDF3EF] hover:bg-[#DFEAE3] rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <span>{s.label}</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 text-[13px] leading-relaxed rounded-md whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#1F4A38] text-white'
                      : 'bg-white border border-[#E4DFD5] text-[#1B1F1C]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && !sending && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-medium text-[#5A625B]">Common questions</p>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="w-full text-left px-3 py-2 text-xs text-[#1B1F1C] bg-white border border-[#E4DFD5] hover:border-[#1F4A38] hover:text-[#1F4A38] rounded-md transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2.5 text-xs text-[#5A625B] bg-white border border-[#E4DFD5] rounded-md animate-pulse">
                  Thinking...
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 text-xs text-[#7A440A] bg-[#FBF3E8] border border-[#E5C9A3] rounded-md" role="alert">
                {error}
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-3 bg-white border-t border-[#E4DFD5] flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about selling, donating, restyling..."
              maxLength={600}
              disabled={sending}
              aria-label="Ask ReWear Assistant a question"
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E4DFD5] rounded-md text-[#1B1F1C] placeholder:text-[#7A827B] focus:outline-none focus:border-[#1F4A38] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="w-9 h-9 inline-flex items-center justify-center rounded-md bg-[#1F4A38] hover:bg-[#163628] text-white disabled:bg-[#A9B3AD] disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 px-5 py-3 text-xs font-semibold text-white bg-[#1F4A38] hover:bg-[#163628] shadow-lg rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4A38]"
      >
        {open ? (
          <>
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Close</span>
          </>
        ) : (
          <>
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            <span>AI Assistant</span>
          </>
        )}
      </button>
    </div>
  );
}

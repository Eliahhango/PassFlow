import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, HelpCircle, Send, Sparkles, X } from 'lucide-react';
import type { AppView, EventItem } from '../types';
import {
  askPassFlowAssistant,
  type AssistContextPayload,
  type AssistantProposedEventAction,
} from '../utils/db';

interface HelpAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  context: AssistContextPayload;
  currentView: AppView;
  onCreateEventFromAssistant: (
    data: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>
  ) => Promise<EventItem>;
  onNavigateView: (view: AppView) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  proposedAction?: AssistantProposedEventAction | null;
  actionStatus?: 'pending' | 'creating' | 'created' | 'dismissed';
}

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-zinc-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-zinc-200/70 px-1 py-0.5 font-mono-code text-[11px] text-zinc-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAssistantText({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: Array<
    | { type: 'bullet'; items: string[] }
    | { type: 'numbered'; items: Array<{ num: string; text: string }> }
    | { type: 'paragraph'; text: string }
  > = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'bullet') {
        last.items.push(bulletMatch[1]);
      } else {
        blocks.push({ type: 'bullet', items: [bulletMatch[1]] });
      }
      continue;
    }

    const numMatch = /^(\d+)[.)]\s+(.+)$/.exec(line);
    if (numMatch) {
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'numbered') {
        last.items.push({ num: numMatch[1], text: numMatch[2] });
      } else {
        blocks.push({ type: 'numbered', items: [{ num: numMatch[1], text: numMatch[2] }] });
      }
      continue;
    }

    blocks.push({ type: 'paragraph', text: line });
  }

  return (
    <div className="space-y-2">
      {blocks.map((block, i) => {
        if (block.type === 'bullet') {
          return (
            <ul key={i} className="list-disc space-y-1 pl-4">
              {block.items.map((item, j) => (
                <li key={j}>{renderInlineSegments(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'numbered') {
          return (
            <ol key={i} className="space-y-1 pl-1">
              {block.items.map((item, j) => (
                <li key={j} className="flex gap-1.5">
                  <span className="font-semibold text-zinc-900">{item.num}.</span>
                  <span>{renderInlineSegments(item.text)}</span>
                </li>
              ))}
            </ol>
          );
        }
        return <p key={i}>{renderInlineSegments(block.text)}</p>;
      })}
    </div>
  );
}

const VIEW_HINTS: Record<AppView, string[]> = {
  dashboard: [
    'How do I start my first trip?',
    'How do I see who has not returned yet?',
    'What happens if my phone goes offline?',
  ],
  participants: [
    'How do I add multiple names quickly?',
    'How do I share a ticket link on WhatsApp?',
    'How do I mark an unpaid traveler as paid?',
  ],
  scanner: [
    'Why did a scan say Duplicate?',
    'Camera is not opening — what should I do?',
    'How do I switch to Return Leg?',
  ],
  events: [
    'Round-Trip vs Single-Entry — which should I pick?',
    'Can I edit event details without affecting passengers?',
    'How do I set a custom welcome message?',
  ],
  logs: [
    'What do Blocked and Duplicate entries mean?',
    'How do I export scan logs to CSV?',
    'Why did a ticket fail signature verification?',
  ],
};

const THINKING_STEPS = [
  'Thinking...',
  'Checking workspace...',
  'Preparing next step...',
];

export function HelpAssistantDrawer({
  open,
  onClose,
  context,
  currentView,
  onCreateEventFromAssistant,
  onNavigateView,
}: HelpAssistantDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hi! I'm **PassFlow Guide**. Tell me what you're organizing or where you're stuck and we'll walk through it together — or tap a quick topic above.",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading) {
      setThinkingIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setThinkingIdx((i) => (i + 1) % THINKING_STEPS.length);
    }, 1300);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, open]);

  if (!open) return null;

  const sendQuestion = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: clean,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await askPassFlowAssistant({
        message: clean,
        context,
        history: nextMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          content: res.reply,
          proposedAction: res.proposedAction ?? null,
          actionStatus: res.proposedAction ? 'pending' : undefined,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-err`,
          role: 'assistant',
          content:
            'Hint: Could not reach the assistant right now. Try refreshing or check the step-by-step controls on your current screen.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmProposedEvent = async (msgId: string, action: AssistantProposedEventAction) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'creating' } : m))
    );
    try {
      const created = await onCreateEventFromAssistant({
        name: action.event.name,
        type: action.event.eventType,
        date: action.event.date,
        time: action.event.time,
        origin: action.event.origin,
        destination: action.event.destination,
        capacity: action.event.capacity ?? undefined,
        ticketPrice: action.event.ticketPrice,
        currency: action.event.currency,
        welcomeMessage: action.event.welcomeMessage,
      });
      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'created' as const } : m)),
        {
          id: `${Date.now()}-done`,
          role: 'assistant',
          content: `All set! I've created **${created.name}** and made it your active event. You can now head to **People** to start adding travelers and issuing QR passes.`,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'pending' as const } : m)),
        {
          id: `${Date.now()}-err`,
          role: 'assistant',
          content:
            err instanceof Error
              ? `I couldn't create the event yet: ${err.message}`
              : "I couldn't create the event right now. Please try again.",
        },
      ]);
    }
  };

  const handleDismissProposedEvent = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'dismissed' } : m))
    );
    inputRef.current?.focus();
  };

  const quickHints = VIEW_HINTS[currentView] || VIEW_HINTS.dashboard;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="PassFlow Guide AI Assistant"
        onClick={(e) => e.stopPropagation()}
        className="animate-enter flex h-full w-full max-w-md flex-col border-l border-zinc-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2
                className="text-sm font-semibold text-zinc-950"
                style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
              >
                PassFlow Guide
              </h2>
              <p className="text-[11px] text-zinc-500">
                Interactive assistant · {context.eventName || 'Workspace'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PassFlow Guide"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Context-Aware Quick Hints */}
        <div className="border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Quick hints for this screen
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {quickHints.map((hint) => (
              <button
                key={hint}
                type="button"
                disabled={loading}
                onClick={() => void sendQuestion(hint)}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-100 disabled:opacity-50"
              >
                <HelpCircle className="h-3 w-3 text-zinc-400" />
                <span>{hint}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'whitespace-pre-wrap bg-zinc-950 text-white'
                    : 'border border-zinc-200 bg-zinc-50 text-zinc-800'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <div className="space-y-2.5">
                    <FormattedAssistantText content={msg.content} />

                    {msg.proposedAction?.type === 'create_event' &&
                      msg.actionStatus !== 'dismissed' && (
                        <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                              Ready to set up
                            </span>
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-700">
                              {msg.proposedAction.event.eventType === 'round-trip'
                                ? 'Round-Trip'
                                : 'Single-Entry'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-zinc-950">
                            {msg.proposedAction.event.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-600">
                            {msg.proposedAction.event.origin}
                            {msg.proposedAction.event.destination
                              ? ` → ${msg.proposedAction.event.destination}`
                              : ''}
                          </p>
                          <p className="mt-0.5 font-mono-code text-[11px] text-zinc-500">
                            {msg.proposedAction.event.date} · {msg.proposedAction.event.time} ·{' '}
                            {msg.proposedAction.event.currency}{' '}
                            {msg.proposedAction.event.ticketPrice.toLocaleString()}
                          </p>

                          {msg.actionStatus === 'created' ? (
                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Event created &amp; active
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onNavigateView('participants');
                                  onClose();
                                }}
                                className="text-[11px] font-semibold text-zinc-950 hover:underline"
                              >
                                Add travelers →
                              </button>
                            </div>
                          ) : (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={msg.actionStatus === 'creating'}
                                onClick={() =>
                                  void handleConfirmProposedEvent(msg.id, msg.proposedAction!)
                                }
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
                              >
                                <Check className="h-3 w-3" />
                                {msg.actionStatus === 'creating'
                                  ? 'Creating event...'
                                  : 'Yes, create & set up'}
                              </button>
                              <button
                                type="button"
                                disabled={msg.actionStatus === 'creating'}
                                onClick={() => handleDismissProposedEvent(msg.id)}
                                className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50"
                              >
                                Adjust
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                ) : (
                  msg.content
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="flex items-center gap-2.5 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
                <Sparkles className="h-3.5 w-3.5 animate-pulse text-zinc-900" />
                <span>{THINKING_STEPS[thinkingIdx]}</span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" />
                </span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="border-t border-zinc-200 bg-white p-3"
        >
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Chat with PassFlow Guide..."
              className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-xs text-zinc-950 outline-none transition focus:border-zinc-400 focus:bg-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send question"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

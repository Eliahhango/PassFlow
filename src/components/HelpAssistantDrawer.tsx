import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  HelpCircle,
  History,
  Mic,
  MicOff,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GuideLogoIcon } from './GuideLogoIcon';
import type { AppView, EventItem } from '../types';
import {
  clearAiConversationMessages,
  createAiConversation,
  deleteAiConversation,
  fetchAiMessages,
  listAiConversations,
  renameAiConversation,
  streamPassFlowAssistant,
  updateAiMessageActionStatus,
  updateAiMessageFeedback,
  type AiConversation,
  type AssistContextPayload,
  type AssistantProposedAction,
  type AssistantProposedEventAction,
  type AssistantProposedParticipantsAction,
} from '../utils/db';
import { extractTextFromAttachment } from '../utils/extractFileText';
import { MarkdownContent } from './MarkdownContent';

interface HelpAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  context: AssistContextPayload;
  currentView: AppView;
  onCreateEventFromAssistant: (
    data: Omit<EventItem, 'id' | 'createdAt' | 'signingSecret'>
  ) => Promise<EventItem>;
  onAddParticipantsFromAssistant: (
    names: string[],
    paymentStatus: 'paid' | 'unpaid'
  ) => Promise<number>;
  onNavigateView: (view: AppView) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  feedback?: 'up' | 'down' | null;
  proposedAction?: AssistantProposedAction | null;
  actionStatus?: 'pending' | 'creating' | 'created' | 'dismissed';
  isStreaming?: boolean;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hi! I'm **PassFlow Guide**. Tell me what you're organizing or where you're stuck and we'll walk through it together — or pick a quick topic above.",
};

const VIEW_HINTS: Record<AppView, string[]> = {
  dashboard: [
    'Help me create a new trip event',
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
    'Help me create a new event',
  ],
  logs: [
    'What do Blocked and Duplicate entries mean?',
    'How do I export scan logs to CSV?',
    'Why did a ticket fail signature verification?',
  ],
};

const THINKING_STEPS = ['Thinking...', 'Checking workspace...', 'Preparing response...'];

export function HelpAssistantDrawer({
  open,
  onClose,
  context,
  currentView,
  onCreateEventFromAssistant,
  onAddParticipantsFromAssistant,
  onNavigateView,
}: HelpAssistantDrawerProps) {
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>('New conversation');
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);

  const [showHistory, setShowHistory] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showHints, setShowHints] = useState(true);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const [requestError, setRequestError] = useState<{ message: string; retryText?: string } | null>(
    null
  );

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editMsgText, setEditMsgText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  };

  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollToBottom(true);
    }
  }, [messages, loading, scrollToBottom]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  // Cycle thinking label while awaiting first token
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

  // Escape to close (stop speech if active)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showMoreMenu) {
          setShowMoreMenu(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, showMoreMenu]);

  // Cleanup speech / abort on unmount or close
  useEffect(() => {
    if (!open) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingId(null);
      recognitionRef.current?.stop();
      setListening(false);
    }
  }, [open]);

  const loadConversationMessages = useCallback(async (convId: string, title: string) => {
    setActiveConvId(convId);
    setActiveTitle(title);
    setRequestError(null);
    setEditingMsgId(null);
    try {
      const rows = await fetchAiMessages(convId);
      if (rows.length === 0) {
        setMessages([WELCOME_MESSAGE]);
      } else {
        setMessages(
          rows.map((r) => ({
            id: r.id,
            role: r.role,
            content: r.content,
            feedback: r.feedback ?? null,
            proposedAction: r.proposed_action ?? null,
            actionStatus: (r.action_status as ChatMessage['actionStatus']) ?? undefined,
          }))
        );
      }
      isNearBottomRef.current = true;
    } catch {
      setRequestError({ message: 'Could not load conversation history.' });
    }
  }, []);

  // Load user's conversations whenever drawer opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void listAiConversations()
      .then((list) => {
        if (cancelled) return;
        setConversations(list);
        if (list.length > 0 && !activeConvId) {
          void loadConversationMessages(list[0].id, list[0].title);
        }
      })
      .catch(() => {
        // Non-blocking: user can still start a new conversation
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setMessages((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
    );
  };

  const runStream = async (opts: {
    promptText: string;
    historyForApi: Array<{ role: 'user' | 'assistant'; content: string }>;
    truncateFromMessageId?: string | null;
    skipUserInsert?: boolean;
    streamingMsgId: string;
    tempUserId?: string;
  }) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setRequestError(null);
    isNearBottomRef.current = true;

    try {
      await streamPassFlowAssistant({
        message: opts.promptText,
        conversationId: activeConvId,
        truncateFromMessageId: opts.truncateFromMessageId,
        skipUserInsert: opts.skipUserInsert,
        context,
        history: opts.historyForApi,
        signal: controller.signal,
        onDelta: (delta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === opts.streamingMsgId ? { ...m, content: `${m.content}${delta}` } : m
            )
          );
        },
        onDone: (payload) => {
          const resolvedTitle = payload.conversationTitle || activeTitle;
          setActiveConvId(payload.conversationId);
          setActiveTitle(resolvedTitle);
          setConversations((prev) => {
            const exists = prev.some((c) => c.id === payload.conversationId);
            const nowIso = new Date().toISOString();
            if (exists) {
              return prev.map((c) =>
                c.id === payload.conversationId
                  ? { ...c, title: resolvedTitle, updated_at: nowIso }
                  : c
              );
            }
            return [
              {
                id: payload.conversationId,
                title: resolvedTitle,
                created_at: nowIso,
                updated_at: nowIso,
              },
              ...prev,
            ];
          });
          setMessages((prev) =>
            prev.map((m) => {
              if (opts.tempUserId && m.id === opts.tempUserId && payload.userMessageId) {
                return { ...m, id: payload.userMessageId };
              }
              if (m.id === opts.streamingMsgId) {
                return {
                  ...m,
                  id: payload.assistantMessageId || m.id,
                  content: payload.reply,
                  isStreaming: false,
                  proposedAction: payload.proposedAction ?? null,
                  actionStatus: payload.proposedAction ? 'pending' : undefined,
                };
              }
              return m;
            })
          );
          void listAiConversations()
            .then(setConversations)
            .catch(() => undefined);
        },
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) =>
          prev
            .map((m) => (m.id === opts.streamingMsgId ? { ...m, isStreaming: false } : m))
            .filter((m) => !(m.id === opts.streamingMsgId && !m.content.trim()))
        );
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== opts.streamingMsgId));
        setRequestError({
          message:
            err instanceof Error ? err.message : 'Failed to generate response. Please retry.',
          retryText: opts.promptText,
        });
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const handleSend = async (rawText?: string) => {
    if (loading) return;
    const baseText = (rawText ?? input).trim();
    const fullPrompt = attachment
      ? `${baseText ? `${baseText}\n\n` : ''}[Attached file: ${attachment.name}]\n${attachment.text}`
      : baseText;
    if (!fullPrompt) return;

    const tempUserId = `${Date.now()}-u`;
    const streamingMsgId = `${Date.now()}-a`;
    const cleanHistory = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev.filter((m) => m.id !== 'welcome'),
      { id: tempUserId, role: 'user', content: fullPrompt },
      { id: streamingMsgId, role: 'assistant', content: '', isStreaming: true },
    ]);
    if (!rawText) setInput('');
    setAttachment(null);

    await runStream({
      promptText: fullPrompt,
      historyForApi: cleanHistory,
      streamingMsgId,
      tempUserId,
    });
  };

  const handleRegenerate = async (assistantMsgId: string) => {
    if (loading) return;
    const idx = messages.findIndex((m) => m.id === assistantMsgId);
    if (idx <= 0) return;

    let userIdx = idx - 1;
    while (userIdx >= 0 && messages[userIdx].role !== 'user') {
      userIdx -= 1;
    }
    if (userIdx < 0) return;

    const userMsg = messages[userIdx];
    const historyBefore = messages
      .slice(0, userIdx)
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    const streamingMsgId = `${Date.now()}-regen`;
    setMessages((prev) => [
      ...prev.slice(0, userIdx + 1),
      { id: streamingMsgId, role: 'assistant', content: '', isStreaming: true },
    ]);

    await runStream({
      promptText: userMsg.content,
      historyForApi: historyBefore,
      truncateFromMessageId: assistantMsgId.length === 36 ? assistantMsgId : null,
      skipUserInsert: true,
      streamingMsgId,
    });
  };

  const handleSaveEditedUserMessage = async (userMsgId: string) => {
    if (loading) return;
    const trimmed = editMsgText.trim();
    if (!trimmed) return;
    const idx = messages.findIndex((m) => m.id === userMsgId);
    if (idx < 0) return;

    const historyBefore = messages
      .slice(0, idx)
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    const tempUserId = `${Date.now()}-u-edit`;
    const streamingMsgId = `${Date.now()}-a-edit`;

    setEditingMsgId(null);
    setEditMsgText('');
    setMessages((prev) => [
      ...prev.slice(0, idx),
      { id: tempUserId, role: 'user', content: trimmed },
      { id: streamingMsgId, role: 'assistant', content: '', isStreaming: true },
    ]);

    await runStream({
      promptText: trimmed,
      historyForApi: historyBefore,
      truncateFromMessageId: userMsgId.length === 36 ? userMsgId : null,
      streamingMsgId,
      tempUserId,
    });
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  const handleFeedback = (msgId: string, value: 'up' | 'down') => {
    const target = messages.find((m) => m.id === msgId);
    if (!target) return;
    const next: 'up' | 'down' | null = target.feedback === value ? null : value;
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, feedback: next } : m)));
    if (!msgId.includes('-') || msgId.length === 36) {
      void updateAiMessageFeedback(msgId, next).catch(() => undefined);
    }
  };

  const handleSpeak = (msgId: string, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*_`#>\[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleNewConversation = async () => {
    if (loading) stopGeneration();
    setShowHistory(false);
    setShowMoreMenu(false);
    setRequestError(null);
    setEditingMsgId(null);
    try {
      const created = await createAiConversation('New conversation');
      setActiveConvId(created.id);
      setActiveTitle(created.title);
      setMessages([WELCOME_MESSAGE]);
      setConversations((prev) => [created, ...prev]);
    } catch {
      setActiveConvId(null);
      setActiveTitle('New conversation');
      setMessages([WELCOME_MESSAGE]);
    }
  };

  const handleClearConversation = async () => {
    setShowMoreMenu(false);
    if (activeConvId) {
      await clearAiConversationMessages(activeConvId).catch(() => undefined);
      setActiveTitle('New conversation');
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConvId ? { ...c, title: 'New conversation' } : c))
      );
    }
    setMessages([WELCOME_MESSAGE]);
  };

  const handleDeleteConversation = async (convId: string) => {
    await deleteAiConversation(convId).catch(() => undefined);
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    if (activeConvId === convId) {
      setActiveConvId(null);
      setActiveTitle('New conversation');
      setMessages([WELCOME_MESSAGE]);
    }
  };

  const handleRenameSubmit = async (convId: string) => {
    const clean = renameText.trim();
    if (!clean) {
      setRenamingId(null);
      return;
    }
    try {
      const updated = await renameAiConversation(convId, clean);
      setConversations((prev) => prev.map((c) => (c.id === convId ? updated : c)));
      if (activeConvId === convId) setActiveTitle(updated.title);
    } catch {
      // ignore
    } finally {
      setRenamingId(null);
    }
  };

  const buildTranscriptMarkdown = (): string => {
    const header = `# ${activeTitle}\n\n`;
    return (
      header +
      messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => `### ${m.role === 'user' ? 'Organizer' : 'PassFlow Guide'}\n${m.content}`)
        .join('\n\n')
    );
  };

  const handleCopyConversation = async () => {
    setShowMoreMenu(false);
    try {
      await navigator.clipboard.writeText(buildTranscriptMarkdown());
      setCopiedTranscript(true);
      window.setTimeout(() => setCopiedTranscript(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportConversation = () => {
    setShowMoreMenu(false);
    const md = buildTranscriptMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'passflow-guide'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRequestError(null);
    setAttaching(true);
    try {
      const extracted = await extractTextFromAttachment(file);
      setAttachment({ name: extracted.previewLabel, text: extracted.text });
    } catch (err) {
      setRequestError({
        message:
          err instanceof Error
            ? err.message
            : 'Could not read that file. Try .pdf, .xlsx, .xls, .csv, or .txt.',
      });
    } finally {
      setAttaching(false);
    }
  };

  const handleVoiceToggle = () => {
    if (!speechSupported) return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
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
      if (msgId.length === 36) {
        void updateAiMessageActionStatus(msgId, 'created').catch(() => undefined);
      }
      const initialNames = action.event.initialTravelers ?? [];
      if (initialNames.length > 0) {
        const addedCount = await onAddParticipantsFromAssistant(initialNames, 'paid');
        setMessages((prev) => [
          ...prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'created' as const } : m)),
          {
            id: `${Date.now()}-done`,
            role: 'assistant',
            content: `Confirmed! **${created.name}** is now created and active, and I've added all **${addedCount} travelers** with unique signed QR passes! You can paste more names anytime if you have additional travelers.`,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'created' as const } : m)),
          {
            id: `${Date.now()}-done`,
            role: 'assistant',
            content: `Confirmed! **${created.name}** is now created and active in your workspace.\n\nWould you like to add travelers to **${created.name}** now? Let me know if you'll send **one name per person**, **two names per person**, or full names — you can paste as many names as you want right here!`,
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'pending' as const } : m)),
        {
          id: `${Date.now()}-err`,
          role: 'assistant',
          content:
            err instanceof Error
              ? `I couldn't create the event: ${err.message}`
              : "I couldn't create the event right now. Please try again.",
        },
      ]);
    }
  };

  const handleConfirmProposedParticipants = async (
    msgId: string,
    action: AssistantProposedParticipantsAction
  ) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'creating' } : m))
    );
    try {
      const addedCount = await onAddParticipantsFromAssistant(action.names, action.paymentStatus);
      if (msgId.length === 36) {
        void updateAiMessageActionStatus(msgId, 'created').catch(() => undefined);
      }
      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'created' as const } : m)),
        {
          id: `${Date.now()}-added`,
          role: 'assistant',
          content: `Done! I've added **${addedCount} ${addedCount === 1 ? 'traveler' : 'travelers'}** to **${action.eventName}** and generated a unique signed QR pass for each person.`,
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
              ? `I couldn't add the travelers: ${err.message}`
              : "I couldn't add the travelers right now. Please try again.",
        },
      ]);
    }
  };

  const handleDismissProposedEvent = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'dismissed' } : m))
    );
    if (msgId.length === 36) {
      void updateAiMessageActionStatus(msgId, 'dismissed').catch(() => undefined);
    }
    textareaRef.current?.focus();
  };

  const quickHints = VIEW_HINTS[currentView] || VIEW_HINTS.dashboard;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="PassFlow Guide AI Assistant"
        onClick={(e) => e.stopPropagation()}
        className="animate-enter relative flex h-full w-full max-w-lg flex-col border-l border-zinc-200 bg-white shadow-2xl"
      >
        {/* Compact Header */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <GuideLogoIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2
                  className="truncate text-sm font-semibold text-zinc-950"
                  style={{ fontFamily: '"Outfit", "Inter", sans-serif' }}
                >
                  PassFlow Guide
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                    loading
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      loading ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  {loading ? 'Generating' : 'Ready'}
                </span>
              </div>
              <p className="truncate text-[11px] text-zinc-500">
                {activeTitle} · {context.eventName || 'Workspace'}
              </p>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void handleNewConversation()}
              title="New conversation"
              aria-label="New conversation"
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !showHistory;
                setShowHistory(next);
                setShowMoreMenu(false);
                if (next) {
                  void listAiConversations()
                    .then(setConversations)
                    .catch(() => undefined);
                }
              }}
              title="Conversation history"
              aria-label="Conversation history"
              className={`rounded-lg p-1.5 transition ${
                showHistory
                  ? 'bg-zinc-950 text-white'
                  : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950'
              }`}
            >
              <History className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowMoreMenu((v) => !v)}
              title="Conversation actions"
              aria-label="Conversation actions"
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-950"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PassFlow Guide"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-950"
            >
              <X className="h-4 w-4" />
            </button>

            {showMoreMenu && (
              <div className="absolute top-10 right-0 z-30 w-48 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg">
                {activeConvId && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      setShowHistory(true);
                      setRenamingId(activeConvId);
                      setRenameText(activeTitle);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100"
                  >
                    <Pencil className="h-3.5 w-3.5 text-zinc-400" />
                    Rename conversation
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyConversation()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100"
                >
                  <Copy className="h-3.5 w-3.5 text-zinc-400" />
                  {copiedTranscript ? 'Copied!' : 'Copy conversation'}
                </button>
                <button
                  type="button"
                  onClick={handleExportConversation}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100"
                >
                  <Download className="h-3.5 w-3.5 text-zinc-400" />
                  Export Markdown
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearConversation()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Clear conversation
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Conversation History Panel */}
        {showHistory && (
          <div className="max-h-60 shrink-0 overflow-y-auto border-b border-zinc-200 bg-zinc-50/80 px-3.5 py-2.5">
            <div className="flex items-center justify-between pb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Your Conversations
              </span>
              <button
                type="button"
                onClick={() => void handleNewConversation()}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
              >
                <Plus className="h-3 w-3" />
                New chat
              </button>
            </div>
            {conversations.length === 0 ? (
              <p className="py-2 text-xs text-zinc-500">No saved conversations yet.</p>
            ) : (
              <ul className="space-y-1">
                {conversations.map((conv) => (
                  <li
                    key={conv.id}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition ${
                      conv.id === activeConvId
                        ? 'bg-zinc-950 text-white'
                        : 'bg-white text-zinc-800 hover:bg-zinc-100'
                    }`}
                  >
                    {renamingId === conv.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(conv.id);
                        }}
                        className="flex flex-1 items-center gap-1.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          className="w-full rounded border border-zinc-300 bg-white px-2 py-0.5 text-xs text-zinc-950 outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded bg-zinc-900 px-2 py-0.5 text-[11px] text-white"
                        >
                          Save
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            void loadConversationMessages(conv.id, conv.title);
                            setShowHistory(false);
                          }}
                          className="min-w-0 flex-1 truncate text-left font-medium"
                        >
                          {conv.title}
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(conv.id);
                              setRenameText(conv.title);
                            }}
                            aria-label={`Rename ${conv.title}`}
                            className={`rounded p-1 ${
                              conv.id === activeConvId
                                ? 'text-white/70 hover:text-white'
                                : 'text-zinc-400 hover:text-zinc-800'
                            }`}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteConversation(conv.id)}
                            aria-label={`Delete ${conv.title}`}
                            className={`rounded p-1 ${
                              conv.id === activeConvId
                                ? 'text-white/70 hover:text-rose-300'
                                : 'text-zinc-400 hover:text-rose-600'
                            }`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Collapsible Quick Suggestions */}
        <div className="shrink-0 border-b border-zinc-100 bg-zinc-50/60 px-3.5 py-2">
          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            className="flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-600"
          >
            <span>Quick suggestions · {currentView}</span>
            {showHints ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {showHints && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {quickHints.map((hint) => (
                <button
                  key={hint}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleSend(hint)}
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-100 disabled:opacity-50"
                >
                  <HelpCircle className="h-3 w-3 text-zinc-400" />
                  <span>{hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Messages Area */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 space-y-4 overflow-y-auto px-3.5 py-4"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`group flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-zinc-950 text-white'
                    : 'border border-zinc-200/80 bg-zinc-50/70 text-zinc-800'
                }`}
              >
                {msg.role === 'user' ? (
                  editingMsgId === msg.id ? (
                    <div className="w-64 space-y-2 sm:w-80">
                      <textarea
                        rows={2}
                        value={editMsgText}
                        onChange={(e) => setEditMsgText(e.target.value)}
                        className="w-full rounded-lg border border-white/20 bg-zinc-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-white/50"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingMsgId(null)}
                          className="rounded-md px-2 py-1 text-[11px] text-white/70 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEditedUserMessage(msg.id)}
                          className="rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-950 hover:bg-zinc-200"
                        >
                          Save &amp; Send
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                  )
                ) : (
                  <div className="space-y-2.5">
                    {msg.isStreaming && !msg.content ? (
                      <div className="flex items-center gap-2 text-xs text-zinc-600">
                        <GuideLogoIcon className="h-3.5 w-3.5 animate-pulse text-zinc-900" />
                        <span>{THINKING_STEPS[thinkingIdx]}</span>
                        <span className="inline-flex items-center gap-1" aria-hidden="true">
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.2s]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:-0.1s]" />
                          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" />
                        </span>
                      </div>
                    ) : (
                      <MarkdownContent content={msg.content} />
                    )}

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
                            {msg.proposedAction.event.capacity
                              ? ` · Cap ${msg.proposedAction.event.capacity}`
                              : ''}
                          </p>
                          {msg.proposedAction.event.initialTravelers &&
                            msg.proposedAction.event.initialTravelers.length > 0 && (
                              <p className="mt-1 text-[11px] font-medium text-zinc-700">
                                + {msg.proposedAction.event.initialTravelers.length} travelers ready
                                to add with QR passes
                              </p>
                            )}

                          {msg.actionStatus === 'created' ? (
                            <div className="mt-2.5 space-y-2 border-t border-zinc-100 pt-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Event created &amp; active
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNavigateView('events');
                                    onClose();
                                  }}
                                  className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                                >
                                  View Event
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNavigateView('participants');
                                    onClose();
                                  }}
                                  className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100"
                                >
                                  Manage Travelers
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNavigateView('participants');
                                    onClose();
                                  }}
                                  className="rounded-md bg-zinc-950 px-2 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                                >
                                  View QR Passes
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={msg.actionStatus === 'creating'}
                                onClick={() =>
                                  void handleConfirmProposedEvent(
                                    msg.id,
                                    msg.proposedAction as AssistantProposedEventAction
                                  )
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

                    {msg.proposedAction?.type === 'add_participants' &&
                      msg.actionStatus !== 'dismissed' && (
                        <div className="rounded-xl border border-zinc-200 bg-white p-3 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                              Ready to add {msg.proposedAction.names.length}{' '}
                              {msg.proposedAction.names.length === 1 ? 'traveler' : 'travelers'}
                            </span>
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-700">
                              {msg.proposedAction.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            Target event: <strong className="text-zinc-800">{msg.proposedAction.eventName}</strong>
                          </p>
                          <div className="mt-2 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                            {msg.proposedAction.names.map((personName) => (
                              <span
                                key={personName}
                                className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-800"
                              >
                                {personName}
                              </span>
                            ))}
                          </div>

                          {msg.actionStatus === 'created' ? (
                            <div className="mt-2.5 space-y-2 border-t border-zinc-100 pt-2">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Added with unique QR passes
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNavigateView('participants');
                                    onClose();
                                  }}
                                  className="rounded-md bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                                >
                                  View QR Passes
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={msg.actionStatus === 'creating'}
                                onClick={() =>
                                  void handleConfirmProposedParticipants(
                                    msg.id,
                                    msg.proposedAction as AssistantProposedParticipantsAction
                                  )
                                }
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60"
                              >
                                <Check className="h-3 w-3" />
                                {msg.actionStatus === 'creating'
                                  ? 'Generating QR passes...'
                                  : `Yes, add ${msg.proposedAction.names.length} & generate QR passes`}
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
                )}
              </div>

              {/* Subtle Message Action Toolbar */}
              {!msg.isStreaming && msg.id !== 'welcome' && (
                <div className="mt-1 flex items-center gap-0.5 px-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage(msg.id, msg.content)}
                    title="Copy message"
                    aria-label="Copy message"
                    className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800"
                  >
                    {copiedId === msg.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {msg.role === 'user' ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setEditingMsgId(msg.id);
                        setEditMsgText(msg.content);
                      }}
                      title="Edit message"
                      aria-label="Edit message"
                      className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleFeedback(msg.id, 'up')}
                        title="Helpful"
                        aria-label="Thumbs up"
                        className={`rounded-md p-1 transition hover:bg-zinc-100 ${
                          msg.feedback === 'up'
                            ? 'text-emerald-600'
                            : 'text-zinc-400 hover:text-zinc-800'
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFeedback(msg.id, 'down')}
                        title="Not helpful"
                        aria-label="Thumbs down"
                        className={`rounded-md p-1 transition hover:bg-zinc-100 ${
                          msg.feedback === 'down'
                            ? 'text-rose-600'
                            : 'text-zinc-400 hover:text-zinc-800'
                        }`}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void handleRegenerate(msg.id)}
                        title="Regenerate response"
                        aria-label="Regenerate response"
                        className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSpeak(msg.id, msg.content)}
                        title={speakingId === msg.id ? 'Stop reading' : 'Read aloud'}
                        aria-label={speakingId === msg.id ? 'Stop reading' : 'Read aloud'}
                        className={`rounded-md p-1 transition hover:bg-zinc-100 ${
                          speakingId === msg.id
                            ? 'text-zinc-950'
                            : 'text-zinc-400 hover:text-zinc-800'
                        }`}
                      >
                        {speakingId === msg.id ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}

          {requestError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <span>{requestError.message}</span>
              {requestError.retryText && (
                <button
                  type="button"
                  onClick={() => void handleSend(requestError.retryText)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-700"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        {/* Fixed Bottom Multiline Composer */}
        <div className="shrink-0 border-t border-zinc-200 bg-white p-3">
          {attachment && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-700">
              <span className="truncate font-medium">Attached: {attachment.name}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                aria-label="Remove attachment"
                className="text-zinc-400 hover:text-zinc-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 focus-within:border-zinc-400 focus-within:bg-white">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xlsx,.xls,.ods,.csv,.txt,.md,.json"
              onChange={(e) => void handleFileAttach(e)}
              className="sr-only"
            />
            <button
              type="button"
              disabled={loading || attaching}
              onClick={() => fileInputRef.current?.click()}
              title="Attach PDF, Excel, CSV, or text file"
              aria-label="Attach file"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900 disabled:opacity-40"
            >
              <Paperclip className={`h-4 w-4 ${attaching ? 'animate-pulse' : ''}`} />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              disabled={loading}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Message PassFlow Guide... (Shift+Enter for new line)"
              className="max-h-[140px] flex-1 resize-none bg-transparent py-1 text-xs text-zinc-950 outline-none placeholder:text-zinc-400 disabled:opacity-60"
            />

            {speechSupported && (
              <button
                type="button"
                disabled={loading}
                onClick={handleVoiceToggle}
                title={listening ? 'Stop voice input' : 'Voice input'}
                aria-label={listening ? 'Stop voice input' : 'Voice input'}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                  listening
                    ? 'bg-rose-600 text-white'
                    : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900'
                } disabled:opacity-40`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}

            {loading ? (
              <button
                type="button"
                onClick={stopGeneration}
                title="Stop generating"
                aria-label="Stop generating"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white transition hover:bg-zinc-800"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!input.trim() && !attachment}
                onClick={() => void handleSend()}
                title="Send message"
                aria-label="Send message"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white transition hover:bg-zinc-800 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

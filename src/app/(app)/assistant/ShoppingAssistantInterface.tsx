'use client';

/**
 * Shopping Assistant Interface
 *
 * Desktop-first research workspace with a persistent history rail, a live
 * activity panel, per-conversation model selection, and streaming tool events.
 */
import Link from 'next/link';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  Brain,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  History,
  Loader2,
  MessageCircle,
  Package,
  PanelRight,
  Plus,
  Send,
  Settings,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  data?: Record<string, unknown> | null;
  timestamp: string;
}

interface Conversation {
  id: string;
  title: string;
  providerConfigId?: string | null;
  model?: string | null;
  messages: ConversationMessage[];
  updatedAt: string;
}

interface ProductResult {
  title: string;
  url?: string;
  currentPrice?: number;
  currency?: string;
  image?: string;
  retailer?: string;
  brand?: string;
  description?: string;
}

interface ToolResultData {
  success: boolean;
  tool: string;
  data?: unknown;
  error?: string;
  activity: string;
}

interface ActivityStep {
  id: string;
  label: string;
  status: 'running' | 'done' | 'failed';
  tool?: string;
}

interface ModelGroup {
  providerConfigId: string;
  providerId: string;
  providerName: string;
  defaultModel: string;
  models: string[];
}

interface Props {
  userId: string;
  initialConversations: Conversation[];
  hasProviders: boolean;
  permissions: Record<string, boolean>;
  models: ModelGroup[];
  memoryEnabled: boolean;
  memoryCount: number;
  promptMode: string;
}

interface AssistantDoneEvent {
  type: 'done';
  message: string;
  products?: ProductResult[];
  conversationId: string;
  toolResults?: ToolResultData[];
  activity?: { label: string; status: string; at: string }[];
  model?: string;
  provider?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const STARTER_PROMPTS = [
  {
    text: 'Find me a 27-inch 1440p gaming monitor under $300',
    icon: ShoppingCart,
    hint: 'Research + comparison',
  },
  {
    text: 'Build me a $1,500 gaming PC and explain the trade-offs',
    icon: Sparkles,
    hint: 'Compatibility-aware build',
  },
  { text: 'Compare the RTX 5070 vs RX 9070 XT for 1440p', icon: Package, hint: 'Head-to-head' },
  {
    text: 'Add AirPods Pro 3 to my wishlist with the best current price',
    icon: Plus,
    hint: 'Full product details',
  },
];

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

function parseModelKey(key: string): { providerConfigId?: string; model?: string } {
  const [providerConfigId, model] = key.split('::');
  return { providerConfigId: providerConfigId || undefined, model: model || undefined };
}

function modelKey(providerConfigId?: string | null, model?: string | null): string {
  return providerConfigId && model ? `${providerConfigId}::${model}` : '';
}

function shortModel(model?: string | null): string {
  if (!model) return 'Default model';
  const tail = model.split('/').pop() ?? model;
  return tail.length > 30 ? `${tail.slice(0, 29)}…` : tail;
}

function relativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  const diff = Date.now() - time;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function messageActivity(message: ConversationMessage): ActivityStep[] {
  const raw = message.data?.activity as
    { label?: unknown; status?: unknown; at?: unknown }[] | undefined;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((step) => typeof step?.label === 'string')
    .map((step, index) => ({
      id: `saved-${message.id}-${index}`,
      label: step.label as string,
      status: step.status === 'failed' ? 'failed' : 'done',
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

export function ShoppingAssistantInterface({
  initialConversations,
  hasProviders,
  models,
  memoryEnabled,
  memoryCount,
  promptMode,
}: Props) {
  const [conversations, setConversations] = useState<Conversation[]>(initialConversations);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activity, setActivity] = useState<ActivityStep[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [memoryCountLive, setMemoryCountLive] = useState(memoryCount);

  const firstModel = models[0];
  const [selectedModelKey, setSelectedModelKey] = useState(
    firstModel ? modelKey(firstModel.providerConfigId, firstModel.defaultModel) : ''
  );

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [activeConversation?.messages, isLoading, scrollToBottom]);

  useEffect(() => {
    if (!isLoading) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLoading]);

  const pushActivity = (label: string, status: ActivityStep['status'], tool?: string) => {
    setActivity((prev) =>
      [
        ...prev.map((step) =>
          step.status === 'running' ? { ...step, status: 'done' as const } : step
        ),
        { id: nextId('step'), label, status, tool },
      ].slice(-30)
    );
  };

  const resolveSelection = () => {
    const selected = parseModelKey(selectedModelKey);
    const group =
      models.find((item) => item.providerConfigId === selected.providerConfigId) ?? models[0];
    return {
      providerConfigId: group?.providerConfigId,
      model: selected.model ?? group?.defaultModel,
    };
  };

  const applyDone = (
    done: AssistantDoneEvent,
    optimistic: ConversationMessage[],
    prompt: string
  ) => {
    const assistantMessage: ConversationMessage = {
      id: nextId('msg'),
      role: 'assistant',
      content: done.message,
      data: {
        ...(done.products?.length ? { products: done.products } : {}),
        ...(done.toolResults?.length ? { toolResults: done.toolResults } : {}),
        ...(done.activity?.length ? { activity: done.activity } : {}),
        model: done.model,
        provider: done.provider,
      },
      timestamp: new Date().toISOString(),
    };

    const selection = parseModelKey(selectedModelKey);

    // The provider may substitute a retired or over-quota model. Keep the
    // picker on the model that actually answered so the next turn starts there.
    if (done.model) {
      const group =
        models.find(
          (item) =>
            item.providerConfigId === selection.providerConfigId &&
            item.models.includes(done.model as string)
        ) ?? models.find((item) => item.models.includes(done.model as string));
      if (group) {
        const key = modelKey(group.providerConfigId, done.model);
        if (key && key !== selectedModelKey) setSelectedModelKey(key);
      }
    }

    setActiveConversation((prev) => ({
      id: done.conversationId,
      title: prev?.title || prompt.slice(0, 60),
      providerConfigId: selection.providerConfigId ?? prev?.providerConfigId,
      model: done.model ?? selection.model ?? prev?.model,
      messages: [...optimistic, assistantMessage],
      updatedAt: new Date().toISOString(),
    }));

    setConversations((prev) => {
      const entry: Conversation = {
        id: done.conversationId,
        title: prev.find((c) => c.id === done.conversationId)?.title || prompt.slice(0, 60),
        providerConfigId: selection.providerConfigId,
        model: done.model ?? selection.model,
        messages: [],
        updatedAt: new Date().toISOString(),
      };
      const without = prev.filter((c) => c.id !== done.conversationId);
      return [entry, ...without];
    });

    setActivity((prev) => prev.map((step) => ({ ...step, status: 'done' as const })));
  };

  const consumeStream = async (
    response: Response,
    optimistic: ConversationMessage[],
    prompt: string
  ) => {
    const reader = response.body?.getReader();
    if (!reader) throw new Error('The assistant returned an empty stream.');

    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;
    let doneEvent: AssistantDoneEvent | null = null;

    const handleEvent = (event: Record<string, unknown>) => {
      switch (event.type) {
        case 'phase':
          if (typeof event.label === 'string') pushActivity(event.label, 'running');
          break;
        case 'tool_start':
          pushActivity(
            typeof event.label === 'string' ? event.label : 'Using a tool',
            'running',
            typeof event.tool === 'string' ? event.tool : undefined
          );
          break;
        case 'tool_result': {
          const result = event.result as ToolResultData | undefined;
          pushActivity(
            result?.activity ?? 'Tool finished',
            result?.success ? 'done' : 'failed',
            typeof event.tool === 'string' ? event.tool : undefined
          );
          break;
        }
        case 'memory': {
          const facts = event.facts;
          if (Array.isArray(facts) && facts.length > 0) {
            setMemoryCountLive((count) => count + facts.length);
            pushActivity(`Remembered ${facts.length} detail(s)`, 'done');
          }
          break;
        }
        case 'notice':
          if (typeof event.message === 'string') pushActivity(event.message, 'done');
          break;
        case 'message':
          finished = true;
          break;
        case 'done':
          doneEvent = event as unknown as AssistantDoneEvent;
          break;
        case 'error':
          throw new Error(typeof event.message === 'string' ? event.message : 'Assistant failed.');
        default:
          break;
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        handleEvent(JSON.parse(trimmed) as Record<string, unknown>);
      }
    }

    if (buffer.trim()) handleEvent(JSON.parse(buffer) as Record<string, unknown>);
    if (!finished && !doneEvent) throw new Error('The assistant stream ended unexpectedly.');

    if (doneEvent) applyDone(doneEvent, optimistic, prompt);
  };

  const sendMessage = async (raw: string) => {
    const prompt = raw.trim();
    if (!prompt || isLoading) return;

    const optimistic: ConversationMessage = {
      id: nextId('user'),
      role: 'user',
      content: prompt,
      timestamp: new Date().toISOString(),
    };

    const history = activeConversation?.messages ?? [];
    setMessage('');
    setError(null);
    setActivity([{ id: nextId('step'), label: 'Sending to the assistant', status: 'running' }]);
    setIsLoading(true);
    setShowActivity(true);
    setActiveConversation((prev) => ({
      id: prev?.id ?? 'temp',
      title: prev?.title || prompt.slice(0, 60),
      providerConfigId: prev?.providerConfigId,
      model: prev?.model,
      messages: [...(prev?.messages ?? []), optimistic],
      updatedAt: new Date().toISOString(),
    }));

    const selection = resolveSelection();

    try {
      const response = await fetch('/api/assistant/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          conversationId:
            activeConversation && activeConversation.id !== 'temp'
              ? activeConversation.id
              : undefined,
          providerConfigId: selection.providerConfigId,
          model: selection.model,
          stream: true,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || `Request failed (${response.status})`);
      }

      if ((response.headers.get('content-type') || '').includes('application/json')) {
        const data = (await response.json()) as {
          success?: boolean;
          error?: string;
        } & Partial<AssistantDoneEvent>;
        if (!data.success || !data.message || !data.conversationId) {
          throw new Error(data.error || 'Assistant request failed.');
        }
        applyDone(data as AssistantDoneEvent, [...history, optimistic], prompt);
        return;
      }

      await consumeStream(response, [...history, optimistic], prompt);
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Something went wrong';
      setError(detail);
      setActivity((prev) => [
        ...prev.map((step) =>
          step.status === 'running' ? { ...step, status: 'done' as const } : step
        ),
        { id: nextId('step'), label: detail, status: 'failed' },
      ]);
    } finally {
      setIsLoading(false);
      setElapsed(0);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void sendMessage(message);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(message);
    }
  };

  const handleNewConversation = () => {
    setActiveConversation(null);
    setError(null);
    setActivity([]);
    setShowSidebar(false);
    inputRef.current?.focus();
  };

  const handleConversationSelect = async (id: string) => {
    try {
      const response = await fetch(`/api/assistant/conversations/${id}`);
      if (!response.ok) return;
      const data = await response.json();
      const conv = data.conversation;
      setActiveConversation({
        id: conv.id,
        title: conv.title,
        providerConfigId: conv.providerConfigId,
        model: conv.model,
        messages: conv.messages.map(
          (item: {
            id: string;
            role: string;
            content: string;
            data: unknown;
            createdAt: string;
          }) => ({
            id: item.id,
            role: item.role,
            content: item.content,
            data: item.data as Record<string, unknown> | null,
            timestamp: item.createdAt,
          })
        ),
        updatedAt: conv.updatedAt,
      });
      const key = modelKey(conv.providerConfigId, conv.model);
      if (key) setSelectedModelKey(key);
      setActivity([]);
      setShowSidebar(false);
      setShowActivity(false);
    } catch {
      setError('Could not load that conversation.');
    }
  };

  const handleDeleteConversation = async (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await fetch(`/api/assistant/conversations/${id}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((conversation) => conversation.id !== id));
      if (activeConversation?.id === id) setActiveConversation(null);
    } catch {
      setError('Could not delete that conversation.');
    }
  };

  const handleModelChange = (key: string) => {
    setSelectedModelKey(key);
    const selection = parseModelKey(key);
    if (activeConversation && activeConversation.id !== 'temp') {
      setActiveConversation((prev) =>
        prev
          ? { ...prev, providerConfigId: selection.providerConfigId, model: selection.model }
          : prev
      );
      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === activeConversation.id
            ? {
                ...conversation,
                providerConfigId: selection.providerConfigId,
                model: selection.model,
              }
            : conversation
        )
      );
      void fetch(`/api/assistant/conversations/${activeConversation.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(selection),
      }).catch(() => {});
    }
  };

  const messages = activeConversation?.messages ?? [];
  const selected = parseModelKey(selectedModelKey);
  const selectedGroup =
    models.find((group) => group.providerConfigId === selected.providerConfigId) ?? models[0];
  const selectedModel = selected.model ?? selectedGroup?.defaultModel ?? '';
  const lastRunning = [...activity].reverse().find((step) => step.status === 'running');
  const title =
    activeConversation && activeConversation.id !== 'temp'
      ? activeConversation.title
      : 'New conversation';

  if (!hasProviders) {
    return (
      <div className="border-border bg-card/30 flex min-h-[60svh] flex-col items-center justify-center gap-4 rounded-xl border p-8 text-center">
        <div className="bg-surface flex h-16 w-16 items-center justify-center rounded-xl">
          <Bot className="text-muted-foreground h-8 w-8" />
        </div>
        <h2 className="text-xl font-semibold">Connect an AI provider</h2>
        <p className="text-muted-foreground max-w-md text-sm">
          The assistant needs a working AI provider before it can research products, compare prices,
          or manage your wishlist.
        </p>
        <Button asChild size="md">
          <Link href="/settings/providers">
            <Settings className="mr-2 h-4 w-4" />
            Configure providers
          </Link>
        </Button>
      </div>
    );
  }

  const historyList = (
    <div className="flex h-full flex-col">
      <div className="border-border flex items-center justify-between border-b px-3 py-3">
        <span className="text-sm font-semibold">Chats</span>
        <button
          type="button"
          onClick={handleNewConversation}
          className="text-muted-foreground hover:text-foreground hover:bg-surface rounded-md p-1.5 transition-colors"
          aria-label="New conversation"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {conversations.length === 0 ? (
          <p className="text-muted-foreground p-4 text-center text-xs">No chats yet.</p>
        ) : (
          <div className="space-y-1">
            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                role="button"
                tabIndex={0}
                onClick={() => void handleConversationSelect(conversation.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    void handleConversationSelect(conversation.id);
                  }
                }}
                className={cn(
                  'group flex cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors',
                  activeConversation?.id === conversation.id
                    ? 'bg-accent/10 text-accent'
                    : 'text-muted-foreground hover:bg-surface hover:text-foreground'
                )}
              >
                <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{conversation.title}</p>
                  <p className="text-muted-foreground/70 mt-0.5 truncate text-[10px]">
                    {relativeTime(conversation.updatedAt)}
                    {conversation.model ? ` · ${shortModel(conversation.model)}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(event) => void handleDeleteConversation(conversation.id, event)}
                  className="text-muted-foreground hover:text-danger shrink-0 rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label={`Delete ${conversation.title}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="border-border border-t p-3">
        <Link
          href="/settings/ai"
          className="text-muted-foreground hover:text-foreground flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors"
        >
          <Settings className="h-3.5 w-3.5" />
          Assistant settings
        </Link>
      </div>
    </div>
  );

  const activityPanel = (
    <div className="flex h-full flex-col">
      <div className="border-border flex items-center gap-2 border-b px-4 py-3">
        <Activity className="text-accent h-4 w-4" />
        <span className="text-sm font-semibold">Live activity</span>
        {isLoading && (
          <Loader2 className="text-muted-foreground ml-auto h-3.5 w-3.5 animate-spin" />
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {activity.length === 0 ? (
          <div className="space-y-3 p-2">
            <p className="text-muted-foreground text-xs leading-relaxed">
              When you ask something, every step appears here as it happens: reading your request,
              choosing a model, calling tools, looking up product details, and writing the answer.
            </p>
            <div className="border-border bg-surface/40 rounded-lg border p-3">
              <div className="text-muted-foreground flex items-center gap-2 text-[11px] font-medium tracking-wide uppercase">
                <Brain className="h-3.5 w-3.5" />
                Memory
              </div>
              <p className="mt-1 text-xs">
                {memoryEnabled ? `On · ${memoryCountLive} saved detail(s)` : 'Off'}
              </p>
              <p className="text-muted-foreground mt-1 text-[11px] leading-relaxed">
                {memoryEnabled
                  ? 'The assistant remembers durable preferences you share.'
                  : 'Turn it on in Assistant settings to personalize answers over time.'}
              </p>
            </div>
          </div>
        ) : (
          <ol className="space-y-1.5">
            {activity.map((step) => (
              <li
                key={step.id}
                className={cn(
                  'flex items-start gap-2 rounded-md px-2 py-1.5 text-xs',
                  step.status === 'running' && 'bg-accent/5 text-foreground',
                  step.status === 'failed' && 'text-danger'
                )}
              >
                {step.status === 'running' ? (
                  <Loader2 className="text-accent mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : step.status === 'failed' ? (
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="text-success mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span
                  className={cn('leading-snug', step.status === 'done' && 'text-muted-foreground')}
                >
                  {step.label}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="border-border space-y-2 border-t p-4 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Model</span>
          <span className="truncate font-medium">{shortModel(selectedModel)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Prompt</span>
          <span className="font-medium capitalize">
            {promptMode === 'derlist' ? 'DerList' : promptMode}
          </span>
        </div>
        <Link
          href="/settings/ai"
          className="text-accent hover:text-accent/80 inline-flex items-center gap-1 pt-1"
        >
          Manage prompt & memory <ExternalLink className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="border-border bg-card/30 flex h-[calc(100svh-10rem)] min-h-[560px] flex-col overflow-hidden rounded-xl border lg:h-[calc(100svh-8.75rem)]">
      {/* Header */}
      <header className="border-border flex flex-wrap items-center gap-2 border-b px-3 py-2.5 sm:px-4">
        <button
          type="button"
          onClick={() => setShowSidebar(true)}
          className="text-muted-foreground hover:text-foreground hover:bg-surface rounded-md p-2 transition-colors lg:hidden"
          aria-label="Open chat history"
        >
          <History className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{title}</h1>
          <p className="text-muted-foreground truncate text-[11px]">
            {selectedGroup?.providerName ?? 'DerList AI'} · {shortModel(selectedModel)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={selectedModelKey}
            onChange={(event) => handleModelChange(event.target.value)}
            aria-label="Assistant model"
            className="h-9 w-[180px] text-xs sm:w-[240px]"
          >
            {models.map((group) => (
              <optgroup key={group.providerConfigId} label={group.providerName}>
                {group.models.map((model) => (
                  <option
                    key={`${group.providerConfigId}::${model}`}
                    value={`${group.providerConfigId}::${model}`}
                  >
                    {shortModel(model)}
                    {model === group.defaultModel ? ' · default' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => setShowActivity(true)}
            className="text-muted-foreground hover:text-foreground hover:bg-surface rounded-md p-2 transition-colors xl:hidden"
            aria-label="Show live activity"
          >
            <PanelRight className="h-4 w-4" />
          </button>
          <Button variant="ghost" size="sm" onClick={handleNewConversation} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New</span>
          </Button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* Mobile history drawer */}
        {showSidebar && (
          <div className="absolute inset-0 z-20 flex lg:hidden">
            <button
              type="button"
              aria-label="Close chat history"
              className="bg-background/70 absolute inset-0"
              onClick={() => setShowSidebar(false)}
            />
            <div className="border-border bg-card relative z-10 w-72 border-r shadow-xl">
              <button
                type="button"
                onClick={() => setShowSidebar(false)}
                className="text-muted-foreground hover:text-foreground absolute top-3 right-3 rounded p-1"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
              {historyList}
            </div>
          </div>
        )}

        {/* Desktop history rail */}
        <aside className="border-border hidden w-64 shrink-0 border-r lg:block">
          {historyList}
        </aside>

        {/* Chat column */}
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 py-6">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="bg-accent/10 flex h-14 w-14 items-center justify-center rounded-xl">
                    <Sparkles className="text-accent h-7 w-7" />
                  </div>
                  <h2 className="text-xl font-semibold">What are we shopping for?</h2>
                  <p className="text-muted-foreground max-w-md text-sm leading-relaxed">
                    Research products, compare real prices, plan a build, or save something to your
                    wishlist — with every step visible while it works.
                  </p>
                </div>
                <div className="grid w-full gap-2 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt.text}
                      type="button"
                      onClick={() => void sendMessage(prompt.text)}
                      className="border-border hover:bg-surface hover:border-accent/30 group rounded-lg border p-3 text-left transition-colors"
                    >
                      <prompt.icon className="text-muted-foreground group-hover:text-accent mb-2 h-4 w-4" />
                      <span className="block text-sm leading-snug">{prompt.text}</span>
                      <span className="text-muted-foreground mt-1 block text-[10px] tracking-wide uppercase">
                        {prompt.hint}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-muted-foreground text-center text-[11px]">
                  {memoryEnabled
                    ? 'Memory is on — durable preferences are remembered between chats.'
                    : 'Turn on memory in Assistant settings to keep preferences between chats.'}
                </p>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6">
                {messages.map((item) => (
                  <MessageBubble key={item.id} message={item} />
                ))}
                {isLoading && (
                  <div className="flex items-center gap-2 px-1 text-xs">
                    <Loader2 className="text-accent h-3.5 w-3.5 animate-spin" />
                    <span className="text-muted-foreground">
                      {lastRunning?.label ?? 'Working'}
                      {elapsed > 0 ? ` · ${elapsed}s` : ''}
                    </span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {error && (
            <div className="border-danger/20 bg-danger/5 mx-3 mb-2 flex items-start gap-2 rounded-lg border px-3 py-2 sm:mx-6">
              <AlertCircle className="text-danger mt-0.5 h-4 w-4 shrink-0" />
              <span className="text-danger flex-1 text-xs leading-relaxed">{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-danger/60 hover:text-danger"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="border-border bg-card/60 border-t p-3 sm:p-4">
            <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
              <div className="border-border focus-within:border-accent/50 focus-within:ring-accent/20 bg-background flex items-end gap-2 rounded-xl border p-2 transition-colors focus-within:ring-2">
                <textarea
                  ref={inputRef}
                  value={message}
                  onChange={(event) => {
                    setMessage(event.target.value);
                    event.target.style.height = 'auto';
                    event.target.style.height = `${Math.min(event.target.scrollHeight, 180)}px`;
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about a product, compare options, or add something to your wishlist…"
                  rows={1}
                  className="placeholder:text-muted-foreground max-h-[180px] min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"
                  disabled={isLoading}
                  aria-label="Message the assistant"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!message.trim() || isLoading}
                  className="h-9 w-9 shrink-0 p-0"
                  aria-label="Send message"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <div className="text-muted-foreground mt-2 flex items-center justify-between gap-2 text-[10px]">
                <span>Enter to send · Shift+Enter for a new line</span>
                <span className="hidden sm:inline">
                  {memoryEnabled ? 'Memory on' : 'Memory off'} · {shortModel(selectedModel)}
                </span>
              </div>
            </form>
          </div>
        </section>

        {/* Desktop activity rail */}
        <aside className="border-border hidden w-80 shrink-0 border-l xl:block">
          {activityPanel}
        </aside>

        {/* Mobile activity drawer */}
        {showActivity && (
          <div className="absolute inset-0 z-20 flex justify-end xl:hidden">
            <button
              type="button"
              aria-label="Close live activity"
              className="bg-background/70 absolute inset-0"
              onClick={() => setShowActivity(false)}
            />
            <div className="border-border bg-card relative z-10 w-80 border-l shadow-xl">
              <button
                type="button"
                onClick={() => setShowActivity(false)}
                className="text-muted-foreground hover:text-foreground absolute top-3 right-3 z-10 rounded p-1"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
              {activityPanel}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Message
// ─────────────────────────────────────────────────────────────────────────────

function MessageBubble({ message }: { message: ConversationMessage }) {
  const isUser = message.role === 'user';
  const products = (message.data?.products as ProductResult[] | undefined) ?? [];
  const toolResults = (message.data?.toolResults as ToolResultData[] | undefined) ?? [];
  const steps = messageActivity(message);

  return (
    <article className={cn('flex gap-3', isUser && 'justify-end')}>
      {!isUser && (
        <div className="bg-accent/10 mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
          <Bot className="text-accent h-3.5 w-3.5" />
        </div>
      )}
      <div
        className={cn('max-w-[86%] min-w-0 space-y-2.5 sm:max-w-[80%]', isUser && 'order-first')}
      >
        {!isUser && (steps.length > 0 || toolResults.length > 0) && (
          <details className="group border-border bg-surface/40 rounded-lg border px-3 py-2 text-xs">
            <summary className="text-muted-foreground hover:text-foreground flex cursor-pointer list-none items-center gap-1.5">
              <Activity className="h-3 w-3" />
              {steps.length + toolResults.length} step(s)
              <ChevronDown className="ml-auto h-3 w-3 transition-transform group-open:rotate-180" />
            </summary>
            <ul className="text-muted-foreground mt-2 space-y-1">
              {steps.map((step) => (
                <li key={step.id} className="flex items-start gap-1.5">
                  {step.status === 'failed' ? (
                    <AlertCircle className="text-danger mt-0.5 h-3 w-3 shrink-0" />
                  ) : (
                    <CheckCircle2 className="text-success mt-0.5 h-3 w-3 shrink-0" />
                  )}
                  <span>{step.label}</span>
                </li>
              ))}
              {toolResults.map((result, index) => (
                <li key={`tool-${index}`} className="flex items-start gap-1.5">
                  {result.success ? (
                    <CheckCircle2 className="text-success mt-0.5 h-3 w-3 shrink-0" />
                  ) : (
                    <AlertCircle className="text-danger mt-0.5 h-3 w-3 shrink-0" />
                  )}
                  <span>{result.activity}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div
          className={cn(
            'rounded-xl px-4 py-2.5 text-sm leading-relaxed',
            isUser
              ? 'bg-accent text-accent-foreground ml-auto rounded-br-sm'
              : 'bg-surface border-border rounded-bl-sm border'
          )}
        >
          <div className="break-words whitespace-pre-wrap">{message.content}</div>
        </div>

        {products.length > 0 && (
          <div className="space-y-2">
            {products.map((product, index) => (
              <ProductCard key={`${product.title}-${index}`} product={product} />
            ))}
          </div>
        )}

        <p className={cn('text-muted-foreground/60 text-[10px]', isUser && 'text-right')}>
          {new Date(message.timestamp).toLocaleTimeString(undefined, {
            hour: 'numeric',
            minute: '2-digit',
          })}
        </p>
      </div>
    </article>
  );
}

function ProductCard({ product }: { product: ProductResult }) {
  const price =
    product.currentPrice != null
      ? new Intl.NumberFormat(undefined, {
          style: 'currency',
          currency: product.currency || 'USD',
          maximumFractionDigits: 2,
        }).format(product.currentPrice)
      : null;

  return (
    <div className="border-border bg-card flex gap-3 rounded-lg border p-3">
      {product.image ? (
        <div className="bg-surface flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={product.image} alt="" className="h-full w-full object-contain" />
        </div>
      ) : (
        <div className="bg-surface flex h-14 w-14 shrink-0 items-center justify-center rounded-md">
          <Package className="text-muted-foreground h-5 w-5" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{product.title}</p>
        <p className="text-muted-foreground truncate text-xs">
          {[product.brand, product.retailer].filter(Boolean).join(' · ') || 'Product'}
        </p>
        {product.description && (
          <p className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-snug">
            {product.description}
          </p>
        )}
        {product.url && (
          <a
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent hover:text-accent/80 mt-1 inline-flex items-center gap-1 text-xs"
          >
            {product.retailer ? `View at ${product.retailer}` : 'View product'}
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      {price && <span className="shrink-0 text-sm font-semibold">{price}</span>}
    </div>
  );
}

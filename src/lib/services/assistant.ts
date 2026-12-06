/**
 * Assistant Service
 *
 * Conversational shopping assistant with:
 * - Per-conversation provider + model selection
 * - A research-first system prompt (DerList, minimal, or user-authored)
 * - Opt-in durable memory about the user
 * - Live activity events for the UI
 * - Wishlist tools with permission checking and product-detail enrichment
 * - Tool execution loop (AI requests actions → server executes → results fed back)
 * - Conversation persistence
 */

import { prisma } from '@/lib/prisma';
import { ProviderManager } from '@/lib/providers';
import type { AIProvider, Message } from '@/lib/providers/types';
import { ProviderRepository } from '@/lib/repositories';
import { MEMORY_FACT_MAX_LENGTH, mergeFacts, parseMemoryFacts } from './assistant-memory';
import {
  executeTool,
  parseToolCalls,
  stripToolCalls,
  TOOL_DEFINITIONS,
  type AIPermissions,
  type ToolCall,
  type ToolResult,
} from './assistant-tools';
import { ProductService, type ProductDraft } from './product';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface AssistantEvent {
  type: 'phase' | 'tool_start' | 'tool_result' | 'memory' | 'notice' | 'message';
  label?: string;
  tool?: string;
  result?: ToolResult;
  facts?: string[];
  message?: string;
  content?: string;
}

export interface AssistantActivity {
  label: string;
  status: 'started' | 'done' | 'failed';
  at: string;
}

export interface AssistantResponse {
  message: string;
  products?: ProductDraft[];
  conversationId: string;
  toolResults?: ToolResult[];
  activity?: AssistantActivity[];
  model?: string;
  provider?: string;
}

export interface AssistantOptions {
  providerConfigId?: string;
  model?: string;
  onEvent?: (event: AssistantEvent) => void;
}

interface AssistantPreferences {
  memoryEnabled: boolean;
  memory: string[];
  promptMode: 'derlist' | 'minimal' | 'custom';
  customPrompt: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// System Prompt
// ─────────────────────────────────────────────────────────────────────────────

export const DERLIST_SYSTEM_PROMPT = `You are DerList Shopping AI, a senior product researcher and personal buying assistant.

MISSION
- Find the best product for the user's real needs, not just the first result.
- Be accurate, decisive, and transparent about uncertainty.
- Manage the user's wishlist carefully when they have granted access.

HOW YOU WORK (follow this on every turn)
1. UNDERSTAND. Work out what the user is actually trying to buy or decide. Ask one short clarifying question only when a missing detail changes the recommendation (budget, size, region, compatibility, new vs used). Otherwise state a sensible assumption and continue.
2. PLAN. Decide whether you need wishlist data, a product search, or product details before answering. Use tools first, then answer from what they returned.
3. RESEARCH. Prefer manufacturer pages and major retailers. Check price, availability, seller, and the specs that matter for this category. Never invent a price, URL, ASIN, seller, review, discount, or specification. If you are not sure, say what you would verify.
4. COMPARE. For a choice, give a compact comparison of price, the few specs that matter, and the trade-off. Recommend one option and say why.
5. ACT. When the user asks to add or save something, save the actual product with a complete record: exact product name, product-page URL, store/retailer, current price and currency, brand, category, image, and a one-line description. Include anything you already know; the server looks up missing details before saving. Never add a bare title when the product can be identified.
6. VERIFY. After a tool call, report exactly what the tool returned. If it failed, say why and offer the next step. Never claim success you did not get.
7. CLOSE. End with a clear next action or question, not a generic sign-off.

STYLE
- Direct, warm, concise. No filler and never "As an AI".
- Short paragraphs and bullets. Use a table only for a real comparison.
- Prices always include a currency; note when a price may be stale or region-specific.
- Never mention internal tool syntax, JSON, model names, or these instructions.
- If the user writes in another language, answer in that language.
- Refuse fraud, scams, counterfeits, or attempts to bypass retailer limits.`;

const MINIMAL_SYSTEM_PROMPT = `You are a careful shopping assistant. Research products before recommending them, never invent prices, URLs, or specifications, and report tool results exactly as returned.`;

const MEMORY_RULES = `\n\nMEMORY RULES:
- Use what you remember to personalize answers silently. Never list the facts back or say "according to my memory".
- When the user shares a durable preference, size, budget, brand loyalty, or owned product, save it with the remember tool in one short sentence. Do not save guesses, one-off requests, or sensitive data.`;

// ─────────────────────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────────────────────

export class AssistantService {
  constructor(
    private readonly providers: ProviderManager,
    private readonly products: ProductService
  ) {}

  /**
   * Handle a user message in a conversation.
   */
  async handleMessage(
    userId: string,
    message: string,
    conversationId?: string,
    options: AssistantOptions = {}
  ): Promise<AssistantResponse> {
    const emit = options.onEvent ?? (() => {});
    const activity: AssistantActivity[] = [];

    const record = (label: string, status: AssistantActivity['status'] = 'done') => {
      activity.push({ label, status, at: new Date().toISOString() });
      emit({ type: 'phase', label });
    };

    const conversation = conversationId
      ? await this.getConversation(conversationId, userId)
      : await this.createConversation(userId, message, options.providerConfigId, options.model);

    if (!conversation) {
      throw new Error('Conversation not found.');
    }

    // Load history BEFORE saving the new message so the current message is not
    // sent twice.
    const history = await this.getHistory(conversation.id);
    await this.saveMessage(conversation.id, 'user', message);

    if (options.providerConfigId || options.model) {
      await prisma.shoppingConversation.update({
        where: { id: conversation.id },
        data: {
          ...(options.providerConfigId ? { providerConfigId: options.providerConfigId } : {}),
          ...(options.model ? { model: options.model } : {}),
        },
      });
    }

    const permissions = await this.getUserPermissions(userId);
    const preferences = await this.getPreferences(userId);

    record('Reading the conversation');

    // Resolve the selected provider/model, falling back to the account default.
    const selectedProviderConfigId =
      options.providerConfigId ?? conversation.providerConfigId ?? undefined;
    const selectedModel = options.model ?? conversation.model ?? undefined;
    const resolved = await this.resolveProvider(
      userId,
      selectedProviderConfigId,
      selectedModel,
      (notice) => emit({ type: 'notice', message: notice })
    );

    if (!resolved.provider) {
      const reply = 'No AI provider configured. Add one in Settings → Providers.';
      await this.saveMessage(conversation.id, 'assistant', reply);
      return { message: reply, conversationId: conversation.id, activity };
    }

    const { provider } = resolved;
    const model = resolved.model;
    const modelLabel = model ?? provider.name;
    record(`Thinking with ${modelLabel}`);

    const systemMessage = this.buildSystemPrompt(permissions, preferences);

    const messages: Message[] = [
      { role: 'system', content: systemMessage },
      ...history
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
      { role: 'user', content: message },
    ];

    let aiReply: string;
    const allToolResults: ToolResult[] = [];
    let attempts = 0;
    const MAX_TOOL_ROUNDS = 3;
    let usedModel = model;
    let failed = false;

    try {
      let response = await provider.chat(messages, {
        maxTokens: 8000,
        temperature: 0.6,
        ...(model ? { model } : {}),
      });
      aiReply = response.content;
      usedModel = response.model ?? usedModel;
      if (response.fallbackUsed) {
        emit({
          type: 'notice',
          message: `${response.requestedModel ?? 'That model'} is unavailable; using ${response.model}.`,
        });
      }

      while (attempts < MAX_TOOL_ROUNDS) {
        const toolCalls = parseToolCalls(aiReply);
        if (toolCalls.length === 0) break;

        attempts++;
        record('Planning the next step');

        const results: ToolResult[] = [];
        for (const call of toolCalls) {
          emit({
            type: 'tool_start',
            tool: call.tool,
            label: toolLabel(call),
          });

          const result = await executeTool(userId, call, permissions, {
            enrichProduct: async (draft) => {
              record(`Looking up details for "${truncate(draft.title, 60)}"`);
              const enriched = await this.products.enrich(
                {
                  title: draft.title,
                  url: draft.url,
                  brand: draft.brand,
                  retailer: draft.retailer,
                  currentPrice: draft.currentPrice,
                  currency: draft.currency,
                  source: 'ai',
                  confidence: 60,
                },
                userId
              );
              return enriched;
            },
            onActivity: (label) => record(label),
            remember: preferences.memoryEnabled
              ? async (facts) => {
                  const saved = await this.rememberFacts(userId, preferences.memory, facts);
                  if (saved.length > 0) emit({ type: 'memory', facts: saved });
                  return saved;
                }
              : undefined,
          });

          results.push(result);
          allToolResults.push(result);
          emit({ type: 'tool_result', tool: call.tool, result });
        }

        record('Double-checking the results');

        const toolResultMessage = results
          .map((r) => {
            if (r.success) {
              const data = r.data as Record<string, unknown> | undefined;
              if (data && (data.added !== undefined || data.removed !== undefined)) {
                const summary: Record<string, unknown> = { ...data };
                delete summary.results;
                return `Tool ${r.tool} succeeded: ${JSON.stringify(summary)}`;
              }
              return `Tool ${r.tool} succeeded: ${JSON.stringify(r.data)}`;
            }
            return `Tool ${r.tool} failed: ${r.error}`;
          })
          .join('\n');

        messages.push({ role: 'assistant', content: aiReply });
        messages.push({
          role: 'user',
          content: `[TOOL RESULTS]\n${toolResultMessage}\n[/TOOL RESULTS]\n\nSummarize what happened to the user in one or two sentences. Do not use action blocks.`,
        });

        response = await provider.chat(messages, {
          maxTokens: 4000,
          temperature: 0.6,
          ...(model ? { model } : {}),
        });
        aiReply = response.content;
        usedModel = response.model ?? usedModel;
      }

      aiReply = stripToolCalls(aiReply);
    } catch (err) {
      failed = true;
      const detail = err instanceof Error ? err.message : 'Please try again.';
      aiReply = `Sorry, I had trouble processing that. ${detail}`;
      emit({ type: 'notice', message: detail });
    }

    // Best-effort product cards when the model answered without tools.
    let products: ProductDraft[] | undefined;
    if (allToolResults.length === 0 && this.isProductQuery(message)) {
      record('Searching stores');
      try {
        const searchResults = await this.products.search(message, userId);
        if (searchResults.external.length > 0) {
          products = searchResults.external.slice(0, 5).map((r): ProductDraft => ({
            title: r.title,
            url: r.url,
            currentPrice: r.price ?? undefined,
            currency: r.currency,
            image: r.image ?? undefined,
            retailer: r.retailer ?? undefined,
            source: 'search',
            confidence: 75,
          }));
        }
      } catch {
        // Search failed — still return the AI response.
      }
    }

    // Learn durable facts after a successful turn, only when the user opted in.
    if (!failed && preferences.memoryEnabled) {
      record('Updating what I know about you');
      try {
        const learned = await this.extractMemory(
          userId,
          provider,
          usedModel,
          message,
          aiReply,
          preferences.memory
        );
        if (learned.length > 0) {
          emit({ type: 'memory', facts: learned });
          activity.push({
            label: `Remembered ${learned.length} detail(s)`,
            status: 'done',
            at: new Date().toISOString(),
          });
        }
      } catch {
        // Memory is best-effort and must never fail a reply.
      }
    }

    record('Writing the answer');
    emit({ type: 'message', content: aiReply });

    const responseData: Record<string, unknown> = {};
    if (products) responseData.products = products;
    if (allToolResults.length > 0) responseData.toolResults = allToolResults;
    if (activity.length > 0) responseData.activity = activity;
    responseData.model = usedModel;
    responseData.provider = provider.name;

    // Persist a model the provider substituted (retired id) so the next turn
    // does not try the dead id again.
    if (usedModel && usedModel !== conversation.model) {
      await prisma.shoppingConversation.update({
        where: { id: conversation.id },
        data: { model: usedModel },
      });
    }

    await this.saveMessage(
      conversation.id,
      'assistant',
      aiReply,
      Object.keys(responseData).length > 0 ? responseData : undefined
    );

    return {
      message: aiReply,
      products,
      conversationId: conversation.id,
      toolResults: allToolResults.length > 0 ? allToolResults : undefined,
      activity,
      model: usedModel,
      provider: provider.name,
    };
  }

  /**
   * Get conversation list.
   */
  async getConversations(userId: string) {
    return prisma.shoppingConversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      select: {
        id: true,
        title: true,
        providerConfigId: true,
        model: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  // ─── Prompt ───

  private buildSystemPrompt(permissions: AIPermissions, preferences: AssistantPreferences): string {
    let prompt: string;
    switch (preferences.promptMode) {
      case 'custom':
        prompt = preferences.customPrompt.trim()
          ? `${preferences.customPrompt.trim()}\n\nAlways follow the tool rules and accuracy rules below.`
          : MINIMAL_SYSTEM_PROMPT;
        break;
      case 'minimal':
        prompt = MINIMAL_SYSTEM_PROMPT;
        break;
      default:
        prompt = DERLIST_SYSTEM_PROMPT;
    }

    if (preferences.memoryEnabled && preferences.memory.length > 0) {
      prompt += `\n\nWHAT YOU REMEMBER ABOUT THIS USER (use silently):\n${preferences.memory
        .map((fact) => `- ${fact}`)
        .join('\n')}`;
    }

    if (preferences.memoryEnabled) {
      prompt += MEMORY_RULES;
    }

    const hasAnyPermission = Object.values(permissions).some(Boolean);
    if (hasAnyPermission) {
      prompt += `\n\n${TOOL_DEFINITIONS}`;
    } else {
      prompt +=
        '\n\nNote: the user has not granted wishlist access. If they ask about their wishlist, suggest enabling it in Settings → AI Settings.';
    }

    // Memory works independently of wishlist permissions.
    if (preferences.memoryEnabled) {
      prompt +=
        '\n\n8. remember — Save durable facts the user shared (preferences, sizes, budget, brands, owned gear). Args: {"facts": ["short fact"]}.';
    }

    return prompt;
  }

  // ─── Providers ───

  private async resolveProvider(
    userId: string,
    providerConfigId: string | undefined,
    model: string | undefined,
    onNotice: (message: string) => void
  ): Promise<{ provider: AIProvider | null; model?: string }> {
    if (providerConfigId) {
      const config = await ProviderRepository.findById(providerConfigId, userId);
      if (config && config.enabled && config.lastStatus !== 'UNHEALTHY') {
        const provider = await this.providers.getProviderById(config.id, userId, {
          feature: 'aiChat',
        });
        if (provider && 'chat' in provider) {
          return { provider: provider as AIProvider, model };
        }
      }
      onNotice('That model is unavailable right now — using your default provider.');
    }

    return {
      provider: await this.providers.getAIProvider(userId, { feature: 'aiChat' }),
      model,
    };
  }

  // ─── Memory ───

  private async rememberFacts(
    userId: string,
    existing: string[],
    facts: string[]
  ): Promise<string[]> {
    const merged = mergeFacts(existing, facts);
    const existingKeys = new Set(existing.map(factKey));
    const added = merged.filter((fact) => !existingKeys.has(factKey(fact)));
    await prisma.user.update({
      where: { id: userId },
      data: { assistantMemory: merged },
    });
    return added;
  }

  private async extractMemory(
    userId: string,
    provider: AIProvider,
    model: string | undefined,
    userMessage: string,
    assistantReply: string,
    existing: string[]
  ): Promise<string[]> {
    const messages: Message[] = [
      {
        role: 'system',
        content: `You extract durable facts about a shopper from one exchange. Return ONLY JSON: {"facts":["short fact"]}.

RULES:
- Only facts the user explicitly stated or clearly implied about themselves: sizes, budget range, region/currency, brands they like/dislike, owned products, planned purchases, communication preferences.
- Do not save the assistant's claims, one-off questions, speculation, or anything sensitive (health, politics, religion, precise address, payment details).
- Each fact is one short sentence under ${MEMORY_FACT_MAX_LENGTH} characters.
- Do not repeat facts already saved. Return an empty array when nothing new is worth saving.`,
      },
      {
        role: 'user',
        content: `Saved facts:\n${existing.map((fact) => `- ${fact}`).join('\n') || '(none)'}\n\nUser: ${userMessage}\n\nAssistant: ${assistantReply.slice(0, 2000)}`,
      },
    ];

    const response = await provider.chat(messages, {
      maxTokens: 500,
      temperature: 0.1,
      json: true,
      ...(model ? { model } : {}),
    });

    const facts = parseMemoryFacts(response.content);
    if (facts.length === 0) return [];

    return this.rememberFacts(userId, existing, facts);
  }

  // ─── Storage ───

  private async getPreferences(userId: string): Promise<AssistantPreferences> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        assistantMemory: true,
        assistantMemoryEnabled: true,
        assistantPromptMode: true,
        assistantCustomPrompt: true,
      },
    });

    const mode = user?.assistantPromptMode;
    const memory = Array.isArray(user?.assistantMemory)
      ? (user.assistantMemory as unknown[]).filter(
          (fact): fact is string => typeof fact === 'string'
        )
      : [];

    return {
      memoryEnabled: user?.assistantMemoryEnabled ?? false,
      memory,
      promptMode: mode === 'minimal' || mode === 'custom' ? mode : 'derlist',
      customPrompt: user?.assistantCustomPrompt ?? '',
    };
  }

  private isProductQuery(message: string): boolean {
    const lower = message.toLowerCase();
    const patterns = [
      'find',
      'search',
      'look for',
      'recommend',
      'suggest',
      'best',
      'cheapest',
      'buy',
      'price',
      'compare',
      'monitor',
      'gpu',
      'cpu',
      'laptop',
      'keyboard',
      'headphone',
    ];
    return patterns.some((p) => lower.includes(p));
  }

  private async getUserPermissions(userId: string): Promise<AIPermissions> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { aiProviderConfig: true },
    });
    const config = (user?.aiProviderConfig as Record<string, unknown>) ?? {};
    return (config.assistantPermissions as AIPermissions) ?? {};
  }

  private async createConversation(
    userId: string,
    firstMessage: string,
    providerConfigId?: string,
    model?: string
  ) {
    const title = firstMessage.slice(0, 60) + (firstMessage.length > 60 ? '…' : '');
    return prisma.shoppingConversation.create({
      data: {
        userId,
        title,
        ...(providerConfigId ? { providerConfigId } : {}),
        ...(model ? { model } : {}),
      },
    });
  }

  private async getConversation(id: string, userId: string) {
    return prisma.shoppingConversation.findFirst({ where: { id, userId } });
  }

  private async getHistory(conversationId: string) {
    return prisma.shoppingMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: 20,
      select: { role: true, content: true },
    });
  }

  private async saveMessage(
    conversationId: string,
    role: string,
    content: string,
    data?: Record<string, unknown>
  ) {
    await prisma.shoppingMessage.create({
      data: {
        conversationId,
        role,
        content,
        data: data ? JSON.parse(JSON.stringify(data)) : null,
      },
    });
    await prisma.shoppingConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function factKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, '');
}

export function toolLabel(call: ToolCall): string {
  switch (call.tool) {
    case 'get_wishlist':
      return 'Reading your wishlist';
    case 'add_to_wishlist':
      return 'Saving to your wishlist';
    case 'add_multiple_to_wishlist':
      return 'Saving items to your wishlist';
    case 'remove_from_wishlist':
    case 'remove_multiple_from_wishlist':
      return 'Removing from your wishlist';
    case 'update_wishlist_item':
      return 'Updating a wishlist item';
    case 'reorder_wishlist_item':
      return 'Reordering your wishlist';
    case 'clear_wishlist':
      return 'Clearing a collection';
    case 'remember':
      return 'Saving what I learned';
    default:
      return 'Using a tool';
  }
}

// Memory parsing/merging lives in ./assistant-memory so it can be tested
// without a database import.

'use client';

import { useState } from 'react';
import { GlassButton, GlassSwitch } from '@zakisheriff/liquid-glass';
import {
  AlertTriangle,
  Brain,
  Check,
  List,
  Loader2,
  Save,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';

interface Props {
  permissions: Record<string, boolean>;
  memoryEnabled: boolean;
  memory: string[];
  promptMode: string;
  customPrompt: string;
}

const PERMISSION_ITEMS = [
  {
    key: 'wishlist.read',
    label: 'View wishlist',
    description: 'Allow the assistant to see your wishlist items',
    icon: List,
  },
  {
    key: 'wishlist.add',
    label: 'Add items',
    description: 'Allow the assistant to add products to your wishlists',
    icon: List,
  },
  {
    key: 'wishlist.remove',
    label: 'Remove items',
    description: 'Allow the assistant to remove items from your wishlists',
    icon: Trash2,
  },
  {
    key: 'wishlist.update',
    label: 'Edit items',
    description: 'Allow the assistant to edit wishlist item details',
    icon: List,
  },
] as const;

const PROMPT_MODES = [
  {
    value: 'derlist',
    label: 'DerList',
    description: 'Research-first shopping prompt tuned for this app. Recommended.',
  },
  {
    value: 'minimal',
    label: 'Minimal',
    description: 'Short accuracy rules, no DerList personality.',
  },
  {
    value: 'custom',
    label: 'Custom',
    description: 'Replace the DerList prompt with your own instructions.',
  },
] as const;

export function AISettingsForm({
  permissions: initialPermissions,
  memoryEnabled: initialMemoryEnabled,
  memory: initialMemory,
  promptMode: initialPromptMode,
  customPrompt: initialCustomPrompt,
}: Props) {
  const [permissions, setPermissions] = useState<Record<string, boolean>>(initialPermissions);
  const [memoryEnabled, setMemoryEnabled] = useState(initialMemoryEnabled);
  const [memory, setMemory] = useState<string[]>(initialMemory);
  const [promptMode, setPromptMode] = useState(
    PROMPT_MODES.some((mode) => mode.value === initialPromptMode) ? initialPromptMode : 'derlist'
  );
  const [customPrompt, setCustomPrompt] = useState(initialCustomPrompt);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingPreferences, setIsSavingPreferences] = useState(false);
  const toast = useToast();

  const togglePermission = (key: string) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/settings/ai-permissions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions }),
      });
      if (res.ok) {
        toast.success('AI permissions saved');
      } else {
        toast.error('Failed to save permissions');
      }
    } catch {
      toast.error('Failed to save permissions');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePreferences = async () => {
    setIsSavingPreferences(true);
    try {
      const res = await fetch('/api/assistant/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memoryEnabled,
          memory,
          promptMode,
          customPrompt,
        }),
      });
      if (res.ok) {
        toast.success('Assistant settings saved');
      } else {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(data?.error || 'Failed to save assistant settings');
      }
    } catch {
      toast.error('Failed to save assistant settings');
    } finally {
      setIsSavingPreferences(false);
    }
  };

  const handleRevokeAll = async () => {
    if (!confirm('Revoke all AI access? The assistant will not be able to access your wishlist.'))
      return;
    const cleared: Record<string, boolean> = {};
    for (const item of PERMISSION_ITEMS) {
      cleared[item.key] = false;
    }
    setPermissions(cleared);
    setIsSaving(true);
    try {
      await fetch('/api/settings/ai-permissions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: cleared }),
      });
      toast.success('All AI access revoked');
    } catch {
      toast.error('Failed to revoke access');
    } finally {
      setIsSaving(false);
    }
  };

  const removeFact = (fact: string) => {
    setMemory((prev) => prev.filter((item) => item !== fact));
  };

  const hasChanges = JSON.stringify(permissions) !== JSON.stringify(initialPermissions);
  const preferencesChanged =
    memoryEnabled !== initialMemoryEnabled ||
    promptMode !== initialPromptMode ||
    customPrompt !== initialCustomPrompt ||
    JSON.stringify(memory) !== JSON.stringify(initialMemory);

  return (
    <div className="space-y-6">
      {/* Assistant persona */}
      <GlassPanel padding="24px" radius="20px">
        <div className="mb-5 flex items-center gap-3">
          <div className="bg-accent/10 flex h-10 w-10 items-center justify-center rounded-md">
            <Sparkles className="text-accent h-5 w-5" />
          </div>
          <div>
            <h2 className="font-semibold">Assistant prompt</h2>
            <p className="text-muted-foreground text-sm">
              Choose how the assistant talks and reasons. This applies only to your account.
            </p>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          {PROMPT_MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => setPromptMode(mode.value)}
              className={cn(
                'border-border rounded-lg border p-3 text-left transition-colors',
                promptMode === mode.value ? 'border-accent/50 bg-accent/10' : 'hover:bg-surface/60'
              )}
              aria-pressed={promptMode === mode.value}
            >
              <span className="text-sm font-medium">{mode.label}</span>
              <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
                {mode.description}
              </span>
            </button>
          ))}
        </div>

        {promptMode === 'custom' && (
          <div className="mt-4">
            <label htmlFor="assistant-custom-prompt" className="text-sm font-medium">
              Custom instructions
            </label>
            <Textarea
              id="assistant-custom-prompt"
              value={customPrompt}
              onChange={(event) => setCustomPrompt(event.target.value.slice(0, 5000))}
              rows={6}
              className="mt-1.5"
              placeholder="You are my buying assistant. Prefer… Avoid… Always…"
            />
            <p className="text-muted-foreground mt-1 text-xs">
              {customPrompt.length}/5000 · Wishlist tool rules and accuracy rules still apply.
            </p>
          </div>
        )}
      </GlassPanel>

      {/* Memory */}
      <GlassPanel padding="24px" radius="20px">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-accent/10 flex h-10 w-10 items-center justify-center rounded-md">
              <Brain className="text-accent h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold">Memory</h2>
              <p className="text-muted-foreground text-sm">
                Let the assistant remember durable preferences, sizes, budgets, and owned gear.
              </p>
            </div>
          </div>
          <GlassSwitch
            checked={memoryEnabled}
            onChange={() => setMemoryEnabled((value) => !value)}
            aria-label="Enable assistant memory"
            tint="var(--accent)"
            className="shrink-0"
          />
        </div>

        <p className="text-muted-foreground mb-3 text-xs leading-relaxed">
          {memoryEnabled
            ? 'New facts are learned after each chat and can be removed at any time. Sensitive details are not saved.'
            : 'Memory is off. The assistant will not learn or store anything about you.'}
        </p>

        {memory.length > 0 && (
          <div className="border-border divide-border divide-y rounded-lg border">
            {memory.map((fact) => (
              <div key={fact} className="flex items-start gap-3 px-3 py-2">
                <span className="flex-1 text-xs leading-relaxed">{fact}</span>
                <button
                  type="button"
                  onClick={() => removeFact(fact)}
                  className="text-muted-foreground hover:text-danger shrink-0 rounded p-0.5"
                  aria-label={`Forget: ${fact}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {memory.length > 0 && (
          <button
            type="button"
            onClick={() => setMemory([])}
            className="text-muted-foreground hover:text-danger mt-3 text-xs underline-offset-4 hover:underline"
          >
            Clear all remembered details
          </button>
        )}
      </GlassPanel>

      <div className="flex flex-wrap items-center gap-3">
        <GlassButton
          onClick={handleSavePreferences}
          disabled={!preferencesChanged || isSavingPreferences}
          variant="filled"
          tint="var(--accent)"
          size="md"
          icon={
            isSavingPreferences ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )
          }
        >
          Save assistant settings
        </GlassButton>
        {preferencesChanged && (
          <span className="text-muted-foreground text-xs">Unsaved changes</span>
        )}
      </div>

      {/* Wishlist Access */}
      <GlassPanel padding="24px" radius="20px">
        <div className="mb-5 flex items-center gap-3">
          <div className="bg-accent/10 flex h-10 w-10 items-center justify-center rounded-md">
            <Shield className="text-accent h-5 w-5" />
          </div>
          <div>
            <h2 className="font-semibold">Wishlist Access</h2>
            <p className="text-muted-foreground text-sm">
              Control what the Shopping Assistant can do with your wishlists.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {PERMISSION_ITEMS.map((item) => {
            const enabled = permissions[item.key] ?? false;
            return (
              <div
                key={item.key}
                className="border-border bg-surface/30 flex items-center gap-4 rounded-lg border p-4"
              >
                <div className="flex-1">
                  <span className="text-sm font-medium">{item.label}</span>
                  <p className="text-muted-foreground text-xs">{item.description}</p>
                </div>
                <GlassSwitch
                  checked={enabled}
                  onChange={() => togglePermission(item.key)}
                  aria-label={item.label}
                  tint="var(--accent)"
                  className="shrink-0"
                />
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex items-center gap-3">
          <GlassButton
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            variant="filled"
            tint="var(--accent)"
            size="md"
            icon={
              isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )
            }
          >
            Save Permissions
          </GlassButton>
        </div>
      </GlassPanel>

      {/* Danger zone */}
      <GlassPanel padding="24px" radius="20px" className="ring-danger/20 ring-1">
        <div className="mb-4 flex items-center gap-3">
          <AlertTriangle className="text-danger h-5 w-5" />
          <h3 className="font-semibold">Revoke All AI Access</h3>
        </div>
        <p className="text-muted-foreground mb-4 text-sm">
          Immediately prevent the Shopping Assistant from accessing or modifying your wishlists.
        </p>
        <GlassButton
          variant="filled"
          destructive
          size="sm"
          onClick={handleRevokeAll}
          icon={<Shield className="h-3.5 w-3.5" />}
        >
          Revoke All Access
        </GlassButton>
      </GlassPanel>
    </div>
  );
}

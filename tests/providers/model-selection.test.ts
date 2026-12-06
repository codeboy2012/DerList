import { describe, expect, it } from 'vitest';
import {
  describeAutoModel,
  getProviderModelExamples,
  isAutoModelProvider,
  resolveFeatureModel,
  resolveProviderModel,
} from '@/lib/providers/models';

describe('feature-aware model selection', () => {
  it('uses the strongest tier for chat and structured extraction', () => {
    expect(resolveProviderModel('openai', '', 'aiChat')).toBe('gpt-5.5');
    expect(resolveProviderModel('openai', '', 'aiAutoFill')).toBe('gpt-5.5');
    expect(resolveProviderModel('anthropic', '', 'aiChat')).toBe('claude-opus-5-5');
    expect(resolveProviderModel('google', '', 'aiAutoFill')).toBe('gemini-4-carbon');
  });

  it('uses the fastest tier for bulk organizer work', () => {
    expect(resolveProviderModel('openai', '', 'aiOrganizer')).toBe('gpt-5.6-luna');
    expect(resolveProviderModel('anthropic', '', 'aiOrganizer')).toBe('claude-haiku-5-5');
    expect(resolveProviderModel('google', '', 'duplicateDetection')).toBe('gemini-4-hydrogen');
  });

  it('uses the balanced tier for summaries', () => {
    expect(resolveProviderModel('openai', '', 'productSummaries')).toBe('gpt-5.4');
    expect(resolveProviderModel('google-vertex', '', 'productSummaries')).toBe('gemini-4-carbon');
  });

  it('lets a manually configured model override automatic selection', () => {
    expect(resolveProviderModel('openai', 'gpt-5.6-luna', 'aiChat')).toBe('gpt-5.6-luna');
    expect(resolveProviderModel('anthropic', '  claude-fable-5-2  ', 'aiOrganizer')).toBe(
      'claude-fable-5-2'
    );
  });

  it('falls back to the provider default without a tier or feature', () => {
    expect(resolveFeatureModel('groq', 'aiChat')).toBeUndefined();
    expect(resolveProviderModel('groq', '', 'aiChat')).toBe('openai/gpt-oss-120b');
    expect(resolveProviderModel('openai', '')).toBe('gpt-5.5');
    expect(resolveProviderModel('unknown-provider', '')).toBe('');
  });

  it('keeps OpenRouter on its free router unless the user picks a model', () => {
    expect(resolveProviderModel('openrouter', '', 'aiChat')).toBe('openrouter/free');
    expect(resolveProviderModel('openrouter', 'openai/gpt-5.5')).toBe('openai/gpt-5.5');
  });

  it('offers automatic mode only where the model field is optional', () => {
    expect(isAutoModelProvider('openai')).toBe(true);
    expect(isAutoModelProvider('google')).toBe(true);
    expect(isAutoModelProvider('ollama')).toBe(false);
    expect(isAutoModelProvider('azure-openai')).toBe(false);
  });

  it('describes the per-task choice and lists manual examples', () => {
    expect(describeAutoModel('openai')).toContain('gpt-5.5');
    expect(describeAutoModel('openai')).toContain('gpt-5.6-luna');
    expect(describeAutoModel('groq')).toBe('Uses openai/gpt-oss-120b.');
    expect(getProviderModelExamples('anthropic')).toEqual([
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'claude-haiku-5-5',
    ]);
    expect(getProviderModelExamples('xai')).toEqual(['grok-4.7']);
  });
});

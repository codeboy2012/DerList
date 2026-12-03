/**
 * Provider brand marks.
 *
 * SVG marks are vendored from the LobeHub icon set
 * (@lobehub/icons-static-svg, MIT); raster marks are each project's site
 * favicon. They live in /public/brand-icons so the picker never fetches a
 * third-party CDN at runtime.
 */

export interface ProviderBrandIconAsset {
  src: string;
  /** Monochrome mark that must be inverted to stay visible on the dark UI. */
  invert?: boolean;
}

export const PROVIDER_BRAND_ICONS: Record<string, ProviderBrandIconAsset> = {
  openrouter: { src: '/brand-icons/openrouter.svg' },
  openai: { src: '/brand-icons/openai.svg', invert: true },
  anthropic: { src: '/brand-icons/anthropic.svg', invert: true },
  google: { src: '/brand-icons/google.svg' },
  'google-vertex': { src: '/brand-icons/google-vertex.svg' },
  'google-vertex-derlist': { src: '/brand-icons/google-vertex-derlist.svg' },
  xai: { src: '/brand-icons/xai.svg', invert: true },
  mistral: { src: '/brand-icons/mistral.svg' },
  deepseek: { src: '/brand-icons/deepseek.svg' },
  groq: { src: '/brand-icons/groq.svg', invert: true },
  cerebras: { src: '/brand-icons/cerebras.svg' },
  together: { src: '/brand-icons/together.svg' },
  fireworks: { src: '/brand-icons/fireworks.svg' },
  perplexity: { src: '/brand-icons/perplexity.svg' },
  ollama: { src: '/brand-icons/ollama.svg', invert: true },
  vllm: { src: '/brand-icons/vllm.svg' },
  sglang: { src: '/brand-icons/sglang.png' },
  llamacpp: { src: '/brand-icons/llamacpp.png' },
  localai: { src: '/brand-icons/localai.png' },
  litellm: { src: '/brand-icons/litellm.png' },
  jan: { src: '/brand-icons/jan.png' },
  llamafile: { src: '/brand-icons/llamafile.png', invert: true },
  xinference: { src: '/brand-icons/xinference.svg' },
  lmstudio: { src: '/brand-icons/lmstudio.svg', invert: true },
  'azure-openai': { src: '/brand-icons/azure-openai.svg' },
  serpapi: { src: '/brand-icons/serpapi.png' },
  brave: { src: '/brand-icons/brave.svg' },
  keepa: { src: '/brand-icons/keepa.png' },
};

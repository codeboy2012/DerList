/** A Next.js page search param: duplicate keys are exposed as arrays. */
export type SearchParam = string | string[] | undefined;

/** Next.js exposes duplicate query keys as arrays; use the first value. */
export function firstSearchParam(value: SearchParam): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

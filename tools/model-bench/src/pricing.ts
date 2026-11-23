/** Cost estimate from OpenRouter's public model list. Pure parts; fetching is in data.ts. */

export interface ModelInfo {
  readonly id: string;
  /** USD per token. */
  readonly promptPrice: number;
  readonly completionPrice: number;
  readonly acceptsImages: boolean;
}

export const EST_INPUT_TOKENS = 1500;
export const EST_OUTPUT_TOKENS = 150;

/** Parse the body of GET /api/v1/models. */
export function parseModelList(json: unknown): Map<string, ModelInfo> {
  const out = new Map<string, ModelInfo>();
  const data = (json as { data?: unknown }).data;
  if (!Array.isArray(data)) return out;
  for (const m of data as Record<string, any>[]) {
    if (typeof m?.id !== 'string') continue;
    const modalities: unknown = m.architecture?.input_modalities;
    out.set(m.id, {
      id: m.id,
      promptPrice: Number(m.pricing?.prompt ?? NaN),
      completionPrice: Number(m.pricing?.completion ?? NaN),
      acceptsImages: Array.isArray(modalities) && modalities.includes('image'),
    });
  }
  return out;
}

/** Estimated USD for one call, or undefined when pricing is unknown. */
export function estimateCallCost(info: ModelInfo | undefined): number | undefined {
  if (!info || !Number.isFinite(info.promptPrice) || !Number.isFinite(info.completionPrice)) return undefined;
  return EST_INPUT_TOKENS * info.promptPrice + EST_OUTPUT_TOKENS * info.completionPrice;
}

export interface EstimateRow {
  readonly modelId: string;
  readonly calls: number;
  readonly perCallUsd: number | undefined;
  readonly totalUsd: number | undefined;
  readonly note: string;
}

export function buildEstimate(models: readonly string[], callsPerModel: number, list: ReadonlyMap<string, ModelInfo>): EstimateRow[] {
  return models.map((modelId) => {
    const info = list.get(modelId);
    const perCallUsd = estimateCallCost(info);
    return {
      modelId,
      calls: callsPerModel,
      perCallUsd,
      totalUsd: perCallUsd === undefined ? undefined : perCallUsd * callsPerModel,
      note: !info ? 'not in /models list' : !info.acceptsImages ? 'no image input' : perCallUsd === undefined ? 'no pricing' : '',
    };
  });
}

export function formatEstimate(rows: readonly EstimateRow[], budgetUsd?: number): string {
  const usd = (n: number | undefined, d: number) => (n === undefined ? 'n/a' : '$' + n.toFixed(d));
  const lines = [
    `Estimate (assuming ~${EST_INPUT_TOKENS} input and ~${EST_OUTPUT_TOKENS} output tokens per call, list prices):`,
    ...rows.map((r) => `  ${r.modelId.padEnd(36)} ${String(r.calls).padStart(4)} calls  ${(r.perCallUsd === undefined ? "n/a" : usd(r.perCallUsd, 5) + "/call").padEnd(14)}  ${usd(r.totalUsd, 2).padStart(8)}${r.note ? '  (' + r.note + ')' : ''}`),
  ];
  const known = rows.filter((r) => r.totalUsd !== undefined);
  const total = known.reduce((a, r) => a + r.totalUsd!, 0);
  lines.push(`  ${'TOTAL'.padEnd(36)} ${String(rows.reduce((a, r) => a + r.calls, 0)).padStart(4)} calls  ${' '.repeat(10)}  ${usd(total, 2).padStart(8)}${known.length < rows.length ? '  (excludes models without pricing)' : ''}`);
  if (budgetUsd !== undefined) lines.push(`Budget: $${budgetUsd.toFixed(2)}${total > budgetUsd ? ' (below the estimate; the run will stop when it is spent)' : ''}`);
  return lines.join('\n');
}

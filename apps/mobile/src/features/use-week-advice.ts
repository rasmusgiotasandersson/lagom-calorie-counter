/** The model's advice on a finished week: stored once, written on first sight, rewritten on request when the week changed. */

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { summaryFingerprint, type FormulaSex, type WeekAdvice, type WeekSummary } from '@scc/core';
import { DEFAULT_MODEL, OpenRouterModel } from '@scc/providers';
import { useData, useSecrets, type StoredWeekReview } from '../data';
import { currentLocale } from '../i18n';
import { classifyError, NoApiKeyError, type SuggestErrorKind } from './errors';

export interface WeekAdviceState {
  readonly advice: WeekAdvice | null;
  /** The advice was written from a week that has changed since. */
  readonly stale: boolean;
  /** Loading the stored advice, or writing new. */
  readonly busy: boolean;
  readonly error: SuggestErrorKind | null;
  /** Write the advice again from the week as it is now. */
  update(): void;
}

/**
 * `summary` is undefined while it is still loading, or when there is no profile to review against. `age` and `sex`
 * come from the profile, which the summary was made from.
 */
export function useWeekAdvice(summary: WeekSummary | undefined, who: { readonly sex: FormulaSex; readonly ageYears: number } | undefined): WeekAdviceState {
  const data = useData();
  const secrets = useSecrets();
  const [stored, setStored] = useState<StoredWeekReview | null>(null);
  /** The week the stored review was loaded for, undefined until it has been. */
  const [loadedFor, setLoadedFor] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SuggestErrorKind | null>(null);
  const running = useRef(false);

  const weekStart = summary?.weekStart;
  const fingerprint = summary ? summaryFingerprint(summary) : undefined;

  const generate = useCallback(async () => {
    if (!summary || !who || running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const apiKey = await secrets.getApiKey();
      if (!apiKey) throw new NoApiKeyError();
      const model = new OpenRouterModel({ apiKey, modelId: DEFAULT_MODEL.modelId });
      const r = await model.reviewWeek({ summary, sex: who.sex, ageYears: who.ageYears, locale: currentLocale() });
      data.logUsage([{ purpose: 'review', modelId: r.modelId, usage: r.usage, at: Date.now(), mode: 'byok' }]).catch(() => undefined);
      const review: StoredWeekReview = { weekStart: summary.weekStart, fingerprint: summaryFingerprint(summary), advice: r.advice, modelId: r.modelId, createdAt: Date.now() };
      await data.saveWeekReview(review);
      setStored(review);
    } catch (e) {
      setError(classifyError(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [data, secrets, summary, who]);

  // A week with foods and no stored advice gets it written once, on first sight. A failure is not retried by itself.
  const writeFirst = useEffectEvent(() => {
    if (summary && summary.foods.length > 0) void generate();
  });

  // The stored review of this week, read when the week shown changes.
  useEffect(() => {
    if (weekStart === undefined) return;
    let cancelled = false;
    data
      .weekReview(weekStart)
      .catch(() => undefined)
      .then((r) => {
        if (cancelled) return;
        setStored(r ?? null);
        setError(null);
        setLoadedFor(weekStart);
        if (!r) writeFirst();
      });
    return () => {
      cancelled = true;
    };
  }, [data, weekStart]);

  const ready = loadedFor === weekStart && weekStart !== undefined;
  const current = ready ? stored : null;
  return {
    advice: current?.advice ?? null,
    stale: !!current && current.fingerprint !== fingerprint,
    busy: busy || (weekStart !== undefined && !ready),
    error,
    update: () => void generate(),
  };
}

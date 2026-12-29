import type { TFunction } from 'i18next';
import { KCAL_PER_KG, type WeekClose } from '@scc/core';
import { formatNumber } from '../i18n';

/** The body weight an amount of energy corresponds to, as text. */
export const fmtKg = (kcal: number): string => formatNumber(Math.abs(kcal) / KCAL_PER_KG, { maximumFractionDigits: 1 });

/** A finished week's outcome in a sentence; within 100 kcal of the budget it is on it. */
export const closeText = (t: TFunction, close: WeekClose): string =>
  Math.abs(close.overKcal) < 100
    ? t('close.even')
    : t(close.overKcal > 0 ? 'close.over' : 'close.under', { kcal: formatNumber(Math.abs(close.overKcal), { maximumFractionDigits: 0 }), kg: fmtKg(close.overKcal) });

/** The data layer's entry point for screens: a provider that opens the databases, and hooks for the contract. */

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AppData, Secrets } from './contract';
import { openFoodsDb, openImage, openUserDb } from './expo-sqlite';
import { SqlFoodDatabase } from './foods';
import { newId } from './id';
import { secureStoreSecrets } from './secrets';
import { FoodsWithProducts } from './products';
import { SqlAppData } from './sqlite';

export type { AppData, Secrets, Settings, StoredWeekReview, UsageEntry } from './contract';
export { newId } from './id';
export { BackupError } from './backup';

const DataContext = createContext<AppData | undefined>(undefined);
const SecretsContext = createContext<Secrets>(secureStoreSecrets);
const ReopenContext = createContext<() => void>(() => {});

type State = { status: 'opening' } | { status: 'ready'; data: AppData } | { status: 'failed'; error: Error };

export interface DataProviderProps {
  children: ReactNode;
  /** Shown while the databases open (the first launch copies the food database). */
  fallback?: ReactNode;
  /** Shown instead of children when opening fails. */
  renderError?: (error: Error) => ReactNode;
}

export function DataProvider({ children, fallback = null, renderError }: DataProviderProps) {
  const [state, setState] = useState<State>({ status: 'opening' });
  const [opening, setOpening] = useState(0);
  const reopen = useCallback(() => {
    setState({ status: 'opening' });
    setOpening((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const opened: { close(): Promise<void> }[] = [];
    (async () => {
      const [userDb, foodsDb] = await Promise.all([openUserDb(), openFoodsDb()]);
      opened.push(userDb, foodsDb);
      const foods = await SqlFoodDatabase.open(foodsDb);
      if (!cancelled) setState({ status: 'ready', data: new SqlAppData(userDb, new FoodsWithProducts(foods, userDb), newId, Date.now, openImage) });
    })().catch((e: unknown) => {
      if (!cancelled) setState({ status: 'failed', error: e instanceof Error ? e : new Error(String(e)) });
    });
    return () => {
      cancelled = true;
      for (const db of opened) db.close().catch(() => {});
    };
  }, [opening]);

  if (state.status === 'opening') return <>{fallback}</>;
  if (state.status === 'failed') return <>{renderError ? renderError(state.error) : null}</>;
  return (
    <DataContext.Provider value={state.data}>
      <SecretsContext.Provider value={secureStoreSecrets}>
        <ReopenContext.Provider value={reopen}>{children}</ReopenContext.Provider>
      </SecretsContext.Provider>
    </DataContext.Provider>
  );
}

export function useData(): AppData {
  const data = useContext(DataContext);
  if (!data) throw new Error('useData must be used inside a ready DataProvider.');
  return data;
}

export function useSecrets(): Secrets {
  return useContext(SecretsContext);
}

/**
 * Close and open the databases again, as at launch. Every screen unmounts meanwhile and the app starts over from the
 * home screen, so nothing shows data read before a restore.
 */
export function useReopen(): () => void {
  return useContext(ReopenContext);
}

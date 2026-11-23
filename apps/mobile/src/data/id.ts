import { randomUUID } from 'expo-crypto';

/** A new random record id (UUID v4). */
export const newId = (): string => randomUUID();

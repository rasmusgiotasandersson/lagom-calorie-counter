import * as SecureStore from 'expo-secure-store';
import type { Secrets } from './contract';

export const API_KEY_NAME = 'openrouter_api_key';

export const secureStoreSecrets: Secrets = {
  getApiKey: () => SecureStore.getItemAsync(API_KEY_NAME),
  async setApiKey(key) {
    if (key === null || key === '') await SecureStore.deleteItemAsync(API_KEY_NAME);
    else await SecureStore.setItemAsync(API_KEY_NAME, key);
  },
};

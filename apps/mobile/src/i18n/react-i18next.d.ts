import 'i18next';
import type { SourceKey } from './source';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    keySeparator: false;
    nsSeparator: false;
    resources: { translation: Record<SourceKey, string> };
  }
}

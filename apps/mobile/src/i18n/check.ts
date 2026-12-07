// CLI: pnpm --filter @scc/mobile i18n:check
// Kept free of React Native imports so it runs under plain Node (tsx).
import { checkAll } from './checks';
import glossary from './glossary.json';
import reviewed from './reviewed.json';
import { supportedLocales, translationFiles } from './locales';
import { source } from './source';

const errors = checkAll({ source, translations: translationFiles, glossary, locales: supportedLocales, reviewed });

if (errors.length > 0) {
  console.error(`i18n check failed with ${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(
  `i18n check passed: ${Object.keys(source).length} strings, locales ${supportedLocales.join(', ')}, ${Object.keys(glossary).length} glossary terms.`,
);

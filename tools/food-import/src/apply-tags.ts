/** Writes data/food-tags.json into the bundled foods.db, without rebuilding it from its sources. */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyTags, loadTags } from './tags';

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../apps/mobile/assets/data');
const dataVersion = applyTags(path.join(assets, 'foods.db'), loadTags());
writeFileSync(path.join(assets, 'foods-version.json'), JSON.stringify({ dataVersion }, null, 2) + '\n');
console.log(`data_version ${dataVersion}`);

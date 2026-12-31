// Usage: npm run parse -- <file.repz>
import { readFileSync } from 'node:fs';
import { parseReplay } from './index.ts';

const file = process.argv[2];
if (!file) {
  console.error('usage: npm run parse -- <file.repz>');
  process.exit(1);
}
console.log(JSON.stringify(parseReplay(readFileSync(file)), null, 2));

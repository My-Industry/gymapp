// Sends the phone app's screens and logic to installed apps over the air (no new APK).
//   npm run update:android -- "what changed"

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const message = process.argv.slice(2).join(' ').replace(/["\r\n]/g, ' ').trim();
if (!message) throw new Error('Say what changed: npm run update:android -- "fixed the fee total"');

// The same server address the APK is built with, never the one in a local mobile/.env.
const { build } = JSON.parse(readFileSync('mobile/eas.json', 'utf8'));
execFileSync(`npx --yes eas-cli@latest update --channel preview --platform android --environment preview --message "${message}"`, {
  cwd: 'mobile',
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, ...build.preview.env, EXPO_NO_DOTENV: '1' },
});

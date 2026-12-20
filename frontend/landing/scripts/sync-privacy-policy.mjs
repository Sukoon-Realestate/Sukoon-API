// Backend JSON is the canonical policy copy shared with the mobile API.
import { readFile, writeFile } from 'node:fs/promises';
const source = new URL('../../../backend/core_apps/users/privacy_policy.json', import.meta.url);
const destination = new URL('../src/i18n/account-retention-policy.json', import.meta.url);
await writeFile(destination, await readFile(source));

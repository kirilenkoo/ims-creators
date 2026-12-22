import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'dotenv';

// Nuxt loads .env before evaluating its config. Only expose the known public
// endpoints, and use the same values for the renderer and Electron main.
export function serviceEndpoints(root: string, env: NodeJS.ProcessEnv) {
  const defaults = parse(readFileSync(join(root, '.env.example')));
  const get = (name: string) => env[name] ?? defaults[name];
  const storage = get('FILE_STORAGE_API_HOST')?.trim();
  // A relative base resolves inside app.asar when a packaged window uses file://.
  if (!storage || !/^https?:\/\//i.test(storage) || !URL.canParse(storage)) {
    throw new Error('FILE_STORAGE_API_HOST must be an absolute HTTP(S) URL');
  }
  const url = new URL(storage);
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('FILE_STORAGE_API_HOST must be a public base URL without credentials, query or fragment');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';

  return {
    AUTH_API_HOST: get('AUTH_API_HOST'),
    CREATORS_API_HOST: get('CREATORS_API_HOST'),
    CREATORS_API_CHANGES_WS: get('CREATORS_API_CHANGES_WS'),
    FILE_STORAGE_API_HOST: url.href,
    SUPERVISOR_API_HOST: get('SUPERVISOR_API_HOST'),
    GAMEMANAGER_API_HOST: get('GAMEMANAGER_API_HOST'),
    SPACE_API_HOST: get('SPACE_API_HOST'),
    CREATORS_HOST: get('CREATORS_HOST'),
    PROJECT_TEMPLATES_LINK: get('PROJECT_TEMPLATES_LINK'),
  };
}

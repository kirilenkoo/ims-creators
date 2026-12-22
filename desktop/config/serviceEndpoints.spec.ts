import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { serviceEndpoints } from './serviceEndpoints';

const root = fileURLToPath(new URL('../', import.meta.url));

describe('desktop service endpoints', () => {
  it('uses repository defaults without a local .env and exposes only public keys', () => {
    const endpoints = serviceEndpoints(root, { PRIVATE_KEY: 'not-public' });
    expect(endpoints.FILE_STORAGE_API_HOST).toBe('https://fs.cr5.space/');
    expect(endpoints).not.toHaveProperty('PRIVATE_KEY');
    expect(endpoints).not.toHaveProperty('PORT');
  });

  it('preserves custom deployments, including a deliberately disabled websocket', () => {
    const endpoints = serviceEndpoints(root, {
      FILE_STORAGE_API_HOST: 'https://example.org/ims/files',
      CREATORS_API_CHANGES_WS: '',
    });
    expect(endpoints.FILE_STORAGE_API_HOST).toBe('https://example.org/ims/files/');
    expect(endpoints.CREATORS_API_CHANGES_WS).toBe('');
  });

  it.each(['', '  ', '/', 'file:///tmp/', 'https://', 'https://example.org/?token=abc'])(
    'stops the build for an unusable file host %j',
    (host) => {
      expect(() => serviceEndpoints(root, { FILE_STORAGE_API_HOST: host })).toThrow('FILE_STORAGE_API_HOST');
    },
  );
});

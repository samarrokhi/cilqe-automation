import { describe, expect, it } from 'vitest';
import { resolveProviderConfig } from '../index.js';

describe('resolveProviderConfig', () => {
  it('defaults to mock mode and dryRunPublish=true', () => {
    expect(resolveProviderConfig({})).toEqual({ mode: 'mock', dryRunPublish: true });
  });

  it('forces dryRunPublish=true in sandbox even if DRY_RUN_PUBLISH=false', () => {
    expect(
      resolveProviderConfig({ PROVIDER_MODE: 'sandbox', DRY_RUN_PUBLISH: 'false' }),
    ).toEqual({ mode: 'sandbox', dryRunPublish: true });
  });

  it('allows disabling dryRunPublish only when PROVIDER_MODE=live and DRY_RUN_PUBLISH=false', () => {
    expect(
      resolveProviderConfig({ PROVIDER_MODE: 'live', DRY_RUN_PUBLISH: 'false' }),
    ).toEqual({ mode: 'live', dryRunPublish: false });
  });
});

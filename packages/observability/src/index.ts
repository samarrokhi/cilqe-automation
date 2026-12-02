import pino, { type Logger } from 'pino';

export type ProviderMode = 'mock' | 'sandbox' | 'live';

export interface ProviderSafetyConfig {
  readonly mode: ProviderMode;
  readonly dryRunPublish: boolean;
}

export function createLogger(service: string): Logger {
  return pino({
    name: service,
    level: process.env.LOG_LEVEL ?? 'info',
  });
}

export function resolveProviderConfig(
  env: NodeJS.ProcessEnv = process.env,
  overrideEnvKey?: string,
): ProviderSafetyConfig {
  const overrideRaw = overrideEnvKey ? env[overrideEnvKey]?.trim() : undefined;
  const rawMode = (overrideRaw && overrideRaw.length > 0
    ? overrideRaw
    : (env.PROVIDER_MODE ?? 'mock')
  ).toLowerCase();
  const mode: ProviderMode =
    rawMode === 'sandbox' || rawMode === 'live' ? rawMode : 'mock';

  const rawDryRun = env.DRY_RUN_PUBLISH;
  const dryRunPublish =
    mode !== 'live' ? true : rawDryRun === undefined ? true : rawDryRun.toLowerCase() !== 'false';

  return { mode, dryRunPublish };
}

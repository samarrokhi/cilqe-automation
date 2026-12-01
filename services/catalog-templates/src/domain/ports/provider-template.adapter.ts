import type { ProviderId } from '@cilqe/generated-types';
import type {
  NormalizedMarketPrice,
  NormalizedProviderTemplate,
} from '@cilqe/temporal-contracts';

export class ProviderAdapterError extends Error {
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly statusCode?: number;

  public constructor(
    code: string,
    message: string,
    retryable: boolean,
    statusCode?: number,
  ) {
    super(message);
    this.name = 'ProviderAdapterError';
    this.code = code;
    this.retryable = retryable;
    if (statusCode !== undefined) {
      this.statusCode = statusCode;
    }
  }
}

export interface ProviderTemplateAdapter {
  readonly provider: ProviderId;
  fetchTemplate(externalTemplateId: string): Promise<NormalizedProviderTemplate>;
  fetchUnitPrices(
    productUids: readonly string[],
    country: string,
    currency: string,
  ): Promise<Record<string, NormalizedMarketPrice>>;
}

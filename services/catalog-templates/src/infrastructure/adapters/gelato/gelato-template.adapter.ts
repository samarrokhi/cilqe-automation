import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveProviderConfig, type ProviderMode } from '@cilqe/observability';
import type {
  NormalizedMarketPrice,
  NormalizedProviderTemplate,
} from '@cilqe/temporal-contracts';
import {
  ProviderAdapterError,
  type ProviderTemplateAdapter,
} from '../../../domain/ports/provider-template.adapter.js';
import {
  mapGelatoPricesResponse,
  mapGelatoTemplateResponse,
  type GelatoProductPriceEntryPayload,
  type GelatoTemplateResponsePayload,
} from './gelato-template.mapper.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, '../../../../fixtures');

const MOCK_FIXTURE_BY_ID: Record<string, string> = {
  'gelato-tpl-mug-11oz': 'gelato-template-mug-11oz.json',
  'gelato-tpl-tee-unisex': 'gelato-template-tee-unisex.json',
  'gelato-tpl-invalid': 'gelato-template-invalid-empty-placeholders.json',
  'gelato-tpl-unknown': 'gelato-template-unknown-category.json',
};

export interface GelatoTemplateAdapterOptions {
  readonly mode?: ProviderMode;
  readonly apiKey?: string;
  readonly fetchFn?: typeof fetch;
  readonly fixturesDir?: string;
}

export class GelatoTemplateAdapter implements ProviderTemplateAdapter {
  public readonly provider = 'gelato' as const;
  private readonly mode: ProviderMode;
  private readonly apiKey: string | undefined;
  private readonly fetchFn: typeof fetch;
  private readonly fixturesDir: string;
  private readonly rateLimitAttempts = new Map<string, number>();

  public constructor(options: GelatoTemplateAdapterOptions = {}) {
    this.mode = options.mode ?? resolveProviderConfig().mode;
    this.apiKey = options.apiKey ?? process.env.GELATO_API_KEY;
    this.fetchFn = options.fetchFn ?? fetch;
    this.fixturesDir = options.fixturesDir ?? FIXTURES_DIR;

    if (this.mode !== 'mock' && (!this.apiKey || this.apiKey.trim().length === 0)) {
      throw new ProviderAdapterError(
        'MISSING_GELATO_API_KEY',
        `GELATO_API_KEY is required when PROVIDER_MODE=${this.mode}.`,
        false,
      );
    }
  }

  public async fetchTemplate(externalTemplateId: string): Promise<NormalizedProviderTemplate> {
    const trimmedId = externalTemplateId.trim();
    if (this.mode === 'mock') {
      return this.fetchMockTemplate(trimmedId);
    }

    const url = `https://ecommerce.gelatoapis.com/v1/templates/${encodeURIComponent(trimmedId)}`;
    const payload = await this.fetchJson<GelatoTemplateResponsePayload>(url, trimmedId);
    return mapGelatoTemplateResponse(payload);
  }

  public async fetchUnitPrices(
    productUids: readonly string[],
    country: string,
    currency: string,
  ): Promise<Record<string, NormalizedMarketPrice>> {
    const uniqueUids = [...new Set(productUids.map((u) => u.trim()).filter(Boolean))];
    const normalizedCountry = country.trim().toUpperCase();
    const normalizedCurrency = currency.trim().toUpperCase();
    const results: Record<string, NormalizedMarketPrice> = {};

    if (this.mode === 'mock') {
      const pricesRaw = await fs.readFile(path.join(this.fixturesDir, 'gelato-prices.json'), 'utf8');
      const fixtureMap = JSON.parse(pricesRaw) as Record<
        string,
        Record<string, GelatoProductPriceEntryPayload[]>
      >;
      const marketKey = `${normalizedCountry}:${normalizedCurrency}`;

      for (const uid of uniqueUids) {
        const entries = fixtureMap[uid]?.[marketKey] ?? [];
        results[uid] = mapGelatoPricesResponse(
          uid,
          entries,
          normalizedCountry,
          normalizedCurrency,
        );
      }
      return results;
    }

    for (const uid of uniqueUids) {
      const url =
        `https://product.gelatoapis.com/v3/products/${encodeURIComponent(uid)}/prices` +
        `?country=${encodeURIComponent(normalizedCountry)}&currency=${encodeURIComponent(normalizedCurrency)}`;
      const entries = await this.fetchJson<GelatoProductPriceEntryPayload[]>(url, uid);
      results[uid] = mapGelatoPricesResponse(
        uid,
        entries,
        normalizedCountry,
        normalizedCurrency,
      );
    }

    return results;
  }

  private async fetchMockTemplate(externalTemplateId: string): Promise<NormalizedProviderTemplate> {
    if (externalTemplateId === 'gelato-tpl-rate-limit-429') {
      const prev = this.rateLimitAttempts.get(externalTemplateId) ?? 0;
      this.rateLimitAttempts.set(externalTemplateId, prev + 1);
      if (prev === 0) {
        throw new ProviderAdapterError(
          'PROVIDER_RATE_LIMITED',
          'Simulated Gelato 429 rate limit exceeded.',
          true,
          429,
        );
      }
      const raw = await fs.readFile(
        path.join(this.fixturesDir, 'gelato-template-mug-11oz.json'),
        'utf8',
      );
      const parsed = JSON.parse(raw) as GelatoTemplateResponsePayload;
      return mapGelatoTemplateResponse({ ...parsed, id: externalTemplateId });
    }

    const fixtureFile = MOCK_FIXTURE_BY_ID[externalTemplateId];
    if (!fixtureFile) {
      throw new ProviderAdapterError(
        'PROVIDER_TEMPLATE_NOT_FOUND',
        `Gelato template ${externalTemplateId} was not found.`,
        false,
        404,
      );
    }

    const raw = await fs.readFile(path.join(this.fixturesDir, fixtureFile), 'utf8');
    const parsed = JSON.parse(raw) as GelatoTemplateResponsePayload;
    return mapGelatoTemplateResponse(parsed);
  }

  private async fetchJson<T>(url: string, targetId: string): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'cilqe-automation/0.1',
          'X-API-KEY': this.apiKey ?? '',
          Accept: 'application/json',
        },
      });
    } catch (err) {
      throw new ProviderAdapterError(
        'PROVIDER_NETWORK_ERROR',
        `Network error calling Gelato API for ${targetId}: ${(err as Error).message}`,
        true,
      );
    }

    if (response.status === 429) {
      throw new ProviderAdapterError(
        'PROVIDER_RATE_LIMITED',
        `Gelato API rate limited request for ${targetId}.`,
        true,
        429,
      );
    }

    if (response.status >= 500) {
      throw new ProviderAdapterError(
        'PROVIDER_UPSTREAM_ERROR',
        `Gelato API upstream error (${response.status}) for ${targetId}.`,
        true,
        response.status,
      );
    }

    if (response.status === 404) {
      throw new ProviderAdapterError(
        'PROVIDER_TEMPLATE_NOT_FOUND',
        `Gelato resource ${targetId} not found.`,
        false,
        404,
      );
    }

    if (response.status >= 400) {
      throw new ProviderAdapterError(
        'PROVIDER_CLIENT_ERROR',
        `Gelato API rejected request for ${targetId} (${response.status}).`,
        false,
        response.status,
      );
    }

    return (await response.json()) as T;
  }
}

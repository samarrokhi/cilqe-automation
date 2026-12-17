import type { SampleVerificationRecordDto } from '@cilqe/generated-types';
import { ProductBundle } from '../../domain/entities/product-bundle.js';
import { ProductOffer } from '../../domain/entities/product-offer.js';
import { CilqeProductTemplate } from '../../domain/entities/product-template.js';
import type {
  ProductBundleFilter,
  ProductBundlePage,
  ProductBundleRepository,
} from '../../domain/ports/product-bundle.repository.js';
import type {
  ProductOfferFilter,
  ProductOfferPage,
  ProductOfferRepository,
} from '../../domain/ports/product-offer.repository.js';
import type {
  ProductTemplateFilter,
  ProductTemplatePage,
  ProductTemplateRepository,
  StoredProductTemplateRecord,
} from '../../domain/ports/product-template.repository.js';
import type {
  SampleVerificationRepository,
  StoredSampleVerificationRecord,
} from '../../domain/ports/sample-verification.repository.js';

function paginateList<T>(
  items: readonly T[],
  rawLimit?: number,
  rawOffset?: number,
): { items: T[]; total: number; limit: number; offset: number; hasMore: boolean } {
  const limit = Math.min(100, Math.max(1, rawLimit ?? 24));
  const offset = Math.max(0, rawOffset ?? 0);
  const sliced = items.slice(offset, offset + limit);
  return {
    items: sliced,
    total: items.length,
    limit,
    offset,
    hasMore: offset + sliced.length < items.length,
  };
}

export class InMemoryProductOfferRepository implements ProductOfferRepository {
  private readonly offers = new Map<string, ProductOffer>();

  public async findPage(filter?: ProductOfferFilter): Promise<ProductOfferPage> {
    const needle = filter?.search?.trim().toLowerCase();
    const country = filter?.country?.trim().toUpperCase();
    const currency = filter?.currency?.trim().toUpperCase();

    const filtered = [...this.offers.values()]
      .filter((offer) => {
        const dto = offer.toDto();
        if (country && dto.country !== country) return false;
        if (currency && dto.currency !== currency) return false;
        if (needle) {
          const hay = `${dto.title} ${dto.familyName} ${dto.brand ?? ''}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => b.toDto().updatedAt.localeCompare(a.toDto().updatedAt));

    const page = paginateList(filtered, filter?.limit, filter?.offset);
    return {
      ...page,
      items: page.items.map((o) => {
        const res = ProductOffer.rehydrate(o.toDto());
        if (!res.ok) throw res.error;
        return res.value;
      }),
    };
  }

  public async findById(id: string): Promise<ProductOffer | null> {
    const found = this.offers.get(id);
    if (!found) return null;
    const res = ProductOffer.rehydrate(found.toDto());
    return res.ok ? res.value : null;
  }

  public async save(offer: ProductOffer): Promise<void> {
    const res = ProductOffer.rehydrate(offer.toDto());
    if (!res.ok) throw res.error;
    this.offers.set(offer.id, res.value);
  }

  public async deleteById(id: string): Promise<boolean> {
    return this.offers.delete(id);
  }
}

export class InMemoryProductBundleRepository implements ProductBundleRepository {
  private readonly bundles = new Map<string, ProductBundle>();

  public async findPage(filter?: ProductBundleFilter): Promise<ProductBundlePage> {
    const needle = filter?.search?.trim().toLowerCase();
    const country = filter?.country?.trim().toUpperCase();
    const currency = filter?.currency?.trim().toUpperCase();

    const filtered = [...this.bundles.values()]
      .filter((bundle) => {
        const dto = bundle.toDto();
        if (country && dto.country !== country) return false;
        if (currency && dto.currency !== currency) return false;
        if (needle) {
          const itemHay = dto.items.map((i) => `${i.label} ${i.familyName}`).join(' ');
          const hay = `${dto.title} ${itemHay}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => b.toDto().updatedAt.localeCompare(a.toDto().updatedAt));

    const page = paginateList(filtered, filter?.limit, filter?.offset);
    return {
      ...page,
      items: page.items.map((b) => {
        const res = ProductBundle.rehydrate(b.toDto());
        if (!res.ok) throw res.error;
        return res.value;
      }),
    };
  }

  public async findById(id: string): Promise<ProductBundle | null> {
    const found = this.bundles.get(id);
    if (!found) return null;
    const res = ProductBundle.rehydrate(found.toDto());
    return res.ok ? res.value : null;
  }

  public async save(bundle: ProductBundle): Promise<void> {
    const res = ProductBundle.rehydrate(bundle.toDto());
    if (!res.ok) throw res.error;
    this.bundles.set(bundle.id, res.value);
  }

  public async deleteById(id: string): Promise<boolean> {
    return this.bundles.delete(id);
  }
}

export class InMemoryProductTemplateRepository implements ProductTemplateRepository {
  private readonly templates = new Map<string, StoredProductTemplateRecord>();
  private readonly byIdem = new Map<string, string>();

  public async findPage(filter?: ProductTemplateFilter): Promise<ProductTemplatePage> {
    const q = filter?.q?.trim().toLowerCase();
    const status = filter?.status;

    const filtered = [...this.templates.values()]
      .map((rec) => rec.template)
      .filter((tpl) => {
        const dto = tpl.toDto();
        if (status && dto.status !== status) return false;
        if (q) {
          const hay = `${dto.title} ${dto.slug ?? ''} ${dto.familyName} ${dto.brand ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.toDto().updatedAt.localeCompare(a.toDto().updatedAt));

    const page = paginateList(filtered, filter?.limit, filter?.offset);
    return {
      ...page,
      items: page.items.map((t) => {
        const res = CilqeProductTemplate.rehydrate(t.toDto());
        if (!res.ok) throw res.error;
        return res.value;
      }),
    };
  }

  public async findById(id: string): Promise<CilqeProductTemplate | null> {
    const rec = this.templates.get(id);
    if (!rec) return null;
    const res = CilqeProductTemplate.rehydrate(rec.template.toDto());
    return res.ok ? res.value : null;
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredProductTemplateRecord | null> {
    const id = this.byIdem.get(idempotencyKey);
    if (!id) return null;
    const rec = this.templates.get(id);
    if (!rec) return null;
    const res = CilqeProductTemplate.rehydrate(rec.template.toDto());
    if (!res.ok) return null;
    return {
      template: res.value,
      idempotencyKey: rec.idempotencyKey,
      requestHash: rec.requestHash,
    };
  }

  public async save(
    template: CilqeProductTemplate,
    meta?: { idempotencyKey?: string | null; requestHash?: string | null },
  ): Promise<void> {
    const res = CilqeProductTemplate.rehydrate(template.toDto());
    if (!res.ok) throw res.error;
    const existing = this.templates.get(template.id);
    const idempotencyKey = meta?.idempotencyKey ?? existing?.idempotencyKey ?? null;
    const requestHash = meta?.requestHash ?? existing?.requestHash ?? null;
    this.templates.set(template.id, {
      template: res.value,
      idempotencyKey,
      requestHash,
    });
    if (idempotencyKey) {
      this.byIdem.set(idempotencyKey, template.id);
    }
  }

  public async deleteById(id: string): Promise<boolean> {
    const existing = this.templates.get(id);
    if (!existing) return false;
    if (existing.idempotencyKey) {
      this.byIdem.delete(existing.idempotencyKey);
    }
    return this.templates.delete(id);
  }
}

export class InMemorySampleVerificationRepository implements SampleVerificationRepository {
  private readonly records = new Map<string, StoredSampleVerificationRecord>();
  private readonly byIdem = new Map<string, string>();

  public async listByTemplateId(productTemplateId: string): Promise<SampleVerificationRecordDto[]> {
    return [...this.records.values()]
      .map((r) => r.record)
      .filter((rec) => rec.productTemplateId === productTemplateId)
      .sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt))
      .map((rec) => structuredClone(rec));
  }

  public async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredSampleVerificationRecord | null> {
    const id = this.byIdem.get(idempotencyKey);
    if (!id) return null;
    const found = this.records.get(id);
    return found ? structuredClone(found) : null;
  }

  public async save(
    record: SampleVerificationRecordDto,
    meta?: { idempotencyKey?: string | null; requestHash?: string | null },
  ): Promise<void> {
    const idempotencyKey = meta?.idempotencyKey ?? null;
    const requestHash = meta?.requestHash ?? null;
    this.records.set(record.id, {
      record: structuredClone(record),
      idempotencyKey,
      requestHash,
    });
    if (idempotencyKey) {
      this.byIdem.set(idempotencyKey, record.id);
    }
  }
}

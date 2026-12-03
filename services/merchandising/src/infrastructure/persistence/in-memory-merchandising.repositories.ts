import { ProductBundle } from '../../domain/entities/product-bundle.js';
import { ProductOffer } from '../../domain/entities/product-offer.js';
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

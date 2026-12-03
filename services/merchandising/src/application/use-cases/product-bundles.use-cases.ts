import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  AddBundleItemRequest,
  BundlePricingConfigDto,
  CreateProductBundleRequest,
  OfferCreativeBindingDto,
  OfferStatus,
  PaginatedProductBundlesResponseDto,
  ProductBundleDto,
  RefreshBundlePricesRequest,
  UpdateBundleItemRequest,
  UpdateProductBundleRequest,
} from '@cilqe/generated-types';
import { ProductBundle } from '../../domain/entities/product-bundle.js';
import type {
  ProductBundleFilter,
  ProductBundleRepository,
} from '../../domain/ports/product-bundle.repository.js';

export class ListProductBundlesUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    filter?: ProductBundleFilter,
  ): Promise<PaginatedProductBundlesResponseDto> {
    const page = await this.repository.findPage(filter);
    return {
      items: page.items.map((b) => b.toDto()),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    };
  }
}

export class GetProductBundleUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(id: string): Promise<Result<ProductBundleDto>> {
    const found = await this.repository.findById(id);
    if (!found) {
      return err(new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${id} was not found.`));
    }
    return ok(found.toDto());
  }
}

export class CreateProductBundleUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    input: CreateProductBundleRequest,
    actorId: string,
  ): Promise<Result<ProductBundleDto>> {
    const created = ProductBundle.create({
      title: input.title,
      country: input.country,
      currency: input.currency,
      ...(input.initialItem !== undefined ? { initialItem: input.initialItem } : {}),
      createdBy: actorId,
    });
    if (!created.ok) return created;

    await this.repository.save(created.value);
    return ok(created.value.toDto());
  }
}

export class UpdateProductBundleUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    id: string,
    input: UpdateProductBundleRequest,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(id);
    if (!bundle) {
      return err(new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${id} was not found.`));
    }

    const renamed = bundle.rename(input.title);
    if (!renamed.ok) return renamed;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

export class DeleteProductBundleUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const deleted = await this.repository.deleteById(id);
    if (!deleted) {
      return err(new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${id} was not found.`));
    }
    return ok(undefined);
  }
}

export class AddBundleItemUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    bundleId: string,
    input: AddBundleItemRequest,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(bundleId);
    if (!bundle) {
      return err(
        new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${bundleId} was not found.`),
      );
    }

    const added = bundle.addItem(input);
    if (!added.ok) return added;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

export class UpdateBundleItemUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    bundleId: string,
    itemId: string,
    input: UpdateBundleItemRequest,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(bundleId);
    if (!bundle) {
      return err(
        new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${bundleId} was not found.`),
      );
    }

    const updated = bundle.updateItem(itemId, {
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
      ...(input.variantUids !== undefined ? { variantUids: input.variantUids } : {}),
    });
    if (!updated.ok) return updated;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

export class RemoveBundleItemUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    bundleId: string,
    itemId: string,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(bundleId);
    if (!bundle) {
      return err(
        new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${bundleId} was not found.`),
      );
    }

    const removed = bundle.removeItem(itemId);
    if (!removed.ok) return removed;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

export class RefreshProductBundlePricesUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    bundleId: string,
    input: RefreshBundlePricesRequest,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(bundleId);
    if (!bundle) {
      return err(
        new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${bundleId} was not found.`),
      );
    }

    const refreshed = bundle.refreshPrices(input);
    if (!refreshed.ok) return refreshed;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

export class UpdateProductBundlePricingUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    bundleId: string,
    pricing: BundlePricingConfigDto,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(bundleId);
    if (!bundle) {
      return err(
        new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${bundleId} was not found.`),
      );
    }
    const updated = bundle.setPricing(pricing);
    if (!updated.ok) return updated;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

export class UpdateBundleItemCreativeUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    bundleId: string,
    itemId: string,
    binding: OfferCreativeBindingDto,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(bundleId);
    if (!bundle) {
      return err(
        new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${bundleId} was not found.`),
      );
    }
    const updated = bundle.setItemCreativeBinding(itemId, binding);
    if (!updated.ok) return updated;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

export class TransitionProductBundleStatusUseCase {
  public constructor(private readonly repository: ProductBundleRepository) {}

  public async execute(
    bundleId: string,
    status: OfferStatus,
  ): Promise<Result<ProductBundleDto>> {
    const bundle = await this.repository.findById(bundleId);
    if (!bundle) {
      return err(
        new DomainError('BUNDLE_NOT_FOUND', `ProductBundle ${bundleId} was not found.`),
      );
    }
    const transitioned = bundle.transitionStatus(status);
    if (!transitioned.ok) return transitioned;

    await this.repository.save(bundle);
    return ok(bundle.toDto());
  }
}

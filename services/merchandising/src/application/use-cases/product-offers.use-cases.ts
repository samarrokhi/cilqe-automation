import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  CreateProductOfferRequest,
  OfferCreativeBindingDto,
  OfferPricingConfigDto,
  OfferStatus,
  PaginatedProductOffersResponseDto,
  ProductOfferDto,
  RefreshOfferPricesRequest,
  UpdateProductOfferRequest,
} from '@cilqe/generated-types';
import { ProductOffer } from '../../domain/entities/product-offer.js';
import type {
  ProductOfferFilter,
  ProductOfferRepository,
} from '../../domain/ports/product-offer.repository.js';

export class ListProductOffersUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(
    filter?: ProductOfferFilter,
  ): Promise<PaginatedProductOffersResponseDto> {
    const page = await this.repository.findPage(filter);
    return {
      items: page.items.map((o) => o.toDto()),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    };
  }
}

export class GetProductOfferUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(id: string): Promise<Result<ProductOfferDto>> {
    const found = await this.repository.findById(id);
    if (!found) {
      return err(new DomainError('OFFER_NOT_FOUND', `ProductOffer ${id} was not found.`));
    }
    return ok(found.toDto());
  }
}

export class CreateProductOfferUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(
    input: CreateProductOfferRequest,
    actorId: string,
  ): Promise<Result<ProductOfferDto>> {
    const created = ProductOffer.create({
      ...input,
      createdBy: actorId,
    });
    if (!created.ok) return created;

    await this.repository.save(created.value);
    return ok(created.value.toDto());
  }
}

export class UpdateProductOfferUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(
    id: string,
    input: UpdateProductOfferRequest,
  ): Promise<Result<ProductOfferDto>> {
    const offer = await this.repository.findById(id);
    if (!offer) {
      return err(new DomainError('OFFER_NOT_FOUND', `ProductOffer ${id} was not found.`));
    }

    const updated = offer.update({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.variantUids !== undefined ? { variantUids: input.variantUids } : {}),
    });
    if (!updated.ok) return updated;

    await this.repository.save(offer);
    return ok(offer.toDto());
  }
}

export class DeleteProductOfferUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const deleted = await this.repository.deleteById(id);
    if (!deleted) {
      return err(new DomainError('OFFER_NOT_FOUND', `ProductOffer ${id} was not found.`));
    }
    return ok(undefined);
  }
}

export class RefreshProductOfferPricesUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(
    id: string,
    input: RefreshOfferPricesRequest,
  ): Promise<Result<ProductOfferDto>> {
    const offer = await this.repository.findById(id);
    if (!offer) {
      return err(new DomainError('OFFER_NOT_FOUND', `ProductOffer ${id} was not found.`));
    }

    const refreshed = offer.refreshPrices(input);
    if (!refreshed.ok) return refreshed;

    await this.repository.save(offer);
    return ok(offer.toDto());
  }
}

export class UpdateProductOfferPricingUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(
    id: string,
    pricing: OfferPricingConfigDto,
  ): Promise<Result<ProductOfferDto>> {
    const offer = await this.repository.findById(id);
    if (!offer) {
      return err(new DomainError('OFFER_NOT_FOUND', `ProductOffer ${id} was not found.`));
    }
    const updated = offer.setPricing(pricing);
    if (!updated.ok) return updated;

    await this.repository.save(offer);
    return ok(offer.toDto());
  }
}

export class UpdateProductOfferCreativeUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(
    id: string,
    binding: OfferCreativeBindingDto,
  ): Promise<Result<ProductOfferDto>> {
    const offer = await this.repository.findById(id);
    if (!offer) {
      return err(new DomainError('OFFER_NOT_FOUND', `ProductOffer ${id} was not found.`));
    }
    const updated = offer.setCreativeBinding(binding);
    if (!updated.ok) return updated;

    await this.repository.save(offer);
    return ok(offer.toDto());
  }
}

export class TransitionProductOfferStatusUseCase {
  public constructor(private readonly repository: ProductOfferRepository) {}

  public async execute(id: string, status: OfferStatus): Promise<Result<ProductOfferDto>> {
    const offer = await this.repository.findById(id);
    if (!offer) {
      return err(new DomainError('OFFER_NOT_FOUND', `ProductOffer ${id} was not found.`));
    }
    const transitioned = offer.transitionStatus(status);
    if (!transitioned.ok) return transitioned;

    await this.repository.save(offer);
    return ok(offer.toDto());
  }
}

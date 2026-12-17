import {
  DomainError,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  AddTemplateToBundleRequest,
  CilqeProductTemplateDto,
  CilqeProductTemplatePublished,
  CreateOfferFromTemplateRequest,
  CreateProductTemplateRequest,
  PaginatedProductTemplatesResponseDto,
  PrintPlacement,
  ProductBundleDto,
  ProductOfferDto,
  ProductTemplateSampleVerified,
  SampleVerificationsListResponseDto,
  UpdateProductTemplateRequest,
  VerifyPrintZoneSampleRequest,
  VerifyPrintZoneSampleResponseDto,
} from '@cilqe/generated-types';
import { ProductBundle } from '../../domain/entities/product-bundle.js';
import { ProductOffer } from '../../domain/entities/product-offer.js';
import { CilqeProductTemplate } from '../../domain/entities/product-template.js';
import type { ProductBundleRepository } from '../../domain/ports/product-bundle.repository.js';
import type { ProductOfferRepository } from '../../domain/ports/product-offer.repository.js';
import type {
  ProductTemplateFilter,
  ProductTemplateRepository,
} from '../../domain/ports/product-template.repository.js';
import type { SampleVerificationRepository } from '../../domain/ports/sample-verification.repository.js';

export class ListProductTemplatesUseCase {
  public constructor(private readonly repo: ProductTemplateRepository) {}

  public async execute(
    filter: ProductTemplateFilter,
  ): Promise<PaginatedProductTemplatesResponseDto> {
    const page = await this.repo.findPage(filter);
    return {
      items: page.items.map((t) => t.toDto()),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    };
  }
}

export class GetProductTemplateUseCase {
  public constructor(private readonly repo: ProductTemplateRepository) {}

  public async execute(id: string): Promise<Result<CilqeProductTemplateDto>> {
    const found = await this.repo.findById(id);
    if (!found) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${id} was not found.`),
      );
    }
    return ok(found.toDto());
  }
}

export interface CreateProductTemplateOutput {
  readonly template: CilqeProductTemplateDto;
  readonly replayed: boolean;
  readonly publishedEvent?: CilqeProductTemplatePublished;
}

function buildPublishedEvent(dto: CilqeProductTemplateDto): CilqeProductTemplatePublished {
  return {
    eventId: globalThis.crypto.randomUUID(),
    occurredAt: new Date().toISOString(),
    templateId: dto.id,
    title: dto.title,
    provider: dto.provider,
    catalogUid: dto.catalogUid,
    externalFamilyKey: dto.externalFamilyKey,
    variantCount: dto.variants.length,
    printZoneCount: dto.printZones.length,
  };
}

export class CreateProductTemplateUseCase {
  public constructor(private readonly repo: ProductTemplateRepository) {}

  public async execute(
    request: CreateProductTemplateRequest,
    createdBy: string,
    idempotencyKey?: string,
  ): Promise<Result<CreateProductTemplateOutput>> {
    const cleanIdem = idempotencyKey?.trim() || null;
    const requestHash = computeCanonicalSha256(request);

    if (cleanIdem) {
      const existing = await this.repo.findByIdempotencyKey(cleanIdem);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return err(
            new DomainError(
              'IDEMPOTENCY_KEY_CONFLICT',
              'Idempotency-Key already used for a different Product Template payload.',
            ),
          );
        }
        return ok({ template: existing.template.toDto(), replayed: true });
      }
    }

    const created = CilqeProductTemplate.create({
      title: request.title,
      ...(request.slug !== undefined ? { slug: request.slug } : {}),
      ...(request.status !== undefined ? { status: request.status } : {}),
      ...(request.wizardStep !== undefined ? { wizardStep: request.wizardStep } : {}),
      ...(request.category !== undefined ? { category: request.category } : {}),
      provider: request.provider,
      catalogUid: request.catalogUid,
      externalFamilyKey: request.externalFamilyKey,
      familyName: request.familyName,
      ...(request.brand !== undefined ? { brand: request.brand } : {}),
      ...(request.printPlacementLabel !== undefined
        ? { printPlacementLabel: request.printPlacementLabel }
        : {}),
      ...(request.fabricSummary !== undefined ? { fabricSummary: request.fabricSummary } : {}),
      ...(request.familyAttributes !== undefined
        ? { familyAttributes: request.familyAttributes }
        : {}),
      ...(request.variantAxes !== undefined ? { variantAxes: request.variantAxes } : {}),
      ...(request.variants !== undefined ? { variants: request.variants } : {}),
      ...(request.details !== undefined ? { details: request.details } : {}),
      ...(request.sizeGuide !== undefined ? { sizeGuide: request.sizeGuide } : {}),
      ...(request.printZones !== undefined ? { printZones: request.printZones } : {}),
      ...(request.studioBlankBaseIds !== undefined
        ? { studioBlankBaseIds: request.studioBlankBaseIds }
        : {}),
      ...(request.referencePhotoIds !== undefined
        ? { referencePhotoIds: request.referencePhotoIds }
        : {}),
      ...(request.printSpecIds !== undefined ? { printSpecIds: request.printSpecIds } : {}),
      createdBy,
    });

    if (!created.ok) return created;
    await this.repo.save(created.value, {
      idempotencyKey: cleanIdem,
      requestHash,
    });

    const dto = created.value.toDto();
    return ok({
      template: dto,
      replayed: false,
      ...(dto.status === 'ACTIVE' ? { publishedEvent: buildPublishedEvent(dto) } : {}),
    });
  }
}

export interface UpdateProductTemplateOutput {
  readonly template: CilqeProductTemplateDto;
  readonly publishedEvent?: CilqeProductTemplatePublished;
}

export class UpdateProductTemplateUseCase {
  public constructor(private readonly repo: ProductTemplateRepository) {}

  public async execute(
    id: string,
    request: UpdateProductTemplateRequest,
  ): Promise<Result<UpdateProductTemplateOutput>> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${id} was not found.`),
      );
    }

    const updated = existing.update(request);
    if (!updated.ok) return updated;

    await this.repo.save(existing);
    const dto = existing.toDto();
    return ok({
      template: dto,
      ...(updated.value.publishedTransition
        ? { publishedEvent: buildPublishedEvent(dto) }
        : {}),
    });
  }
}

export class DeleteProductTemplateUseCase {
  public constructor(private readonly repo: ProductTemplateRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const deleted = await this.repo.deleteById(id);
    if (!deleted) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${id} was not found.`),
      );
    }
    return ok(undefined);
  }
}

export class CreateOfferFromTemplateUseCase {
  public constructor(
    private readonly templateRepo: ProductTemplateRepository,
    private readonly offerRepo: ProductOfferRepository,
  ) {}

  public async execute(
    templateId: string,
    request: CreateOfferFromTemplateRequest,
    createdBy: string,
  ): Promise<Result<ProductOfferDto>> {
    const template = await this.templateRepo.findById(templateId);
    if (!template) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${templateId} was not found.`),
      );
    }
    if (template.status !== 'ACTIVE') {
      return err(
        new DomainError(
          'TEMPLATE_NOT_ACTIVE',
          `Product template "${template.toDto().title}" must be ACTIVE before creating an Offer.`,
        ),
      );
    }

    const tpl = template.toDto();
    const offerRes = ProductOffer.create({
      title: request.title?.trim() || `${tpl.title} (${request.country.trim().toUpperCase()})`,
      provider: tpl.provider,
      catalogUid: tpl.catalogUid,
      externalFamilyKey: tpl.externalFamilyKey,
      country: request.country,
      currency: request.currency,
      familyName: tpl.familyName,
      brand: tpl.brand ?? null,
      printPlacementLabel: tpl.printPlacementLabel ?? null,
      fabricSummary: tpl.fabricSummary ?? null,
      familyAttributes: tpl.familyAttributes,
      variantAxes: tpl.variantAxes,
      variants: request.variants,
      productTemplateId: tpl.id,
      publishingEligibility: tpl.publishingEligibility ?? 'LIVE_READY',
      unverifiedPrintSpecWarnings: tpl.unverifiedPrintSpecWarnings ?? [],
      adminSpecOverride: tpl.adminSpecOverride ?? null,
      createdBy,
    });

    if (!offerRes.ok) return offerRes;
    await this.offerRepo.save(offerRes.value);
    return ok(offerRes.value.toDto());
  }
}

export class AddTemplateToBundleUseCase {
  public constructor(
    private readonly templateRepo: ProductTemplateRepository,
    private readonly bundleRepo: ProductBundleRepository,
  ) {}

  public async execute(
    templateId: string,
    request: AddTemplateToBundleRequest,
    createdBy: string,
  ): Promise<Result<ProductBundleDto>> {
    const template = await this.templateRepo.findById(templateId);
    if (!template) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${templateId} was not found.`),
      );
    }
    if (template.status !== 'ACTIVE') {
      return err(
        new DomainError(
          'TEMPLATE_NOT_ACTIVE',
          `Product template "${template.toDto().title}" must be ACTIVE before adding to a Bundle.`,
        ),
      );
    }

    const tpl = template.toDto();
    const itemPayload = {
      label: request.label?.trim() || tpl.title,
      ...(request.quantity !== undefined ? { quantity: request.quantity } : {}),
      provider: tpl.provider,
      catalogUid: tpl.catalogUid,
      externalFamilyKey: tpl.externalFamilyKey,
      country: request.country,
      currency: request.currency,
      familyName: tpl.familyName,
      brand: tpl.brand ?? null,
      printPlacementLabel: tpl.printPlacementLabel ?? null,
      fabricSummary: tpl.fabricSummary ?? null,
      familyAttributes: tpl.familyAttributes,
      variantAxes: tpl.variantAxes,
      variants: request.variants,
      productTemplateId: tpl.id,
      publishingEligibility: tpl.publishingEligibility ?? 'LIVE_READY',
      unverifiedPrintSpecWarnings: tpl.unverifiedPrintSpecWarnings ?? [],
    };

    if (request.bundleId?.trim()) {
      const bundle = await this.bundleRepo.findById(request.bundleId.trim());
      if (!bundle) {
        return err(
          new DomainError('BUNDLE_NOT_FOUND', `Product bundle ${request.bundleId} was not found.`),
        );
      }
      const added = bundle.addItem(itemPayload);
      if (!added.ok) return added;
      await this.bundleRepo.save(bundle);
      return ok(bundle.toDto());
    }

    const newBundleTitle =
      request.newBundleTitle?.trim() || `${tpl.title} Bundle (${request.country.trim().toUpperCase()})`;
    const bundleRes = ProductBundle.create({
      title: newBundleTitle,
      country: request.country,
      currency: request.currency,
      initialItem: itemPayload,
      createdBy,
    });
    if (!bundleRes.ok) return bundleRes;

    await this.bundleRepo.save(bundleRes.value);
    return ok(bundleRes.value.toDto());
  }
}

export interface VerifyPrintZoneSampleOutput {
  readonly response: VerifyPrintZoneSampleResponseDto;
  readonly replayed: boolean;
  readonly sampleVerifiedEvent?: ProductTemplateSampleVerified;
}

export class VerifyPrintZoneSampleUseCase {
  public constructor(
    private readonly templateRepo: ProductTemplateRepository,
    private readonly sampleVerificationRepo: SampleVerificationRepository,
  ) {}

  public async execute(
    templateId: string,
    placement: PrintPlacement,
    request: VerifyPrintZoneSampleRequest,
    verifiedBy: string,
    idempotencyKey?: string,
  ): Promise<Result<VerifyPrintZoneSampleOutput>> {
    const cleanIdem = idempotencyKey?.trim() || null;
    const requestHash = computeCanonicalSha256({
      productTemplateId: templateId,
      placement,
      ...request,
    });

    if (cleanIdem) {
      const existing = await this.sampleVerificationRepo.findByIdempotencyKey(cleanIdem);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return err(
            new DomainError(
              'IDEMPOTENCY_KEY_CONFLICT',
              'Idempotency-Key already used for a different sample verification payload.',
            ),
          );
        }
        const tpl = await this.templateRepo.findById(templateId);
        if (!tpl) {
          return err(
            new DomainError('TEMPLATE_NOT_FOUND', `Product template ${templateId} was not found.`),
          );
        }
        return ok({
          response: { template: tpl.toDto(), verification: existing.record },
          replayed: true,
        });
      }
    }

    const template = await this.templateRepo.findById(templateId);
    if (!template) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${templateId} was not found.`),
      );
    }

    const recorded = template.recordSampleVerification(placement, request, verifiedBy);
    if (!recorded.ok) return recorded;

    await this.sampleVerificationRepo.save(recorded.value, {
      idempotencyKey: cleanIdem,
      requestHash,
    });
    await this.templateRepo.save(template);

    const templateDto = template.toDto();
    const sampleVerifiedEvent: ProductTemplateSampleVerified = {
      eventId: globalThis.crypto.randomUUID(),
      occurredAt: recorded.value.verifiedAt,
      productTemplateId: templateDto.id,
      placement,
      sampleVerificationId: recorded.value.id,
      measuredWidthInches: recorded.value.measuredWidthInches,
      measuredHeightInches: recorded.value.measuredHeightInches,
      publishingEligibility: templateDto.publishingEligibility ?? 'LIVE_READY',
      sampleOrderRef: recorded.value.sampleOrderRef ?? null,
      verifiedBy: recorded.value.verifiedBy,
    };

    return ok({
      response: { template: templateDto, verification: recorded.value },
      replayed: false,
      sampleVerifiedEvent,
    });
  }
}

export class ListSampleVerificationsUseCase {
  public constructor(
    private readonly templateRepo: ProductTemplateRepository,
    private readonly sampleVerificationRepo: SampleVerificationRepository,
  ) {}

  public async execute(templateId: string): Promise<Result<SampleVerificationsListResponseDto>> {
    const template = await this.templateRepo.findById(templateId);
    if (!template) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${templateId} was not found.`),
      );
    }
    const items = await this.sampleVerificationRepo.listByTemplateId(templateId);
    return ok({ items });
  }
}

export class RecordAdminSpecOverrideUseCase {
  public constructor(private readonly templateRepo: ProductTemplateRepository) {}

  public async execute(
    templateId: string,
    reason: string,
    approvedBy: string,
  ): Promise<Result<CilqeProductTemplateDto>> {
    const template = await this.templateRepo.findById(templateId);
    if (!template) {
      return err(
        new DomainError('TEMPLATE_NOT_FOUND', `Product template ${templateId} was not found.`),
      );
    }
    const updated = template.recordAdminSpecOverride(reason, approvedBy);
    if (!updated.ok) return updated;
    await this.templateRepo.save(template);
    return ok(template.toDto());
  }
}

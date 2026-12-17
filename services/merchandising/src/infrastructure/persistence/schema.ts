import type {
  AdminSpecOverrideDto,
  BlankCategory,
  BundlePricingConfigDto,
  CilqeProductTemplateStatus,
  OfferCreativeBindingDto,
  OfferPricingConfigDto,
  OfferStatus,
  OfferVariantSnapshotDto,
  PrintPlacement,
  ProductSizeGuideDto,
  ProductTemplateDetailsDto,
  ProductTemplatePrintZoneDto,
  ProviderId,
  PublishingEligibility,
  TemplateVariantSnapshotDto,
} from '@cilqe/generated-types';
import {
  doublePrecision,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const merchandisingSchema = pgSchema('merchandising');

export const productOffersTable = merchandisingSchema.table('product_offers', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  status: text('status').$type<OfferStatus>().notNull().default('DRAFT'),
  provider: text('provider').$type<ProviderId>().notNull(),
  catalogUid: text('catalog_uid').notNull(),
  externalFamilyKey: text('external_family_key').notNull(),
  country: text('country').notNull(),
  currency: text('currency').notNull(),
  familyName: text('family_name').notNull(),
  brand: text('brand'),
  printPlacementLabel: text('print_placement_label'),
  fabricSummary: text('fabric_summary'),
  familyAttributes: jsonb('family_attributes').$type<Record<string, string>>().notNull(),
  variantAxes: jsonb('variant_axes').$type<string[]>().notNull(),
  variants: jsonb('variants')
    .$type<[OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]]>()
    .notNull(),
  pricing: jsonb('pricing').$type<OfferPricingConfigDto | null>(),
  creativeBinding: jsonb('creative_binding').$type<OfferCreativeBindingDto | null>(),
  productTemplateId: text('product_template_id'),
  publishingEligibility: text('publishing_eligibility')
    .$type<PublishingEligibility>()
    .notNull()
    .default('LIVE_READY'),
  unverifiedPrintSpecWarnings: jsonb('unverified_print_spec_warnings')
    .$type<string[]>()
    .notNull()
    .default([]),
  adminSpecOverride: jsonb('admin_spec_override').$type<AdminSpecOverrideDto | null>(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
});

export const productBundlesTable = merchandisingSchema.table('product_bundles', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  status: text('status').$type<OfferStatus>().notNull().default('DRAFT'),
  country: text('country').notNull(),
  currency: text('currency').notNull(),
  pricing: jsonb('pricing').$type<BundlePricingConfigDto | null>(),
  publishingEligibility: text('publishing_eligibility')
    .$type<PublishingEligibility>()
    .notNull()
    .default('LIVE_READY'),
  unverifiedPrintSpecWarnings: jsonb('unverified_print_spec_warnings')
    .$type<string[]>()
    .notNull()
    .default([]),
  adminSpecOverride: jsonb('admin_spec_override').$type<AdminSpecOverrideDto | null>(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
});

export const productBundleItemsTable = merchandisingSchema.table(
  'product_bundle_items',
  {
    id: text('id').primaryKey(),
    bundleId: text('bundle_id')
      .notNull()
      .references(() => productBundlesTable.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    label: text('label').notNull(),
    quantity: integer('quantity').notNull(),
    provider: text('provider').$type<ProviderId>().notNull(),
    catalogUid: text('catalog_uid').notNull(),
    externalFamilyKey: text('external_family_key').notNull(),
    familyName: text('family_name').notNull(),
    brand: text('brand'),
    printPlacementLabel: text('print_placement_label'),
    fabricSummary: text('fabric_summary'),
    familyAttributes: jsonb('family_attributes').$type<Record<string, string>>().notNull(),
    variantAxes: jsonb('variant_axes').$type<string[]>().notNull(),
    variants: jsonb('variants')
      .$type<[OfferVariantSnapshotDto, ...OfferVariantSnapshotDto[]]>()
      .notNull(),
    creativeBinding: jsonb('creative_binding').$type<OfferCreativeBindingDto | null>(),
    productTemplateId: text('product_template_id'),
    publishingEligibility: text('publishing_eligibility')
      .$type<PublishingEligibility>()
      .notNull()
      .default('LIVE_READY'),
    unverifiedPrintSpecWarnings: jsonb('unverified_print_spec_warnings')
      .$type<string[]>()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [index('product_bundle_items_bundle_pos_idx').on(t.bundleId, t.position)],
);

export const productTemplatesTable = merchandisingSchema.table(
  'product_templates',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    slug: text('slug'),
    status: text('status').$type<CilqeProductTemplateStatus>().notNull().default('DRAFT'),
    wizardStep: integer('wizard_step').notNull().default(1),
    category: text('category').$type<BlankCategory>().notNull().default('uncategorized'),
    provider: text('provider').$type<ProviderId>().notNull(),
    catalogUid: text('catalog_uid').notNull(),
    externalFamilyKey: text('external_family_key').notNull(),
    familyName: text('family_name').notNull(),
    brand: text('brand'),
    printPlacementLabel: text('print_placement_label'),
    fabricSummary: text('fabric_summary'),
    familyAttributes: jsonb('family_attributes').$type<Record<string, string>>().notNull(),
    variantAxes: jsonb('variant_axes').$type<string[]>().notNull(),
    variants: jsonb('variants').$type<TemplateVariantSnapshotDto[]>().notNull(),
    details: jsonb('details').$type<ProductTemplateDetailsDto>().notNull(),
    sizeGuide: jsonb('size_guide').$type<ProductSizeGuideDto>().notNull(),
    printZones: jsonb('print_zones').$type<ProductTemplatePrintZoneDto[]>().notNull(),
    studioBlankBaseIds: jsonb('studio_blank_base_ids').$type<string[]>().notNull(),
    publishingEligibility: text('publishing_eligibility')
      .$type<PublishingEligibility>()
      .notNull()
      .default('LIVE_READY'),
    unverifiedPrintSpecWarnings: jsonb('unverified_print_spec_warnings')
      .$type<string[]>()
      .notNull()
      .default([]),
    adminSpecOverride: jsonb('admin_spec_override').$type<AdminSpecOverrideDto | null>(),
    idempotencyKey: text('idempotency_key'),
    requestHash: text('request_hash'),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [uniqueIndex('product_templates_idempotency_uidx').on(t.idempotencyKey)],
);

export const templateSampleVerificationsTable = merchandisingSchema.table(
  'template_sample_verifications',
  {
    id: text('id').primaryKey(),
    productTemplateId: text('product_template_id')
      .notNull()
      .references(() => productTemplatesTable.id, { onDelete: 'cascade' }),
    placement: text('placement').$type<PrintPlacement>().notNull(),
    sampleOrderRef: text('sample_order_ref'),
    measuredWidthInches: doublePrecision('measured_width_inches').notNull(),
    measuredHeightInches: doublePrecision('measured_height_inches').notNull(),
    topOffsetInches: doublePrecision('top_offset_inches'),
    horizontalDriftMm: doublePrecision('horizontal_drift_mm'),
    bleedObservedMm: doublePrecision('bleed_observed_mm'),
    samplePhotoReferenceId: text('sample_photo_reference_id'),
    notes: text('notes'),
    idempotencyKey: text('idempotency_key'),
    requestHash: text('request_hash'),
    verifiedBy: text('verified_by').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('template_sample_verifications_idempotency_uidx').on(t.idempotencyKey),
    index('template_sample_verifications_template_idx').on(t.productTemplateId, t.verifiedAt),
  ],
);

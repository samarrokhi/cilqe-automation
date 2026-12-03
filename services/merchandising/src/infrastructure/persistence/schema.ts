import type {
  BundlePricingConfigDto,
  OfferCreativeBindingDto,
  OfferPricingConfigDto,
  OfferStatus,
  OfferVariantSnapshotDto,
  ProviderId,
} from '@cilqe/generated-types';
import {
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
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
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [index('product_bundle_items_bundle_pos_idx').on(t.bundleId, t.position)],
);

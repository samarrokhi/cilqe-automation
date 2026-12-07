import type {
  ArtworkPreflightCheckDto,
  BlankAssetPackKeysDto,
  BlankCategory,
  BlankGeometryCalibrationDto,
  BlankTintMode,
  CreateMockupRenderJobRequest,
  MockupKind,
  MockupRenderItemResultDto,
  MockupRenderJobStatus,
  MockupRenderTargetType,
  MockupScenePreset,
  PrintSpecExtractedAreaDto,
  PrintSpecParseConfidence,
  StudioPrintZoneDto,
  TextilePattern,
} from '@cilqe/generated-types';
import {
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const creativeSchema = pgSchema('creative');

export const artworkPackagesTable = creativeSchema.table(
  'artwork_packages',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    contentHash: text('content_hash').notNull(),
    storageKey: text('storage_key').notNull(),
    thumbnailKey: text('thumbnail_key').notNull(),
    mimeType: text('mime_type').$type<'image/png' | 'image/jpeg' | 'image/webp'>().notNull(),
    widthPx: integer('width_px').notNull(),
    heightPx: integer('height_px').notNull(),
    hasAlpha: integer('has_alpha').notNull(),
    opaqueBackgroundWarning: integer('opaque_background_warning'),
    colorSpace: text('color_space').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    compatibleProfileIds: jsonb('compatible_profile_ids').$type<string[]>().notNull(),
    preflightChecks: jsonb('preflight_checks').$type<ArtworkPreflightCheckDto[]>().notNull(),
    idempotencyKey: text('idempotency_key'),
    requestHash: text('request_hash'),
    uploadedBy: text('uploaded_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [uniqueIndex('artwork_packages_idempotency_uidx').on(t.idempotencyKey)],
);

export const mockupRenderJobsTable = creativeSchema.table(
  'mockup_render_jobs',
  {
    jobId: text('job_id').primaryKey(),
    workflowId: text('workflow_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    targetType: text('target_type').$type<MockupRenderTargetType>().notNull(),
    targetId: text('target_id').notNull(),
    status: text('status').$type<MockupRenderJobStatus>().notNull(),
    requestedBy: text('requested_by').notNull(),
    payload: jsonb('payload').$type<CreateMockupRenderJobRequest>().notNull(),
    items: jsonb('items').$type<MockupRenderItemResultDto[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [uniqueIndex('mockup_render_jobs_idempotency_uidx').on(t.idempotencyKey)],
);

export const mockupAssetsTable = creativeSchema.table('mockup_assets', {
  id: text('id').primaryKey(),
  jobId: text('job_id')
    .notNull()
    .references(() => mockupRenderJobsTable.jobId, { onDelete: 'cascade' }),
  kind: text('kind').$type<MockupKind>().notNull(),
  scenePreset: text('scene_preset').$type<MockupScenePreset | null>(),
  colorHex: text('color_hex').notNull(),
  view: text('view').notNull(),
  contentHash: text('content_hash').notNull(),
  storageKey: text('storage_key').notNull(),
  mimeType: text('mime_type').$type<'image/webp' | 'image/png' | 'image/jpeg'>().notNull(),
  widthPx: integer('width_px').notNull(),
  heightPx: integer('height_px').notNull(),
  offerId: text('offer_id'),
  bundleItemId: text('bundle_item_id'),
  artworkPackageId: text('artwork_package_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
});

export const studioBlankBasesTable = creativeSchema.table(
  'studio_blank_bases',
  {
    id: text('id').primaryKey(),
    blankFamilyKey: text('blank_family_key'),
    category: text('category').$type<BlankCategory>().notNull(),
    view: text('view').notNull(),
    title: text('title').notNull(),
    textilePattern: text('textile_pattern').$type<TextilePattern>().notNull(),
    colorSlug: text('color_slug'),
    tintMode: text('tint_mode').$type<BlankTintMode>().notNull(),
    contentHash: text('content_hash').notNull(),
    assetPackKeys: jsonb('asset_pack_keys').$type<BlankAssetPackKeysDto>().notNull(),
    geometryCalibration: jsonb('geometry_calibration').$type<BlankGeometryCalibrationDto>().notNull(),
    printZone: jsonb('print_zone').$type<StudioPrintZoneDto>().notNull(),
    outputSizePx: integer('output_size_px').notNull(),
    calibrationVersion: integer('calibration_version').notNull().default(1),
    isActive: integer('is_active').notNull().default(1),
    idempotencyKey: text('idempotency_key'),
    requestHash: text('request_hash'),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('studio_blank_bases_idempotency_uidx').on(t.idempotencyKey),
    index('studio_blank_bases_lookup_idx').on(
      t.blankFamilyKey,
      t.view,
      t.textilePattern,
      t.colorSlug,
    ),
  ],
);

export const printSpecDocumentsTable = creativeSchema.table(
  'print_spec_documents',
  {
    id: text('id').primaryKey(),
    contentHash: text('content_hash').notNull(),
    sourceFilename: text('source_filename').notNull(),
    sourceMimeType: text('source_mime_type').notNull(),
    pageCount: integer('page_count').notNull().default(1),
    sourceStorageKey: text('source_storage_key').notNull(),
    previewStorageKey: text('preview_storage_key').notNull(),
    detectedAreas: jsonb('detected_areas').$type<PrintSpecExtractedAreaDto[]>().notNull(),
    confidence: text('confidence').$type<PrintSpecParseConfidence>().notNull(),
    parserNotes: jsonb('parser_notes').$type<string[]>().notNull(),
    idempotencyKey: text('idempotency_key'),
    requestHash: text('request_hash'),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [uniqueIndex('print_spec_documents_idempotency_uidx').on(t.idempotencyKey)],
);

export const productReferencePhotosTable = creativeSchema.table(
  'product_reference_photos',
  {
    id: text('id').primaryKey(),
    blankFamilyKey: text('blank_family_key').notNull(),
    category: text('category').$type<BlankCategory>().notNull(),
    view: text('view').notNull(),
    label: text('label').notNull(),
    notes: text('notes'),
    contentHash: text('content_hash').notNull(),
    storageKey: text('storage_key').notNull(),
    mimeType: text('mime_type').$type<'image/png' | 'image/jpeg' | 'image/webp'>().notNull(),
    widthPx: integer('width_px').notNull(),
    heightPx: integer('height_px').notNull(),
    idempotencyKey: text('idempotency_key'),
    requestHash: text('request_hash'),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('product_reference_photos_idempotency_uidx').on(t.idempotencyKey),
    index('product_reference_photos_family_view_idx').on(t.blankFamilyKey, t.view),
  ],
);

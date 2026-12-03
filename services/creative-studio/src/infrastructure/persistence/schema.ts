import type {
  ArtworkPreflightCheckDto,
  CreateMockupRenderJobRequest,
  MockupKind,
  MockupRenderItemResultDto,
  MockupRenderJobStatus,
  MockupRenderTargetType,
  MockupScenePreset,
} from '@cilqe/generated-types';
import {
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

/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export interface ArtworkPackageValidated {
  eventId: string;
  occurredAt: string;
  artworkPackageId: string;
  contentHash: string;
  compatibleProfileIds: string[];
  uploadedBy: string;
}

export interface StudioBlankBaseCalibrated {
  eventId: string;
  occurredAt: string;
  studioBlankBaseId: string;
  blankFamilyKey: string | null;
  category: string;
  view: string;
  textilePattern: "SOLID" | "HEATHER" | "GARMENT_DYED" | "PATTERNED" | "RIGID";
  tintMode: "NONE" | "RECOLOR" | "SVG";
  calibrationVersion: number;
  actorId: string;
}

export interface MockupJobCompleted {
  eventId: string;
  occurredAt: string;
  jobId: string;
  targetType: "OFFER" | "BUNDLE_ITEM";
  targetId: string;
  status: "COMPLETED" | "PARTIAL_SUCCESS" | "FAILED";
  createdCount: number;
  failedCount: number;
  idempotencyKey: string;
}

export interface OfferReadyForReview {
  eventId: string;
  occurredAt: string;
  offerId: string;
  country: string;
  currency: string;
  minMarginBps: number;
  primaryMockupAssetId: string;
}

export interface BundleReadyForReview {
  eventId: string;
  occurredAt: string;
  bundleId: string;
  country: string;
  currency: string;
  worstCaseGrossMarginBps: number;
  itemCount: number;
}

export interface ProductDraftStaged {
  eventId: string;
  occurredAt: string;
  reviewId: string;
  version: number;
  draftId: string;
  contentHash: string;
}

export interface ReviewDecisionRecorded {
  eventId: string;
  occurredAt: string;
  reviewId: string;
  version: number;
  decision: "APPROVE" | "REJECT" | "REQUEST_CHANGES";
  reviewerId: string;
  notes?: string;
}

export interface OperatorUserCreated {
  eventId: string;
  occurredAt: string;
  userId: string;
  email: string;
  roles: ("admin" | "operator" | "viewer")[];
  actorId: string;
}

export interface OperatorRoleUpdated {
  eventId: string;
  occurredAt: string;
  userId: string;
  roles: ("admin" | "operator" | "viewer")[];
  isActive: boolean;
  actorId: string;
}

export interface OperatorSessionRevoked {
  eventId: string;
  occurredAt: string;
  userId: string;
  revokedCount: number;
  reason: string;
  actorId: string;
}

export interface CilqeProductTemplatePublished {
  eventId: string;
  occurredAt: string;
  templateId: string;
  title: string;
  provider: string;
  catalogUid: string;
  externalFamilyKey: string;
  variantCount: number;
  printZoneCount: number;
}

export interface ProductTemplateSampleVerified {
  eventId: string;
  occurredAt: string;
  productTemplateId: string;
  placement: "default" | "back" | "sleeve_left" | "sleeve_right" | "neck_outer" | "neck_inner";
  sampleVerificationId: string;
  measuredWidthInches: number;
  measuredHeightInches: number;
  publishingEligibility: "LIVE_READY" | "SAMPLE_ONLY" | "BLOCKED";
  sampleOrderRef?: string | null;
  verifiedBy: string;
}

export interface ShopifyProductPublished {
  eventId: string;
  occurredAt: string;
  receiptId: string;
  providerMode: "mock" | "sandbox" | "live";
  dryRun: boolean;
  shopifyStoreDomain: string;
  shopifyProductId: string;
  targetStatus: "DRAFT" | "ACTIVE";
  offerId: string;
  productDraftId: string;
  reviewId: string;
  reviewVersion: number;
  contentHash: string;
  variantCount: number;
  idempotencyKey: string;
}

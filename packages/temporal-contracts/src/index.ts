export const TASK_QUEUES = {
  CREATIVE_RENDERING: 'cilqe-creative-rendering',
  CREATIVE_ACTIVITIES: 'cilqe-creative-activities',
  PRODUCT_CREATION: 'cilqe-product-creation',
  CAMPAIGN_LAUNCH: 'cilqe-campaign-launch',
} as const;

export const SIGNALS = {} as const;

export const QUERIES = {
  GET_MOCKUP_JOB_STATUS: 'getMockupJobStatus',
} as const;

export type MockupRenderTargetType = 'OFFER' | 'BUNDLE_ITEM';
export type MockupRenderKind = 'STUDIO_2D' | 'AI_LIFESTYLE';
export type TextilePattern = 'SOLID' | 'HEATHER' | 'GARMENT_DYED' | 'PATTERNED' | 'RIGID';
export type PatternSubtype = 'CONTRAST_TRIM' | 'ALLOVER_REPEAT' | 'ORGANIC_DYE';
export type ContrastAccentZone = 'sleeves' | 'collar_cuffs' | 'hood_pocket' | 'panels';

export interface ColorwayContrastSpec {
  readonly bodyHex: string;
  readonly accentHex: string;
  readonly accentZone: ContrastAccentZone;
}
export type PrintSpecProvenance =
  | 'SUPPLIER_GUIDE'
  | 'SAMPLE_VERIFIED'
  | 'MANUFACTURER_SKU_INHERITED'
  | 'DYNAMIC_DIMENSIONS'
  | 'VISUAL_CALIBRATED'
  | 'MANUAL_ESTIMATE'
  | 'CATEGORY_FALLBACK';

export type PrintAnchorMode = 'TOP_CENTER' | 'CENTER' | 'BOTTOM_CENTER' | 'FULL_WRAP';

export type PrintExclusionZoneKind =
  | 'COLLAR'
  | 'POCKET'
  | 'SEAM'
  | 'HANDLE'
  | 'CAMERA_CUTOUT'
  | 'RIM'
  | 'CUSTOM';

export interface NormalizedPrintRegion {
  readonly xNorm: number;
  readonly yNorm: number;
  readonly widthNorm: number;
  readonly heightNorm: number;
  readonly rotationDeg?: number | undefined;
  readonly anchorMode: PrintAnchorMode;
}

export interface PrintExclusionZone {
  readonly kind: PrintExclusionZoneKind;
  readonly label?: string | null | undefined;
  readonly xNorm: number;
  readonly yNorm: number;
  readonly widthNorm: number;
  readonly heightNorm: number;
}

export interface PrintZoneVisualCalibration {
  readonly referencePhotoId: string;
  readonly region: NormalizedPrintRegion;
  readonly exclusionZones?: readonly PrintExclusionZone[] | undefined;
  readonly updatedAt: string;
}

export type MockupRenderJobStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'PARTIAL_SUCCESS'
  | 'FAILED';

export interface MockupRenderColorInput {
  readonly colorHex: string;
  readonly label?: string;
  readonly colorName?: string;
  readonly colorSlug?: string;
  readonly textilePattern?: TextilePattern;
  readonly patternSubtype?: PatternSubtype;
  readonly contrastSpec?: ColorwayContrastSpec;
}

export interface MockupRenderWorkflowInput {
  readonly jobId: string;
  readonly targetType: MockupRenderTargetType;
  readonly targetId: string;
  readonly category:
    | 'mug'
    | 't-shirt'
    | 'hoodie'
    | 'poster'
    | 'tote'
    | 'phone-case'
    | 'pillow'
    | 'uncategorized';
  readonly blankFamilyKey?: string;
  readonly artworkPackageId: string;
  readonly printProfileId: string;
  readonly placement:
    | 'default'
    | 'back'
    | 'sleeve_left'
    | 'sleeve_right'
    | 'neck_outer'
    | 'neck_inner';
  readonly colors: readonly MockupRenderColorInput[];
  readonly views: readonly string[];
  readonly xOffsetPx: number;
  readonly yOffsetPx: number;
  readonly scale: number;
  readonly aiScenePresets: readonly (
    | 'minimal-studio-model'
    | 'cafe-tabletop'
    | 'gallery-wall-frame'
    | 'urban-streetwear'
  )[];
  readonly aiHeroColors?: readonly string[];
  readonly referencePhotoIds?: readonly string[];
  readonly printSpecIds?: readonly string[];
  readonly placementNotes?: string;
  readonly widthInches?: number;
  readonly heightInches?: number;
  readonly useGuidedAi?: boolean;
  readonly specProvenance?: PrintSpecProvenance;
  readonly visualCalibration?: PrintZoneVisualCalibration | null;
  readonly requestedBy: string;
}

export interface MockupRenderItemOutcome {
  readonly kind: MockupRenderKind;
  readonly colorHex: string;
  readonly view: string;
  readonly scenePreset:
    | 'minimal-studio-model'
    | 'cafe-tabletop'
    | 'gallery-wall-frame'
    | 'urban-streetwear'
    | null;
  readonly outcome: 'CREATED' | 'FAILED';
  readonly mockupAssetId: string | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
}

export interface MockupRenderJobProgress {
  readonly jobId: string;
  readonly status: MockupRenderJobStatus;
  readonly items: readonly MockupRenderItemOutcome[];
}

export interface CreativeStudioActivities {
  renderStudioComposite(input: {
    jobId: string;
    targetType: MockupRenderTargetType;
    targetId: string;
    category: MockupRenderWorkflowInput['category'];
    blankFamilyKey?: string;
    artworkPackageId: string;
    printProfileId: string;
    placement: MockupRenderWorkflowInput['placement'];
    colorHex: string;
    colorName?: string;
    colorSlug?: string;
    textilePattern?: TextilePattern;
    patternSubtype?: PatternSubtype;
    contrastSpec?: ColorwayContrastSpec;
    view: string;
    xOffsetPx: number;
    yOffsetPx: number;
    scale: number;
    referencePhotoIds?: readonly string[];
    printSpecIds?: readonly string[];
    placementNotes?: string;
    widthInches?: number;
    heightInches?: number;
    useGuidedAi?: boolean;
    specProvenance?: PrintSpecProvenance;
    visualCalibration?: PrintZoneVisualCalibration | null;
  }): Promise<{ mockupAssetId: string }>;

  generateAiLifestyleScene(input: {
    jobId: string;
    targetType: MockupRenderTargetType;
    targetId: string;
    category: MockupRenderWorkflowInput['category'];
    blankFamilyKey?: string;
    artworkPackageId: string;
    referenceMockupAssetId: string;
    colorHex: string;
    colorName?: string;
    colorSlug?: string;
    textilePattern?: TextilePattern;
    patternSubtype?: PatternSubtype;
    contrastSpec?: ColorwayContrastSpec;
    view: string;
    scenePreset:
      | 'minimal-studio-model'
      | 'cafe-tabletop'
      | 'gallery-wall-frame'
      | 'urban-streetwear';
    referencePhotoIds?: readonly string[];
    printSpecIds?: readonly string[];
    placementNotes?: string;
    widthInches?: number;
    heightInches?: number;
    specProvenance?: PrintSpecProvenance;
    visualCalibration?: PrintZoneVisualCalibration | null;
  }): Promise<{ mockupAssetId: string }>;

  recordMockupJobState(input: {
    jobId: string;
    status: MockupRenderJobStatus;
    items: readonly MockupRenderItemOutcome[];
  }): Promise<void>;
}

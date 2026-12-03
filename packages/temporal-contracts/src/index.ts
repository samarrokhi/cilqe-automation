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
export type MockupRenderJobStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'PARTIAL_SUCCESS'
  | 'FAILED';

export interface MockupRenderColorInput {
  readonly colorHex: string;
  readonly label?: string;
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
    artworkPackageId: string;
    printProfileId: string;
    placement: MockupRenderWorkflowInput['placement'];
    colorHex: string;
    view: string;
    xOffsetPx: number;
    yOffsetPx: number;
    scale: number;
  }): Promise<{ mockupAssetId: string }>;

  generateAiLifestyleScene(input: {
    jobId: string;
    targetType: MockupRenderTargetType;
    targetId: string;
    category: MockupRenderWorkflowInput['category'];
    artworkPackageId: string;
    referenceMockupAssetId: string;
    colorHex: string;
    view: string;
    scenePreset:
      | 'minimal-studio-model'
      | 'cafe-tabletop'
      | 'gallery-wall-frame'
      | 'urban-streetwear';
  }): Promise<{ mockupAssetId: string }>;

  recordMockupJobState(input: {
    jobId: string;
    status: MockupRenderJobStatus;
    items: readonly MockupRenderItemOutcome[];
  }): Promise<void>;
}

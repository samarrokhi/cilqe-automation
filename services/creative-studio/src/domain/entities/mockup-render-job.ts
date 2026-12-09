import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  CreateMockupRenderJobRequest,
  MockupRenderItemResultDto,
  MockupRenderJobDto,
  MockupRenderJobStatus,
} from '@cilqe/generated-types';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export interface CreateMockupRenderJobInput {
  readonly jobId: string;
  readonly workflowId: string;
  readonly idempotencyKey: string;
  readonly request: CreateMockupRenderJobRequest;
  readonly requestedBy: string;
}

export function validateMockupPlacementBounds(input: {
  xOffsetPx: number;
  yOffsetPx: number;
  scale: number;
}): Result<void> {
  if (!Number.isInteger(input.xOffsetPx) || Math.abs(input.xOffsetPx) > 500) {
    return err(
      new DomainError(
        'INVALID_PLACEMENT_OFFSET',
        'xOffsetPx must be an integer between -500 and 500.',
      ),
    );
  }
  if (!Number.isInteger(input.yOffsetPx) || Math.abs(input.yOffsetPx) > 500) {
    return err(
      new DomainError(
        'INVALID_PLACEMENT_OFFSET',
        'yOffsetPx must be an integer between -500 and 500.',
      ),
    );
  }
  if (!Number.isFinite(input.scale) || input.scale < 0.25 || input.scale > 2.0) {
    return err(
      new DomainError('INVALID_PLACEMENT_SCALE', 'scale must be between 0.25 and 2.0.'),
    );
  }
  return ok(undefined);
}

export function deriveMockupJobStatus(
  items: readonly MockupRenderItemResultDto[],
): MockupRenderJobStatus {
  if (items.length === 0) return 'FAILED';
  const created = items.filter((i) => i.outcome === 'CREATED').length;
  const failed = items.filter((i) => i.outcome === 'FAILED').length;
  if (created === 0) return 'FAILED';
  if (failed > 0) return 'PARTIAL_SUCCESS';
  return 'COMPLETED';
}

export class MockupRenderJob {
  private constructor(private props: MockupRenderJobDto) {}

  public get jobId(): string {
    return this.props.jobId;
  }

  public static createPending(input: CreateMockupRenderJobInput): Result<MockupRenderJob> {
    const req = input.request;
    const colors: readonly CreateMockupRenderJobRequest['colors'][number][] = req.colors;
    if (colors.length === 0 || colors.length > 36) {
      return err(
        new DomainError('INVALID_COLOR_COUNT', 'colors must contain between 1 and 36 entries.'),
      );
    }

    for (const c of colors) {
      if (!HEX_COLOR_RE.test(c.colorHex)) {
        return err(
          new DomainError(
            'INVALID_COLOR_HEX',
            `Invalid colorHex "${c.colorHex}". Expected #RRGGBB.`,
          ),
        );
      }
    }

    const aiScenes = req.aiScenePresets ?? [];
    if (aiScenes.length > 4) {
      return err(
        new DomainError(
          'AI_SCENE_LIMIT_EXCEEDED',
          'At most 4 AI lifestyle scene presets are allowed per render job.',
        ),
      );
    }

    const bounds = validateMockupPlacementBounds({
      xOffsetPx: req.xOffsetPx ?? 0,
      yOffsetPx: req.yOffsetPx ?? 0,
      scale: req.scale ?? 1.0,
    });
    if (!bounds.ok) return bounds;

    const now = new Date().toISOString();
    return ok(
      new MockupRenderJob({
        jobId: input.jobId,
        workflowId: input.workflowId,
        idempotencyKey: input.idempotencyKey,
        targetType: req.targetType,
        targetId: req.targetId.trim(),
        status: 'PENDING',
        requestedBy: input.requestedBy.trim() || 'unknown',
        items: [],
        createdAt: now,
        updatedAt: now,
      }),
    );
  }

  public static rehydrate(dto: MockupRenderJobDto): MockupRenderJob {
    return new MockupRenderJob({
      ...dto,
      items: dto.items.map((item) => ({ ...item })),
    });
  }

  public applyResult(
    status: MockupRenderJobStatus,
    items: readonly MockupRenderItemResultDto[],
  ): void {
    this.props = {
      ...this.props,
      status,
      items: items.map((item) => ({ ...item })),
      updatedAt: new Date().toISOString(),
    };
  }

  public toDto(): MockupRenderJobDto {
    return structuredClone(this.props);
  }
}

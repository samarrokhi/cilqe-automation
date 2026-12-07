import type {
  BlankFamilyReadinessRequest,
  BlankFamilyReadinessResponseDto,
} from '@cilqe/generated-types';
import { evaluateBlankFamilyReadiness } from '../../domain/entities/studio-blank-base.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

export class GetStudioBlankReadinessUseCase {
  public constructor(private readonly repository: StudioBlankBaseRepository) {}

  public async execute(
    request: BlankFamilyReadinessRequest,
  ): Promise<BlankFamilyReadinessResponseDto> {
    const calibratedBases = await this.repository.list({ activeOnly: true });
    return {
      items: evaluateBlankFamilyReadiness(request.families, calibratedBases),
    };
  }
}

import type { PrintProfileDto, ResolvePrintProfilesRequest } from '@cilqe/generated-types';
import { resolveDynamicPrintProfiles } from '../../domain/entities/print-profile.js';

export class ResolvePrintProfilesUseCase {
  public execute(request: ResolvePrintProfilesRequest): PrintProfileDto[] {
    return resolveDynamicPrintProfiles(request);
  }
}

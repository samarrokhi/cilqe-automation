import type { BlankCategory, StudioBlankBaseDto } from '@cilqe/generated-types';
import { listStudioBlankBases } from '../../domain/entities/studio-blank-base.js';

export class ListStudioBasesUseCase {
  public execute(category?: BlankCategory): StudioBlankBaseDto[] {
    return listStudioBlankBases(category);
  }
}

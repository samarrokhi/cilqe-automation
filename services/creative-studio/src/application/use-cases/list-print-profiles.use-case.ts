import type { BlankCategory, PrintProfileDto } from '@cilqe/generated-types';
import { listPrintProfiles } from '../../domain/entities/print-profile.js';

export class ListPrintProfilesUseCase {
  public execute(category?: BlankCategory): PrintProfileDto[] {
    return listPrintProfiles(category);
  }
}

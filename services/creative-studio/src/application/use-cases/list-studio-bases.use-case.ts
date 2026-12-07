import type {
  BlankCategory,
  StudioBlankBaseDto,
  TextilePattern,
} from '@cilqe/generated-types';
import { listStudioBlankBases } from '../../domain/entities/studio-blank-base.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

export interface ListStudioBasesQueryInput {
  readonly category?: BlankCategory;
  readonly blankFamilyKey?: string;
  readonly view?: string;
  readonly textilePattern?: TextilePattern;
}

export class ListStudioBasesUseCase {
  public constructor(private readonly repository?: StudioBlankBaseRepository) {}

  public async execute(input: ListStudioBasesQueryInput = {}): Promise<StudioBlankBaseDto[]> {
    const persisted = this.repository
      ? await this.repository.list({
          ...(input.category ? { category: input.category } : {}),
          ...(input.blankFamilyKey ? { blankFamilyKey: input.blankFamilyKey } : {}),
          ...(input.view ? { view: input.view } : {}),
          ...(input.textilePattern ? { textilePattern: input.textilePattern } : {}),
        })
      : [];

    if (input.blankFamilyKey || input.textilePattern) {
      return persisted;
    }

    let svgFallbacks = listStudioBlankBases(input.category);
    if (input.view) {
      const targetView = input.view.trim().toLowerCase();
      svgFallbacks = svgFallbacks.filter((b) => b.view.toLowerCase() === targetView);
    }

    return [...persisted, ...svgFallbacks];
  }
}

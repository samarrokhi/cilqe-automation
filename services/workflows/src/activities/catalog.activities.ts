import type { CatalogActivities } from '@cilqe/temporal-contracts';

export interface CatalogActivityDeps {
  verifyPrintSpecs: (input: {
    templateId: string;
    gelatoProductUid: string;
  }) => Promise<{ ready: boolean; reason?: string }>;
  notifyReviewer: (input: { templateId: string; requestedBy: string }) => Promise<void>;
}

export function createCatalogActivities(deps: CatalogActivityDeps): CatalogActivities {
  return {
    async verifyTemplatePrintSpecs(input) {
      return deps.verifyPrintSpecs(input);
    },
    async notifyHitlReviewRequested(input) {
      await deps.notifyReviewer(input);
    },
  };
}

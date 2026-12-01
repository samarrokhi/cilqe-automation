import type {
  BlankTemplateRevision,
  BlankTemplateStatus,
  BlankTemplate,
  ProviderId,
} from '../entities/blank-template.js';

export interface BlankTemplateFilter {
  readonly provider?: ProviderId;
  readonly status?: BlankTemplateStatus;
}

export interface BlankTemplateRepository {
  findAll(filter?: BlankTemplateFilter): Promise<BlankTemplate[]>;
  findById(id: string): Promise<BlankTemplate | null>;
  findByProviderExternalId(
    provider: ProviderId,
    externalTemplateId: string,
  ): Promise<BlankTemplate | null>;
  saveWithRevision(
    template: BlankTemplate,
    revision: BlankTemplateRevision | null,
  ): Promise<void>;
  listRevisions(templateId: string): Promise<BlankTemplateRevision[]>;
  withTemplateLock<T>(
    provider: ProviderId,
    externalTemplateId: string,
    fn: () => Promise<T>,
  ): Promise<T>;
}

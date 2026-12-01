/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export interface BlankTemplateCreated {
  eventId: string;
  occurredAt: string;
  templateId: string;
  gelatoProductUid: string;
  category: string;
}

export interface ProductDraftStaged {
  eventId: string;
  occurredAt: string;
  reviewId: string;
  version: number;
  draftId: string;
  contentHash: string;
}

export interface ReviewDecisionRecorded {
  eventId: string;
  occurredAt: string;
  reviewId: string;
  version: number;
  decision: "APPROVE" | "REJECT" | "REQUEST_CHANGES";
  reviewerId: string;
  notes?: string;
}

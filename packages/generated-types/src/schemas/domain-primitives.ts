/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export type ProviderMode = "mock" | "sandbox" | "live";

export type ReviewDecision = "APPROVE" | "REJECT" | "REQUEST_CHANGES";

export interface PrintArea {
  name: string;
  widthInches: number;
  heightInches: number;
  minDpi: number;
  xOffsetPx: number;
  yOffsetPx: number;
  bleedMarginPx: number;
  safeMarginPx: number;
}

export interface BlankTemplateDto {
  id: string;
  name: string;
  category: "mug" | "t-shirt" | "hoodie" | "poster" | "tote";
  gelatoProductUid: string;
  /**
   * @minItems 1
   */
  printAreas: [PrintArea, ...PrintArea[]];
  baseCostCents: number;
  currency: string;
  createdAt: string;
}

export interface CreateBlankTemplateRequest {
  name: string;
  category: "mug" | "t-shirt" | "hoodie" | "poster" | "tote";
  gelatoProductUid: string;
  /**
   * @minItems 1
   */
  printAreas: [PrintArea, ...PrintArea[]];
  baseCostCents: number;
  currency: string;
}

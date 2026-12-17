import type {
  CatalogFamilyPrintZonesRequest,
  CatalogFamilyPrintZonesResponseDto,
  CatalogFamilyVariantsRequest,
  CatalogFamilyVariantsResponseDto,
  CatalogSearchRequest,
  CatalogSearchResponseDto,
  CatalogVariantPricesRequest,
  CatalogVariantPricesResponseDto,
  HydrateCatalogFamiliesRequest,
  HydrateCatalogFamiliesResponseDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  ProviderId,
  ResolveSupplierProductRequest,
  ResolveSupplierProductResponseDto,
} from '@cilqe/generated-types';

export class ProviderAdapterError extends Error {
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly statusCode?: number;

  public constructor(
    code: string,
    message: string,
    retryable: boolean,
    statusCode?: number,
  ) {
    super(message);
    this.name = 'ProviderAdapterError';
    this.code = code;
    this.retryable = retryable;
    if (statusCode !== undefined) {
      this.statusCode = statusCode;
    }
  }
}

export interface ProviderCatalogAdapter {
  readonly provider: ProviderId;
  listCatalogs(): Promise<ProviderCatalogSummaryDto[]>;
  getCatalog(catalogUid: string): Promise<ProviderCatalogDetailDto>;
  searchCatalogProducts(
    catalogUid: string,
    query: CatalogSearchRequest,
  ): Promise<CatalogSearchResponseDto>;
  hydrateFamilyPreviews(
    catalogUid: string,
    request: HydrateCatalogFamiliesRequest,
  ): Promise<HydrateCatalogFamiliesResponseDto>;
  getFamilyVariants(
    catalogUid: string,
    request: CatalogFamilyVariantsRequest,
  ): Promise<CatalogFamilyVariantsResponseDto>;
  getFamilyPrintZones(
    catalogUid: string,
    request: CatalogFamilyPrintZonesRequest,
  ): Promise<CatalogFamilyPrintZonesResponseDto>;
  resolveProductByUid(
    request: ResolveSupplierProductRequest,
  ): Promise<ResolveSupplierProductResponseDto>;
  fetchVariantPrices(
    request: CatalogVariantPricesRequest,
  ): Promise<CatalogVariantPricesResponseDto>;
}

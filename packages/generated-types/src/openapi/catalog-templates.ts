/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

export interface paths {
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Service health check */
        get: operations["getHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/catalogs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List available product catalogs from a POD provider */
        get: operations["listProviderCatalogs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/catalogs/{catalogUid}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get filterable attribute definitions for a provider catalog */
        get: operations["getProviderCatalog"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/catalogs/{catalogUid}/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview raw provider products matching attribute filters with faceted hit counts */
        post: operations["searchProviderCatalog"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/catalogs/{catalogUid}/hydrate-families": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Hydrate full variant counts, full color/size ranges, fabric specs, and representative market base prices for catalog family previews */
        post: operations["hydrateProviderCatalogFamilies"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/catalogs/{catalogUid}/family-variants": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Load all active variants for a supplier product family live without database persistence */
        post: operations["getProviderCatalogFamilyVariants"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/catalogs/{catalogUid}/print-zones": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Discover all print zones supported by the supplier for a product blank family */
        post: operations["getProviderCatalogFamilyPrintZones"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/products/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve a supplier product UID and expand its sibling product family live */
        post: operations["resolveProviderProduct"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/providers/{provider}/prices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Fetch live base manufacturing prices for up to 15 product UIDs in a target country and currency */
        post: operations["getProviderVariantPrices"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** @enum {string} */
        ProviderId: "gelato";
        /** @enum {string} */
        BlankCategory: "mug" | "t-shirt" | "hoodie" | "poster" | "tote" | "phone-case" | "pillow" | "uncategorized";
        /** @enum {string} */
        PrintPlacement: "default" | "back" | "sleeve_left" | "sleeve_right" | "neck_outer" | "neck_inner";
        ErrorResponse: {
            code: string;
            message: string;
        };
        /** @enum {string} */
        CatalogVariantStatus: "ACTIVE" | "DEACTIVATED" | "DEPRECATED" | "DISCONTINUED";
        ProviderCatalogSummaryDto: {
            catalogUid: string;
            title: string;
        };
        ProviderCatalogAttributeValueDto: {
            valueUid: string;
            title: string;
        };
        ProviderCatalogAttributeDto: {
            attributeUid: string;
            title: string;
            values: components["schemas"]["ProviderCatalogAttributeValueDto"][];
        };
        ProviderCatalogDetailDto: {
            catalogUid: string;
            title: string;
            attributes: components["schemas"]["ProviderCatalogAttributeDto"][];
        };
        /** @enum {string} */
        CatalogSearchGroupBy: "print_config" | "physical_blank";
        /** @enum {string} */
        CatalogPrintTechnique: "dtg" | "embroidery" | "all";
        /** @enum {string} */
        CatalogSearchSortBy: "default" | "brand_asc" | "most_colors" | "most_variants";
        CatalogPrintConfigOptionDto: {
            familyKey: string;
            printCode: string;
            label: string;
            isEmbroidery: boolean;
            familyAttributes: {
                [key: string]: string;
            };
        };
        CatalogSearchRequest: {
            attributeFilters?: {
                [key: string]: string[];
            };
            groupBy?: components["schemas"]["CatalogSearchGroupBy"];
            printTechnique?: components["schemas"]["CatalogPrintTechnique"];
            search?: string;
            sortBy?: components["schemas"]["CatalogSearchSortBy"];
            limit?: number;
            offset?: number;
        };
        CatalogSearchPreviewItemDto: {
            externalProductUid: string;
            familyKey: string;
            familyTitle: string;
            variantTitle: string;
            attributes: {
                [key: string]: string;
            };
            colorHex: string | null;
            weightGrams: number | null;
            isPrintable: boolean | null;
            productStatus: components["schemas"]["CatalogVariantStatus"];
        };
        CatalogColorOptionDto: {
            name: string;
            hex: string | null;
        };
        CatalogFamilyBasePriceDto: {
            country: string;
            currency: string;
            unitCostCents: number;
        };
        CatalogSearchFamilyPreviewDto: {
            familyKey: string;
            familyTitle: string;
            catalogUid: string;
            inferredCategory: components["schemas"]["BlankCategory"];
            brand: string | null;
            printPlacementLabel: string | null;
            fabricSummary: string | null;
            supplierUrl: string;
            previewImageUrl: string | null;
            familyAttributes: {
                [key: string]: string;
            };
            variantCount: number;
            isExactSummary: boolean;
            colorOptions: components["schemas"]["CatalogColorOptionDto"][];
            sizeOptions: string[];
            colorSwatches: string[];
            sampleProductUids: string[];
            basePrice: components["schemas"]["CatalogFamilyBasePriceDto"] | null;
        };
        HydrateCatalogFamilyItemRequest: {
            familyKey: string;
            familyAttributes: {
                [key: string]: string;
            };
            sampleProductUid: string;
        };
        HydrateCatalogFamiliesRequest: {
            country: string;
            currency: string;
            families: components["schemas"]["HydrateCatalogFamilyItemRequest"][];
        };
        HydratedCatalogFamilySummaryDto: {
            familyKey: string;
            variantCount: number;
            isExactSummary: boolean;
            colorOptions: components["schemas"]["CatalogColorOptionDto"][];
            sizeOptions: string[];
            fabricSummary: string | null;
            basePrice: components["schemas"]["CatalogFamilyBasePriceDto"] | null;
        };
        HydrateCatalogFamiliesResponseDto: {
            catalogUid: string;
            country: string;
            currency: string;
            summaries: components["schemas"]["HydratedCatalogFamilySummaryDto"][];
        };
        CatalogSearchResponseDto: {
            catalogUid: string;
            totalEstimated: number;
            totalFamilies: number | null;
            limit: number;
            offset: number;
            hasMore: boolean;
            families: components["schemas"]["CatalogSearchFamilyPreviewDto"][];
            items: components["schemas"]["CatalogSearchPreviewItemDto"][];
            attributeHits: {
                [key: string]: {
                    [key: string]: number;
                };
            };
        };
        CatalogProductDimensionDto: {
            key: string;
            value: string;
            measureUnit: string;
        };
        CatalogVariantDetailDto: {
            externalProductUid: string;
            status: components["schemas"]["CatalogVariantStatus"];
            title: string;
            options: {
                [key: string]: string;
            };
            colorHex: string | null;
            weightGrams: number | null;
            dimensions: components["schemas"]["CatalogProductDimensionDto"][];
            isPrintable: boolean | null;
            isStockable: boolean | null;
            supportedCountries: string[];
            notSupportedCountries: string[];
        };
        CatalogFamilyVariantsRequest: {
            familyKey: string;
            familyAttributes: {
                [key: string]: string;
            };
        };
        CatalogFamilyVariantsResponseDto: {
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            familyKey: string;
            familyTitle: string;
            inferredCategory: components["schemas"]["BlankCategory"];
            brand: string | null;
            printPlacementLabel: string | null;
            fabricSummary: string | null;
            supplierUrl: string;
            familyAttributes: {
                [key: string]: string;
            };
            variantAxes: string[];
            totalVariants: number;
            variants: components["schemas"]["CatalogVariantDetailDto"][];
            availablePrintConfigs?: components["schemas"]["CatalogPrintConfigOptionDto"][];
        };
        CatalogVariantPriceQuoteDto: {
            externalProductUid: string;
            country: string;
            currency: string;
            unitCostCents: number;
            /** Format: date-time */
            priceFetchedAt: string;
        };
        CatalogVariantPricesRequest: {
            productUids: string[];
            country: string;
            currency: string;
        };
        CatalogVariantPricesResponseDto: {
            provider: components["schemas"]["ProviderId"];
            country: string;
            currency: string;
            quotes: components["schemas"]["CatalogVariantPriceQuoteDto"][];
            missingProductUids: string[];
        };
        SupplierPrintZoneDto: {
            placement: components["schemas"]["PrintPlacement"];
            view: string;
            label: string;
            sourceCodes: string[];
            includedInSelectedFamily: boolean;
            widthInches?: number;
            heightInches?: number;
            minDpi?: number;
        };
        CatalogFamilyPrintZonesRequest: {
            familyKey: string;
            familyAttributes?: {
                [key: string]: string;
            };
            sampleProductUid?: string;
        };
        CatalogFamilyPrintZonesResponseDto: {
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            familyKey: string;
            zones: components["schemas"]["SupplierPrintZoneDto"][];
        };
        ResolveSupplierProductRequest: {
            productUid: string;
            catalogUid?: string;
        };
        ResolveSupplierProductResponseDto: {
            matchedProductUid: string;
            catalogUid: string;
            fallbackSingleVariant: boolean;
            family: components["schemas"]["CatalogFamilyVariantsResponseDto"];
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getHealth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Service is healthy */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        /** @enum {string} */
                        status: "ok";
                        service: string;
                    };
                };
            };
        };
    };
    listProviderCatalogs: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Available catalogs */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["ProviderCatalogSummaryDto"][];
                    };
                };
            };
            /** @description Unsupported provider */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getProviderCatalog: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
                catalogUid: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Catalog metadata and filter attributes */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProviderCatalogDetailDto"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Catalog not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    searchProviderCatalog: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
                catalogUid: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CatalogSearchRequest"];
            };
        };
        responses: {
            /** @description Search preview and attribute hit counts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CatalogSearchResponseDto"];
                };
            };
            /** @description Validation error */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    hydrateProviderCatalogFamilies: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
                catalogUid: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["HydrateCatalogFamiliesRequest"];
            };
        };
        responses: {
            /** @description Hydrated product family summaries */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HydrateCatalogFamiliesResponseDto"];
                };
            };
            /** @description Validation error */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Catalog not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getProviderCatalogFamilyVariants: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
                catalogUid: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CatalogFamilyVariantsRequest"];
            };
        };
        responses: {
            /** @description Full live family metadata and active variant list */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CatalogFamilyVariantsResponseDto"];
                };
            };
            /** @description Validation error */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Catalog or family not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getProviderCatalogFamilyPrintZones: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
                catalogUid: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CatalogFamilyPrintZonesRequest"];
            };
        };
        responses: {
            /** @description Available supplier print zones for the product family */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CatalogFamilyPrintZonesResponseDto"];
                };
            };
            /** @description Validation error */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Catalog or family not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    resolveProviderProduct: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolveSupplierProductRequest"];
            };
        };
        responses: {
            /** @description Resolved supplier product and its family variants */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ResolveSupplierProductResponseDto"];
                };
            };
            /** @description Validation error */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Supplier product not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Upstream provider error */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getProviderVariantPrices: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                provider: components["schemas"]["ProviderId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CatalogVariantPricesRequest"];
            };
        };
        responses: {
            /** @description Variant base price quotes and any missing product UIDs */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CatalogVariantPricesResponseDto"];
                };
            };
            /** @description Validation error */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Upstream provider pricing temporarily unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
}

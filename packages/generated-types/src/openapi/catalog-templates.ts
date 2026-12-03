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
    "/v1/providers/{provider}/ingest-templates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Trigger idempotent on-demand template ingestion from a POD provider */
        post: operations["ingestProviderTemplates"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/ingestion-runs/{runId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get ingestion run status and per-template outcomes */
        get: operations["getIngestionRun"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/blank-templates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List registered blank POD templates */
        get: operations["listBlankTemplates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/blank-templates/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get a single blank POD template by ID */
        get: operations["getBlankTemplate"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update category, placement overrides, or lifecycle status of a blank template */
        patch: operations["updateBlankTemplate"];
        trace?: never;
    };
    "/v1/blank-templates/{id}/revisions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List immutable revision history for a blank template (ordered version DESC) */
        get: operations["listBlankTemplateRevisions"];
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
        BlankTemplateStatus: "DRAFT" | "ACTIVE" | "NEEDS_REVIEW" | "ARCHIVED";
        /** @enum {string} */
        TemplateVariantStatus: "ACTIVE" | "DISCONTINUED";
        /** @enum {string} */
        IngestionRunStatus: "PENDING" | "RUNNING" | "COMPLETED" | "PARTIAL_SUCCESS" | "FAILED";
        /** @enum {string} */
        IngestionItemOutcome: "CREATED" | "UPDATED" | "UNCHANGED" | "FAILED";
        /** @enum {string} */
        RevisionChangeSource: "INGESTION" | "OPERATOR_EDIT" | "STATUS_CHANGE";
        PrintArea: {
            placeholderName: string;
            name: string;
            widthInches: number;
            heightInches: number;
            minDpi: number;
            xOffsetPx: number;
            yOffsetPx: number;
            bleedMarginPx: number;
            safeMarginPx: number;
        };
        MarketPrice: {
            country: string;
            currency: string;
            unitCostCents: number;
        };
        PreviewAsset: {
            sourceUrl: string;
            storageKey: string;
            contentHash: string;
            mimeType: string;
        };
        TemplateVariant: {
            id: string;
            externalVariantId: string;
            externalProductUid: string;
            status: components["schemas"]["TemplateVariantStatus"];
            title: string;
            options: {
                [key: string]: string;
            };
            prices: components["schemas"]["MarketPrice"][];
            printAreas: components["schemas"]["PrintArea"][];
        };
        BlankTemplate: {
            id: string;
            provider: components["schemas"]["ProviderId"];
            externalTemplateId: string;
            version: number;
            contentHash: string;
            name: string;
            category: components["schemas"]["BlankCategory"];
            status: components["schemas"]["BlankTemplateStatus"];
            previewAsset: components["schemas"]["PreviewAsset"] | null;
            variants: components["schemas"]["TemplateVariant"][];
            /** Format: date-time */
            lastSyncedAt: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        BlankTemplateRevision: {
            id: string;
            templateId: string;
            version: number;
            changeSource: components["schemas"]["RevisionChangeSource"];
            actorId: string | null;
            runId: string | null;
            contentHash: string;
            breakingPrintChange: boolean;
            diffSummary: {
                [key: string]: unknown;
            };
            snapshot: components["schemas"]["BlankTemplate"];
            /** Format: date-time */
            createdAt: string;
        };
        IngestTemplatesRequest: {
            templateIds: string[];
            country?: string;
            currency?: string;
            overwritePlacementOverrides?: boolean;
        };
        UpdateBlankTemplateRequest: {
            name?: string;
            category?: components["schemas"]["BlankCategory"];
            status?: components["schemas"]["BlankTemplateStatus"];
            placementOverrides?: {
                [key: string]: unknown;
            }[];
        };
        IngestionItemResultDto: {
            externalTemplateId: string;
            outcome: components["schemas"]["IngestionItemOutcome"];
            templateId?: string | null;
            version?: number | null;
            errorCode?: string | null;
            errorMessage?: string | null;
        };
        IngestionRunDto: {
            runId: string;
            workflowId: string;
            provider: components["schemas"]["ProviderId"];
            idempotencyKey: string;
            requestedBy: string;
            country: string;
            currency: string;
            status: components["schemas"]["IngestionRunStatus"];
            items: components["schemas"]["IngestionItemResultDto"][];
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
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
        CatalogSearchRequest: {
            attributeFilters?: {
                [key: string]: string[];
            };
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
    ingestProviderTemplates: {
        parameters: {
            query?: never;
            header?: {
                "Idempotency-Key"?: string;
            };
            path: {
                provider: components["schemas"]["ProviderId"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IngestTemplatesRequest"];
            };
        };
        responses: {
            /** @description Ingestion run accepted or idempotent replay returned */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IngestionRunDto"];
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
            /** @description Idempotency-Key reused with a different request payload */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getIngestionRun: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                runId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Ingestion run state */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IngestionRunDto"];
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
            /** @description Ingestion run not found */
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
    listBlankTemplates: {
        parameters: {
            query?: {
                provider?: components["schemas"]["ProviderId"];
                status?: components["schemas"]["BlankTemplateStatus"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description List of blank templates */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["BlankTemplate"][];
                    };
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
    getBlankTemplate: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Blank template details */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BlankTemplate"];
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
            /** @description Template not found */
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
    updateBlankTemplate: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateBlankTemplateRequest"];
            };
        };
        responses: {
            /** @description Updated blank template */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BlankTemplate"];
                };
            };
            /** @description Domain or schema validation failure */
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
            /** @description Template not found */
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
    listBlankTemplateRevisions: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Ordered list of template revisions */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["BlankTemplateRevision"][];
                    };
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
            /** @description Template not found */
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

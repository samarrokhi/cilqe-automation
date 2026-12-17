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
    "/v1/offers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List saved Single Product Offers with pagination and market/search filters */
        get: operations["listProductOffers"];
        put?: never;
        /** Create a Single Product Offer snapshot from curated variants and loaded base prices */
        post: operations["createProductOffer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/offers/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get a Single Product Offer by ID */
        get: operations["getProductOffer"];
        put?: never;
        post?: never;
        /** Delete a Single Product Offer */
        delete: operations["deleteProductOffer"];
        options?: never;
        head?: never;
        /** Rename a Single Product Offer or prune selected variants (keeping at least 1 variant) */
        patch: operations["updateProductOffer"];
        trace?: never;
    };
    "/v1/offers/{id}/refresh-prices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apply refreshed base price quotes for the offer's target market */
        post: operations["refreshProductOfferPrices"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/offers/{id}/pricing": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Set uniform or per-variant retail pricing and compute gross margin summary */
        put: operations["updateProductOfferPricing"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/offers/{id}/creative": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Bind validated artwork placements and rendered mockup asset IDs to an offer */
        put: operations["updateProductOfferCreative"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/offers/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Transition offer status between DRAFT and READY_FOR_REVIEW (enforcing margin floor and creative completeness) */
        post: operations["transitionProductOfferStatus"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/bundles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List saved Product Bundles with pagination and market/search filters */
        get: operations["listProductBundles"];
        put?: never;
        /** Create a new market-locked Product Bundle (optionally with an initial item) */
        post: operations["createProductBundle"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/bundles/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get a Product Bundle by ID */
        get: operations["getProductBundle"];
        put?: never;
        post?: never;
        /** Delete a Product Bundle */
        delete: operations["deleteProductBundle"];
        options?: never;
        head?: never;
        /** Rename a Product Bundle */
        patch: operations["updateProductBundle"];
        trace?: never;
    };
    "/v1/bundles/{id}/items": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add a configured product item to an existing matching-market Product Bundle */
        post: operations["addProductBundleItem"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/bundles/{id}/items/{itemId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove a line item from a Product Bundle */
        delete: operations["removeProductBundleItem"];
        options?: never;
        head?: never;
        /** Update a bundle item label, quantity, or selected variants (keeping at least 1 variant) */
        patch: operations["updateProductBundleItem"];
        trace?: never;
    };
    "/v1/bundles/{id}/refresh-prices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apply refreshed base price quotes across all matching items in a Product Bundle */
        post: operations["refreshProductBundlePrices"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/bundles/{id}/pricing": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Set bundle retail pricing and compute worst-case gross margin summary */
        put: operations["updateProductBundlePricing"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/bundles/{id}/items/{itemId}/creative": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Bind validated artwork placements and rendered mockup asset IDs to a bundle line item */
        put: operations["updateProductBundleItemCreative"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/bundles/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Transition bundle status between DRAFT and READY_FOR_REVIEW (enforcing margin floor and per-item creative completeness) */
        post: operations["transitionProductBundleStatus"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/product-templates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Cilqe Product Templates (DRAFT, ACTIVE, ARCHIVED) with pagination and search */
        get: operations["listProductTemplates"];
        put?: never;
        /** Create a market-agnostic Cilqe Product Template (DRAFT by default or ACTIVE if complete) */
        post: operations["createProductTemplate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/product-templates/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get a Cilqe Product Template by ID */
        get: operations["getProductTemplate"];
        put?: never;
        post?: never;
        /** Delete a Cilqe Product Template (admin only) */
        delete: operations["deleteProductTemplate"];
        options?: never;
        head?: never;
        /** Save wizard progress on a Cilqe Product Template or transition status (DRAFT/ACTIVE/ARCHIVED) */
        patch: operations["updateProductTemplate"];
        trace?: never;
    };
    "/v1/product-templates/{id}/create-offer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Stamp a new ProductOffer snapshot for a target market from an ACTIVE Cilqe Product Template */
        post: operations["createOfferFromProductTemplate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/product-templates/{id}/add-to-bundle": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Stamp a ProductBundleItem into an existing or new ProductBundle from an ACTIVE Cilqe Product Template */
        post: operations["addProductTemplateToBundle"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/product-templates/{id}/zones/{placement}/verify-sample": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Record physical sample order measurements for a template print zone and upgrade provenance to SAMPLE_VERIFIED */
        post: operations["verifyProductTemplateZoneSample"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/product-templates/{id}/sample-verifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List immutable physical sample verification records for a Cilqe Product Template */
        get: operations["listProductTemplateSampleVerifications"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/product-templates/{id}/spec-override": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Record an audited admin-only TIER_2_GEOMETRY print-spec override */
        post: operations["recordProductTemplateSpecOverride"];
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
        CatalogProductDimensionDto: {
            key: string;
            value: string;
            measureUnit: string;
        };
        CatalogVariantPriceQuoteDto: {
            externalProductUid: string;
            country: string;
            currency: string;
            unitCostCents: number;
            /** Format: date-time */
            priceFetchedAt: string;
        };
        OfferVariantSnapshotDto: {
            externalProductUid: string;
            title: string;
            options: {
                [key: string]: string;
            };
            colorHex: string | null;
            weightGrams: number | null;
            dimensions: components["schemas"]["CatalogProductDimensionDto"][];
            supportedCountries: string[];
            notSupportedCountries: string[];
            unitCostCents: number;
            currency: string;
            /** Format: date-time */
            priceFetchedAt: string;
        };
        /** @enum {string} */
        OfferStatus: "DRAFT" | "READY_FOR_REVIEW";
        /** @enum {string} */
        OfferPricingStrategy: "UNIFORM" | "PER_VARIANT";
        /** @enum {string} */
        PrintPlacement: "default" | "back" | "sleeve_left" | "sleeve_right" | "neck_outer" | "neck_inner";
        OfferPricingConfigDto: {
            strategy: components["schemas"]["OfferPricingStrategy"];
            uniformRetailPriceCents: number | null;
            variantRetailPrices: {
                [key: string]: number;
            };
            estimatedShippingCents: number;
            channelFeeBps: number;
            fixedChannelFeeCents: number;
            targetMinMarginBps: number;
        };
        VariantMarginDto: {
            externalProductUid: string;
            retailPriceCents: number;
            unitCostCents: number;
            estimatedShippingCents: number;
            channelFeeCents: number;
            netProfitCents: number;
            grossMarginBps: number;
            meetsFloor: boolean;
        };
        MarginSummaryDto: {
            currency: string;
            targetMinMarginBps: number;
            minMarginBps: number;
            maxMarginBps: number;
            minNetProfitCents: number;
            maxNetProfitCents: number;
            allVariantsMeetFloor: boolean;
            variants: components["schemas"]["VariantMarginDto"][];
        };
        OfferPlacementBindingDto: {
            placement: components["schemas"]["PrintPlacement"];
            printProfileId: string;
            artworkPackageId: string;
            artworkContentHash: string;
            xOffsetPx: number;
            yOffsetPx: number;
            scale: number;
        };
        OfferCreativeBindingDto: {
            placements: components["schemas"]["OfferPlacementBindingDto"][];
            mockupAssetIds: string[];
            primaryMockupAssetId: string | null;
        };
        BundlePricingConfigDto: {
            bundleRetailPriceCents: number;
            estimatedShippingCents: number;
            channelFeeBps: number;
            fixedChannelFeeCents: number;
            targetMinMarginBps: number;
        };
        BundleMarginSummaryDto: {
            currency: string;
            targetMinMarginBps: number;
            bundleRetailPriceCents: number;
            worstCaseUnitCostCents: number;
            estimatedShippingCents: number;
            channelFeeCents: number;
            worstCaseNetProfitCents: number;
            worstCaseGrossMarginBps: number;
            meetsFloor: boolean;
        };
        TransitionOfferStatusRequest: {
            status: components["schemas"]["OfferStatus"];
        };
        ProductOfferDto: {
            id: string;
            title: string;
            status: components["schemas"]["OfferStatus"];
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            externalFamilyKey: string;
            country: string;
            currency: string;
            familyName: string;
            brand: string | null;
            printPlacementLabel: string | null;
            fabricSummary: string | null;
            familyAttributes: {
                [key: string]: string;
            };
            variantAxes: string[];
            variants: components["schemas"]["OfferVariantSnapshotDto"][];
            pricing: components["schemas"]["OfferPricingConfigDto"] | null;
            marginSummary: components["schemas"]["MarginSummaryDto"] | null;
            creativeBinding: components["schemas"]["OfferCreativeBindingDto"] | null;
            productTemplateId?: string | null;
            publishingEligibility?: components["schemas"]["PublishingEligibility"];
            unverifiedPrintSpecWarnings?: string[];
            adminSpecOverride?: components["schemas"]["AdminSpecOverrideDto"] | null;
            createdBy: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        CreateProductOfferRequest: {
            title: string;
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            externalFamilyKey: string;
            country: string;
            currency: string;
            familyName: string;
            brand?: string | null;
            printPlacementLabel?: string | null;
            fabricSummary?: string | null;
            familyAttributes: {
                [key: string]: string;
            };
            variantAxes: string[];
            variants: components["schemas"]["OfferVariantSnapshotDto"][];
        };
        UpdateProductOfferRequest: {
            title?: string;
            variantUids?: string[];
        };
        RefreshOfferPricesRequest: {
            country: string;
            currency: string;
            quotes: components["schemas"]["CatalogVariantPriceQuoteDto"][];
        };
        PaginatedProductOffersResponseDto: {
            items: components["schemas"]["ProductOfferDto"][];
            total: number;
            limit: number;
            offset: number;
            hasMore: boolean;
        };
        ProductBundleItemDto: {
            id: string;
            bundleId: string;
            position: number;
            label: string;
            quantity: number;
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            externalFamilyKey: string;
            familyName: string;
            brand: string | null;
            printPlacementLabel: string | null;
            fabricSummary: string | null;
            familyAttributes: {
                [key: string]: string;
            };
            variantAxes: string[];
            variants: components["schemas"]["OfferVariantSnapshotDto"][];
            creativeBinding: components["schemas"]["OfferCreativeBindingDto"] | null;
            productTemplateId?: string | null;
            publishingEligibility?: components["schemas"]["PublishingEligibility"];
            unverifiedPrintSpecWarnings?: string[];
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        ProductBundleDto: {
            id: string;
            title: string;
            status: components["schemas"]["OfferStatus"];
            country: string;
            currency: string;
            items: components["schemas"]["ProductBundleItemDto"][];
            pricing: components["schemas"]["BundlePricingConfigDto"] | null;
            marginSummary: components["schemas"]["BundleMarginSummaryDto"] | null;
            publishingEligibility?: components["schemas"]["PublishingEligibility"];
            unverifiedPrintSpecWarnings?: string[];
            adminSpecOverride?: components["schemas"]["AdminSpecOverrideDto"] | null;
            createdBy: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        AddBundleItemRequest: {
            label?: string;
            quantity?: number;
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            externalFamilyKey: string;
            country: string;
            currency: string;
            familyName: string;
            brand?: string | null;
            printPlacementLabel?: string | null;
            fabricSummary?: string | null;
            familyAttributes: {
                [key: string]: string;
            };
            variantAxes: string[];
            variants: components["schemas"]["OfferVariantSnapshotDto"][];
        };
        CreateProductBundleRequest: {
            title: string;
            country: string;
            currency: string;
            initialItem?: components["schemas"]["AddBundleItemRequest"];
        };
        UpdateProductBundleRequest: {
            title: string;
        };
        UpdateBundleItemRequest: {
            label?: string;
            quantity?: number;
            variantUids?: string[];
        };
        RefreshBundlePricesRequest: {
            country: string;
            currency: string;
            quotes: components["schemas"]["CatalogVariantPriceQuoteDto"][];
        };
        PaginatedProductBundlesResponseDto: {
            items: components["schemas"]["ProductBundleDto"][];
            total: number;
            limit: number;
            offset: number;
            hasMore: boolean;
        };
        ErrorResponse: {
            code: string;
            message: string;
        };
        /** @enum {string} */
        BlankCategory: "mug" | "t-shirt" | "hoodie" | "poster" | "tote" | "phone-case" | "pillow" | "uncategorized";
        /** @enum {string} */
        CilqeProductTemplateStatus: "DRAFT" | "ACTIVE" | "ARCHIVED";
        /** @enum {string} */
        SizeGuideUnit: "cm" | "in";
        TemplateVariantSnapshotDto: {
            externalProductUid: string;
            title: string;
            options: {
                [key: string]: string;
            };
            colorHex: string | null;
            weightGrams: number | null;
            dimensions: components["schemas"]["CatalogProductDimensionDto"][];
            supportedCountries: string[];
            notSupportedCountries: string[];
        };
        ProductTemplateDetailsDto: {
            description?: string;
            bulletHighlights?: string[];
            fitSummary?: string;
            careInstructions?: string[];
            tags?: string[];
            skuPrefix?: string;
        };
        ProductSizeGuideRowDto: {
            label: string;
            values: {
                [key: string]: string;
            };
        };
        ProductSizeGuideDto: {
            unit: components["schemas"]["SizeGuideUnit"];
            columns: string[];
            rows: components["schemas"]["ProductSizeGuideRowDto"][];
            diagramDataUrl?: string | null;
            notes?: string | null;
        };
        ProductTemplatePrintZoneDto: {
            placement: components["schemas"]["PrintPlacement"];
            view: string;
            widthInches: number;
            heightInches: number;
            minDpi: number;
            printSpecId?: string | null;
            printSpecPreviewUrl?: string | null;
            printSpecIds?: string[];
            referencePhotoIds?: string[];
            placementNotes?: string | null;
            studioBlankBaseIds: string[];
            specProvenance?: components["schemas"]["PrintSpecProvenance"];
            riskTier?: components["schemas"]["PrintSpecRiskTier"];
            visualCalibration?: components["schemas"]["PrintZoneVisualCalibrationDto"] | null;
            inheritedFromSpecId?: string | null;
            latestSampleVerification?: components["schemas"]["SampleVerificationRecordDto"] | null;
        };
        /** @enum {string} */
        PrintSpecRiskTier: "TIER_1_PLATEN" | "TIER_2_GEOMETRY" | "TIER_3_STRUCTURAL";
        /** @enum {string} */
        PrintSpecProvenance: "SUPPLIER_GUIDE" | "SAMPLE_VERIFIED" | "MANUFACTURER_SKU_INHERITED" | "DYNAMIC_DIMENSIONS" | "VISUAL_CALIBRATED" | "MANUAL_ESTIMATE" | "CATEGORY_FALLBACK";
        /** @enum {string} */
        PrintAnchorMode: "TOP_CENTER" | "CENTER" | "BOTTOM_CENTER" | "FULL_WRAP";
        /** @enum {string} */
        PrintExclusionZoneKind: "COLLAR" | "POCKET" | "SEAM" | "HANDLE" | "CAMERA_CUTOUT" | "RIM" | "CUSTOM";
        NormalizedPrintRegionDto: {
            xNorm: number;
            yNorm: number;
            widthNorm: number;
            heightNorm: number;
            rotationDeg?: number;
            anchorMode: components["schemas"]["PrintAnchorMode"];
        };
        PrintExclusionZoneDto: {
            kind: components["schemas"]["PrintExclusionZoneKind"];
            label?: string | null;
            xNorm: number;
            yNorm: number;
            widthNorm: number;
            heightNorm: number;
        };
        PrintZoneVisualCalibrationDto: {
            referencePhotoId: string;
            region: components["schemas"]["NormalizedPrintRegionDto"];
            exclusionZones?: components["schemas"]["PrintExclusionZoneDto"][];
            /** Format: date-time */
            updatedAt: string;
        };
        CilqeProductTemplateDto: {
            id: string;
            title: string;
            slug?: string | null;
            status: components["schemas"]["CilqeProductTemplateStatus"];
            wizardStep: number;
            category: components["schemas"]["BlankCategory"];
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            externalFamilyKey: string;
            familyName: string;
            brand: string | null;
            printPlacementLabel: string | null;
            fabricSummary: string | null;
            familyAttributes: {
                [key: string]: string;
            };
            variantAxes: string[];
            variants: components["schemas"]["TemplateVariantSnapshotDto"][];
            details: components["schemas"]["ProductTemplateDetailsDto"];
            sizeGuide: components["schemas"]["ProductSizeGuideDto"];
            printZones: components["schemas"]["ProductTemplatePrintZoneDto"][];
            studioBlankBaseIds: string[];
            referencePhotoIds?: string[];
            printSpecIds?: string[];
            publishingEligibility?: components["schemas"]["PublishingEligibility"];
            unverifiedPrintSpecWarnings?: string[];
            adminSpecOverride?: components["schemas"]["AdminSpecOverrideDto"] | null;
            createdBy: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        PaginatedProductTemplatesResponseDto: {
            items: components["schemas"]["CilqeProductTemplateDto"][];
            total: number;
            limit: number;
            offset: number;
            hasMore: boolean;
        };
        CreateProductTemplateRequest: {
            title: string;
            slug?: string | null;
            status?: components["schemas"]["CilqeProductTemplateStatus"];
            wizardStep?: number;
            category?: components["schemas"]["BlankCategory"];
            provider: components["schemas"]["ProviderId"];
            catalogUid: string;
            externalFamilyKey: string;
            familyName: string;
            brand?: string | null;
            printPlacementLabel?: string | null;
            fabricSummary?: string | null;
            familyAttributes?: {
                [key: string]: string;
            };
            variantAxes?: string[];
            variants?: components["schemas"]["TemplateVariantSnapshotDto"][];
            details?: components["schemas"]["ProductTemplateDetailsDto"];
            sizeGuide?: components["schemas"]["ProductSizeGuideDto"];
            printZones?: components["schemas"]["ProductTemplatePrintZoneDto"][];
            studioBlankBaseIds?: string[];
            referencePhotoIds?: string[];
            printSpecIds?: string[];
        };
        UpdateProductTemplateRequest: {
            title?: string;
            slug?: string | null;
            status?: components["schemas"]["CilqeProductTemplateStatus"];
            wizardStep?: number;
            category?: components["schemas"]["BlankCategory"];
            familyName?: string;
            brand?: string | null;
            printPlacementLabel?: string | null;
            fabricSummary?: string | null;
            familyAttributes?: {
                [key: string]: string;
            };
            variantAxes?: string[];
            variants?: components["schemas"]["TemplateVariantSnapshotDto"][];
            details?: components["schemas"]["ProductTemplateDetailsDto"];
            sizeGuide?: components["schemas"]["ProductSizeGuideDto"];
            printZones?: components["schemas"]["ProductTemplatePrintZoneDto"][];
            studioBlankBaseIds?: string[];
            referencePhotoIds?: string[];
            printSpecIds?: string[];
        };
        CreateOfferFromTemplateRequest: {
            title?: string;
            country: string;
            currency: string;
            variants: components["schemas"]["OfferVariantSnapshotDto"][];
        };
        AddTemplateToBundleRequest: {
            bundleId?: string;
            newBundleTitle?: string;
            label?: string;
            quantity?: number;
            country: string;
            currency: string;
            variants: components["schemas"]["OfferVariantSnapshotDto"][];
        };
        /** @enum {string} */
        PublishingEligibility: "LIVE_READY" | "SAMPLE_ONLY" | "BLOCKED";
        SampleVerificationRecordDto: {
            id: string;
            productTemplateId: string;
            placement: components["schemas"]["PrintPlacement"];
            sampleOrderRef?: string | null;
            measuredWidthInches: number;
            measuredHeightInches: number;
            topOffsetInches?: number | null;
            horizontalDriftMm?: number | null;
            bleedObservedMm?: number | null;
            samplePhotoReferenceId?: string | null;
            notes?: string | null;
            verifiedBy: string;
            /** Format: date-time */
            verifiedAt: string;
        };
        VerifyPrintZoneSampleRequest: {
            sampleOrderRef?: string | null;
            measuredWidthInches: number;
            measuredHeightInches: number;
            topOffsetInches?: number | null;
            horizontalDriftMm?: number | null;
            bleedObservedMm?: number | null;
            samplePhotoReferenceId?: string | null;
            notes?: string | null;
        };
        VerifyPrintZoneSampleResponseDto: {
            template: components["schemas"]["CilqeProductTemplateDto"];
            verification: components["schemas"]["SampleVerificationRecordDto"];
        };
        SampleVerificationsListResponseDto: {
            items: components["schemas"]["SampleVerificationRecordDto"][];
        };
        AdminSpecOverrideDto: {
            reason: string;
            approvedBy: string;
            /** Format: date-time */
            approvedAt: string;
            /** @enum {string} */
            riskTier: "TIER_2_GEOMETRY";
        };
        AdminSpecOverrideRequest: {
            reason: string;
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
    listProductOffers: {
        parameters: {
            query?: {
                search?: string;
                country?: string;
                currency?: string;
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated Single Product Offers */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaginatedProductOffersResponseDto"];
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
    createProductOffer: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateProductOfferRequest"];
            };
        };
        responses: {
            /** @description Created Single Product Offer */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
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
        };
    };
    getProductOffer: {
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
            /** @description Single Product Offer */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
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
            /** @description Offer not found */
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
    deleteProductOffer: {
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
            /** @description Deleted */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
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
            /** @description Offer not found */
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
    updateProductOffer: {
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
                "application/json": components["schemas"]["UpdateProductOfferRequest"];
            };
        };
        responses: {
            /** @description Updated Single Product Offer */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
                };
            };
            /** @description Validation error (e.g., LAST_VARIANT_REQUIRED) */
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
            /** @description Offer not found */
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
    refreshProductOfferPrices: {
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
                "application/json": components["schemas"]["RefreshOfferPricesRequest"];
            };
        };
        responses: {
            /** @description Updated Single Product Offer with refreshed prices */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
                };
            };
            /** @description Validation or market mismatch error */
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
            /** @description Offer not found */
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
    updateProductOfferPricing: {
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
                "application/json": components["schemas"]["OfferPricingConfigDto"];
            };
        };
        responses: {
            /** @description Updated offer with computed marginSummary */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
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
            /** @description Offer not found */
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
    updateProductOfferCreative: {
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
                "application/json": components["schemas"]["OfferCreativeBindingDto"];
            };
        };
        responses: {
            /** @description Updated offer with creativeBinding */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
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
            /** @description Offer not found */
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
    transitionProductOfferStatus: {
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
                "application/json": components["schemas"]["TransitionOfferStatusRequest"];
            };
        };
        responses: {
            /** @description Updated offer status */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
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
            /** @description Offer not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Margin floor, creative binding requirement, or unverified structural print spec (UNVERIFIED_STRUCTURAL_PRINT_SPEC) not met */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listProductBundles: {
        parameters: {
            query?: {
                search?: string;
                country?: string;
                currency?: string;
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated Product Bundles */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaginatedProductBundlesResponseDto"];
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
    createProductBundle: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateProductBundleRequest"];
            };
        };
        responses: {
            /** @description Created Product Bundle */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
                };
            };
            /** @description Validation or market mismatch error */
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
        };
    };
    getProductBundle: {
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
            /** @description Product Bundle */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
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
            /** @description Bundle not found */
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
    deleteProductBundle: {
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
            /** @description Deleted */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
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
            /** @description Bundle not found */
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
    updateProductBundle: {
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
                "application/json": components["schemas"]["UpdateProductBundleRequest"];
            };
        };
        responses: {
            /** @description Updated Product Bundle */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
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
            /** @description Bundle not found */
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
    addProductBundleItem: {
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
                "application/json": components["schemas"]["AddBundleItemRequest"];
            };
        };
        responses: {
            /** @description Updated Product Bundle including the new item */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
                };
            };
            /** @description Validation or MARKET_MISMATCH error */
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
            /** @description Bundle not found */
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
    removeProductBundleItem: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                itemId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Updated Product Bundle after item removal */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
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
            /** @description Bundle or item not found */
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
    updateProductBundleItem: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                itemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateBundleItemRequest"];
            };
        };
        responses: {
            /** @description Updated Product Bundle */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
                };
            };
            /** @description Validation error (e.g., LAST_VARIANT_REQUIRED) */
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
            /** @description Bundle or item not found */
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
    refreshProductBundlePrices: {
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
                "application/json": components["schemas"]["RefreshBundlePricesRequest"];
            };
        };
        responses: {
            /** @description Updated Product Bundle with refreshed prices */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
                };
            };
            /** @description Validation or market mismatch error */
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
            /** @description Bundle not found */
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
    updateProductBundlePricing: {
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
                "application/json": components["schemas"]["BundlePricingConfigDto"];
            };
        };
        responses: {
            /** @description Updated bundle with computed marginSummary */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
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
            /** @description Bundle not found */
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
    updateProductBundleItemCreative: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                itemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OfferCreativeBindingDto"];
            };
        };
        responses: {
            /** @description Updated bundle */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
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
            /** @description Bundle or item not found */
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
    transitionProductBundleStatus: {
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
                "application/json": components["schemas"]["TransitionOfferStatusRequest"];
            };
        };
        responses: {
            /** @description Updated bundle status */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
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
            /** @description Bundle not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Margin floor, empty bundle, creative binding requirement, or unverified structural print spec (UNVERIFIED_STRUCTURAL_PRINT_SPEC) not met */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listProductTemplates: {
        parameters: {
            query?: {
                status?: components["schemas"]["CilqeProductTemplateStatus"];
                q?: string;
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated Cilqe Product Templates */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaginatedProductTemplatesResponseDto"];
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
    createProductTemplate: {
        parameters: {
            query?: never;
            header?: {
                "Idempotency-Key"?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateProductTemplateRequest"];
            };
        };
        responses: {
            /** @description Idempotent replay of existing Cilqe Product Template */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CilqeProductTemplateDto"];
                };
            };
            /** @description Created Cilqe Product Template */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CilqeProductTemplateDto"];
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
            /** @description Idempotency-Key conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Template incomplete for ACTIVE publish */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getProductTemplate: {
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
            /** @description Cilqe Product Template */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CilqeProductTemplateDto"];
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
    deleteProductTemplate: {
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
            /** @description Deleted */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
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
    updateProductTemplate: {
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
                "application/json": components["schemas"]["UpdateProductTemplateRequest"];
            };
        };
        responses: {
            /** @description Updated Cilqe Product Template */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CilqeProductTemplateDto"];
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
            /** @description Template not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Template incomplete for ACTIVE publish */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    createOfferFromProductTemplate: {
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
                "application/json": components["schemas"]["CreateOfferFromTemplateRequest"];
            };
        };
        responses: {
            /** @description Created ProductOffer from template */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductOfferDto"];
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
            /** @description Template not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Template is not ACTIVE */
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
    addProductTemplateToBundle: {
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
                "application/json": components["schemas"]["AddTemplateToBundleRequest"];
            };
        };
        responses: {
            /** @description Created or updated ProductBundle with stamped item */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductBundleDto"];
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
            /** @description Template or bundle not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Template is not ACTIVE or market mismatch */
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
    verifyProductTemplateZoneSample: {
        parameters: {
            query?: never;
            header?: {
                "Idempotency-Key"?: string;
            };
            path: {
                id: string;
                placement: components["schemas"]["PrintPlacement"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["VerifyPrintZoneSampleRequest"];
            };
        };
        responses: {
            /** @description Idempotent replay of an existing sample verification */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VerifyPrintZoneSampleResponseDto"];
                };
            };
            /** @description Sample verification recorded and template print zone updated */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VerifyPrintZoneSampleResponseDto"];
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
            /** @description Template or print zone not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Idempotency-Key conflict with different request payload */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Sample verification requires non-empty notes or sampleOrderRef and positive measured dimensions */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listProductTemplateSampleVerifications: {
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
            /** @description Sample verification ledger entries for template */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SampleVerificationsListResponseDto"];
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
    recordProductTemplateSpecOverride: {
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
                "application/json": components["schemas"]["AdminSpecOverrideRequest"];
            };
        };
        responses: {
            /** @description Updated CilqeProductTemplate with recorded AdminSpecOverride */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CilqeProductTemplateDto"];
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
            /** @description Forbidden (admin role required) */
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
            /** @description Override rejected for TIER_3_STRUCTURAL or ineligible template */
            422: {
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

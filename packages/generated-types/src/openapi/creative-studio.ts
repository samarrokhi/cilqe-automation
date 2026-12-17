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
    "/v1/print-profiles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List internal print-area profiles mapped to Gelato Orders v4 file types */
        get: operations["listPrintProfiles"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-profiles/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Dynamically derive per-Offer or per-Bundle-Item print profiles from Gelato variant dimensions and placement codes */
        post: operations["resolvePrintProfiles"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/studio-bases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List studio blank bases (calibrated DB packs and baseline category fallbacks) */
        get: operations["listStudioBlankBases"];
        put?: never;
        /** Upload and calibrate a photoreal studio blank base photo into a BlankAssetPack */
        post: operations["createStudioBlankBase"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/studio-bases/readiness": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Compute blank calibration readiness and per-colorway textile resolutions for product families */
        post: operations["getStudioBlankReadiness"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/studio-bases/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get a studio blank base by ID */
        get: operations["getStudioBlankBase"];
        put?: never;
        post?: never;
        /** Delete or deactivate a calibrated studio blank base (admin only) */
        delete: operations["deleteStudioBlankBase"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/studio-bases/{id}/image": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stream a layer PNG (base, mask, lighting, displacement) from a calibrated BlankAssetPack */
        get: operations["getStudioBlankBaseImage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/studio-bases/{id}/calibration": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update printZone and geometryCalibration for a calibrated studio blank base */
        patch: operations["updateStudioBlankCalibration"];
        trace?: never;
    };
    "/v1/studio-bases/{id}/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Render an ephemeral swatch and optional artwork preview for calibration verification */
        post: operations["previewStudioBlankBase"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/artwork-packages": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List validated artwork packages */
        get: operations["listArtworkPackages"];
        put?: never;
        /** Upload and pre-flight validate artwork (PNG/JPEG/WebP) with 300+ DPI and DTG alpha checks */
        post: operations["uploadArtworkPackage"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/artwork-packages/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get an artwork package by ID */
        get: operations["getArtworkPackage"];
        put?: never;
        post?: never;
        /** Delete an artwork package metadata record */
        delete: operations["deleteArtworkPackage"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/artwork-packages/{id}/file": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stream original validated artwork binary */
        get: operations["getArtworkPackageFile"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/artwork-packages/{id}/thumbnail": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stream WebP thumbnail for an artwork package */
        get: operations["getArtworkPackageThumbnail"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/mockup-jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start a hybrid 2D studio + optional Gemini AI lifestyle mockup render job */
        post: operations["createMockupRenderJob"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/mockup-jobs/{jobId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get mockup render job status and per-item outcomes */
        get: operations["getMockupRenderJob"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/mockups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List rendered mockup assets filtered by offerId, bundleItemId, or artworkPackageId */
        get: operations["listMockups"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/mockups/{id}/image": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stream rendered WebP mockup image */
        get: operations["getMockupImage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/mockups/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete a rendered mockup asset record */
        delete: operations["deleteMockup"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-specs/parse": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Upload and automatically parse a supplier print-spec document (PDF/PNG/JPEG/WebP) into physical dimensions and alignment preview */
        post: operations["parsePrintSpecDocument"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-specs/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Suggest reusable PrintSpecDocuments ranked by manufacturer SKU, family, and category dimensions */
        get: operations["suggestPrintSpecDocuments"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-specs/calibration-grid": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Generate and store a deterministic 300 DPI ruler and crosshair calibration grid PNG */
        post: operations["generateCalibrationGrid"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-specs/calibration-grid/{contentHash}/image": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stream a generated 300 DPI calibration grid PNG by content hash */
        get: operations["getCalibrationGridImage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-specs/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get parsed PrintSpecDocument metadata and detected print areas */
        get: operations["getPrintSpecDocument"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-specs/{id}/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stream normalized PNG alignment preview for an uploaded PrintSpecDocument */
        get: operations["getPrintSpecPreview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/print-specs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List parsed PrintSpecDocuments optionally filtered by comma-separated IDs */
        get: operations["listPrintSpecs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/reference-photos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List product reference photos on any background filtered by family, view, or IDs */
        get: operations["listProductReferencePhotos"];
        put?: never;
        /** Upload a product reference photo (any background) for guided AI mockup generation */
        post: operations["uploadProductReferencePhoto"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/reference-photos/synthesize": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Synthesize and cache a COLORWAY_EXACT blank reference photo from a base photo and swatch/contrast spec */
        post: operations["synthesizePatternedBlank"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/reference-photos/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get a product reference photo by ID */
        get: operations["getProductReferencePhoto"];
        put?: never;
        post?: never;
        /** Delete a product reference photo record */
        delete: operations["deleteProductReferencePhoto"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/reference-photos/{id}/image": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Stream original normalized product reference photo binary */
        get: operations["getProductReferencePhotoImage"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/mockups/guided-preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Generate an ephemeral multimodal mockup preview using reference photos, print guides, and artwork */
        post: operations["generateGuidedMockupPreview"];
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
        BlankCategory: "mug" | "t-shirt" | "hoodie" | "poster" | "tote" | "phone-case" | "pillow" | "uncategorized";
        /** @enum {string} */
        PrintPlacement: "default" | "back" | "sleeve_left" | "sleeve_right" | "neck_outer" | "neck_inner";
        /** @enum {string} */
        PrintProfileSource: "DYNAMIC_VARIANT" | "CATEGORY_FALLBACK";
        PrintProfileDto: {
            id: string;
            category: components["schemas"]["BlankCategory"];
            placement: components["schemas"]["PrintPlacement"];
            name: string;
            widthInches: number;
            heightInches: number;
            minDpi: number;
            bleedMarginPx: number;
            safeMarginPx: number;
            requireAlpha: boolean;
            defaultFileType: components["schemas"]["PrintPlacement"];
            source?: components["schemas"]["PrintProfileSource"];
            derivationNote?: string;
        };
        CatalogProductDimensionDto: {
            key: string;
            value: string;
            measureUnit: string;
        };
        ResolvePrintProfileVariantDto: {
            externalProductUid: string;
            title?: string;
            options?: {
                [key: string]: string;
            };
            dimensions: components["schemas"]["CatalogProductDimensionDto"][];
        };
        ResolvePrintProfilesRequest: {
            targetId?: string;
            category?: components["schemas"]["BlankCategory"];
            catalogUid?: string;
            familyName?: string;
            printPlacementLabel?: string | null;
            familyAttributes?: {
                [key: string]: string;
            };
            variants: components["schemas"]["ResolvePrintProfileVariantDto"][];
        };
        ResolvePrintProfilesResponseDto: {
            items: components["schemas"]["PrintProfileDto"][];
        };
        ArtworkPreflightCheckDto: {
            profileId: string;
            passed: boolean;
            requiredWidthPx: number;
            requiredHeightPx: number;
            reasons: string[];
            unverifiedSafeMarginApplied?: boolean;
            hardBorderNearEdgeWarning?: boolean;
        };
        ArtworkPackageDto: {
            id: string;
            title: string;
            contentHash: string;
            storageKey: string;
            thumbnailKey: string;
            mimeType: string;
            widthPx: number;
            heightPx: number;
            hasAlpha: boolean;
            colorSpace: string;
            fileSizeBytes: number;
            compatibleProfileIds: string[];
            preflightChecks: components["schemas"]["ArtworkPreflightCheckDto"][];
            uploadedBy: string;
            /** Format: date-time */
            createdAt: string;
            opaqueBackgroundWarning?: boolean;
            hardBorderNearEdgeWarning?: boolean;
        };
        PaginatedArtworkPackagesResponseDto: {
            items: components["schemas"]["ArtworkPackageDto"][];
            total: number;
            limit: number;
            offset: number;
            hasMore: boolean;
        };
        /** @enum {string} */
        TextilePattern: "SOLID" | "HEATHER" | "GARMENT_DYED" | "PATTERNED" | "RIGID";
        /** @enum {string} */
        PatternSubtype: "CONTRAST_TRIM" | "ALLOVER_REPEAT" | "ORGANIC_DYE";
        /** @enum {string} */
        ReferencePhotoRole: "PRODUCT_BASE" | "COLORWAY_EXACT" | "PATTERN_SWATCH";
        /** @enum {string} */
        GuidedOutputQuality: "STANDARD_2K" | "HERO_PRO";
        ColorwayContrastSpecDto: {
            bodyHex: string;
            accentHex: string;
            /** @enum {string} */
            accentZone: "sleeves" | "collar_cuffs" | "hood_pocket" | "panels";
        };
        /** @enum {string} */
        BlankTintMode: "NONE" | "RECOLOR" | "SVG";
        /** @enum {string} */
        BlankReadinessStatus: "PHOTOREAL_READY" | "PARTIAL" | "SVG_FALLBACK";
        /** @enum {string} */
        BlankInkProfile: "LIGHT" | "DARK" | "AUTO";
        BlankAssetPackKeysDto: {
            baseImageKey: string;
            maskImageKey: string;
            displacementMapKey: string;
            lightingMapKey: string;
        };
        BlankGeometryCalibrationDto: {
            centerXSlope: number;
            centerXIntercept: number;
            widthSlope: number;
            widthIntercept: number;
            refWidthPx: number;
            drapeCurveFactor: number;
            wrinkleScalePx: number;
            inkProfile: components["schemas"]["BlankInkProfile"];
        };
        StudioPrintZoneDto: {
            xPx: number;
            yPx: number;
            widthPx: number;
            heightPx: number;
            rotationDeg: number;
        };
        StudioBlankBaseDto: {
            id: string;
            category: components["schemas"]["BlankCategory"];
            view: string;
            title: string;
            printZone: components["schemas"]["StudioPrintZoneDto"];
            outputSizePx: number;
            blankFamilyKey?: string | null;
            textilePattern?: components["schemas"]["TextilePattern"];
            colorSlug?: string | null;
            tintMode?: components["schemas"]["BlankTintMode"];
            assetPackKeys?: components["schemas"]["BlankAssetPackKeysDto"] | null;
            geometryCalibration?: components["schemas"]["BlankGeometryCalibrationDto"] | null;
            calibrationVersion?: number;
            isActive?: boolean;
            /** Format: date-time */
            createdAt?: string;
            /** Format: date-time */
            updatedAt?: string;
        };
        UpdateStudioBlankCalibrationRequest: {
            title?: string;
            textilePattern?: components["schemas"]["TextilePattern"];
            colorSlug?: string | null;
            tintMode?: components["schemas"]["BlankTintMode"];
            printZone?: components["schemas"]["StudioPrintZoneDto"];
            geometryCalibration?: components["schemas"]["BlankGeometryCalibrationDto"];
        };
        PreviewStudioBlankRequest: {
            colorHex: string;
            artworkPackageId?: string;
            xOffsetPx?: number;
            yOffsetPx?: number;
            scale?: number;
            printZone?: components["schemas"]["StudioPrintZoneDto"];
            geometryCalibration?: components["schemas"]["BlankGeometryCalibrationDto"];
        };
        PreviewStudioBlankResponseDto: {
            previewBase64: string;
            /** @enum {string} */
            mimeType: "image/webp" | "image/png";
            widthPx: number;
            heightPx: number;
            resolvedTintMode: components["schemas"]["BlankTintMode"];
            warning?: string | null;
        };
        BlankReadinessColorInputDto: {
            colorHex: string;
            colorName?: string;
            colorSlug?: string;
            fabricType?: string;
            textilePattern?: components["schemas"]["TextilePattern"];
        };
        BlankFamilyReadinessInputDto: {
            blankFamilyKey: string;
            category: components["schemas"]["BlankCategory"];
            views?: string[];
            colors?: components["schemas"]["BlankReadinessColorInputDto"][];
        };
        BlankFamilyReadinessRequest: {
            families: components["schemas"]["BlankFamilyReadinessInputDto"][];
        };
        BlankColorwayResolutionDto: {
            colorHex: string;
            colorName?: string;
            colorSlug?: string;
            inferredPattern: components["schemas"]["TextilePattern"];
            resolvedTier: components["schemas"]["BlankTintMode"];
            resolvedBaseId?: string | null;
            missingPatternOverride: boolean;
        };
        BlankFamilyReadinessItemDto: {
            blankFamilyKey: string;
            category: components["schemas"]["BlankCategory"];
            status: components["schemas"]["BlankReadinessStatus"];
            calibratedViews: string[];
            calibratedPatterns: components["schemas"]["TextilePattern"][];
            missingPatternColorSlugs: string[];
            colorResolutions: components["schemas"]["BlankColorwayResolutionDto"][];
        };
        BlankFamilyReadinessResponseDto: {
            items: components["schemas"]["BlankFamilyReadinessItemDto"][];
        };
        /** @enum {string} */
        MockupKind: "STUDIO_2D" | "AI_LIFESTYLE";
        /** @enum {string} */
        MockupScenePreset: "minimal-studio-model" | "cafe-tabletop" | "gallery-wall-frame" | "urban-streetwear";
        MockupAssetDto: {
            id: string;
            jobId: string;
            kind: components["schemas"]["MockupKind"];
            scenePreset: components["schemas"]["MockupScenePreset"] | null;
            colorHex: string;
            view: string;
            contentHash: string;
            storageKey: string;
            mimeType: string;
            widthPx: number;
            heightPx: number;
            offerId: string | null;
            bundleItemId: string | null;
            artworkPackageId: string;
            /** Format: date-time */
            createdAt: string;
        };
        /** @enum {string} */
        MockupRenderJobStatus: "PENDING" | "RUNNING" | "COMPLETED" | "PARTIAL_SUCCESS" | "FAILED";
        /** @enum {string} */
        MockupRenderTargetType: "OFFER" | "BUNDLE_ITEM";
        MockupRenderItemResultDto: {
            kind: components["schemas"]["MockupKind"];
            colorHex: string;
            view: string;
            scenePreset: components["schemas"]["MockupScenePreset"] | null;
            /** @enum {string} */
            outcome: "CREATED" | "FAILED";
            mockupAssetId: string | null;
            errorCode: string | null;
            errorMessage: string | null;
        };
        CreateMockupRenderJobColorDto: {
            colorHex: string;
            label?: string;
            colorName?: string;
            colorSlug?: string;
            textilePattern?: components["schemas"]["TextilePattern"];
            patternSubtype?: components["schemas"]["PatternSubtype"];
            contrastSpec?: components["schemas"]["ColorwayContrastSpecDto"];
        };
        CreateMockupRenderJobRequest: {
            targetType: components["schemas"]["MockupRenderTargetType"];
            targetId: string;
            category: components["schemas"]["BlankCategory"];
            blankFamilyKey?: string | null;
            artworkPackageId: string;
            printProfileId: string;
            placement: components["schemas"]["PrintPlacement"];
            colors: components["schemas"]["CreateMockupRenderJobColorDto"][];
            views?: string[];
            xOffsetPx?: number;
            yOffsetPx?: number;
            scale?: number;
            aiScenePresets?: components["schemas"]["MockupScenePreset"][];
            aiHeroColors?: string[];
            printProfile?: components["schemas"]["PrintProfileDto"];
            referencePhotoIds?: string[];
            printSpecIds?: string[];
            placementNotes?: string | null;
            useGuidedAi?: boolean;
            specProvenance?: components["schemas"]["PrintSpecProvenance"];
            visualCalibration?: components["schemas"]["PrintZoneVisualCalibrationDto"] | null;
        };
        MockupRenderJobDto: {
            jobId: string;
            workflowId: string;
            idempotencyKey: string;
            targetType: components["schemas"]["MockupRenderTargetType"];
            targetId: string;
            status: components["schemas"]["MockupRenderJobStatus"];
            requestedBy: string;
            items: components["schemas"]["MockupRenderItemResultDto"][];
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
        PrintSpecParseConfidence: "HIGH" | "MEDIUM" | "LOW";
        PrintSpecExtractedAreaDto: {
            placement: components["schemas"]["PrintPlacement"];
            label?: string;
            widthInches: number;
            heightInches: number;
            widthCm: number;
            heightCm: number;
            requiredWidthPx: number;
            requiredHeightPx: number;
            minDpi: number;
            confidence: components["schemas"]["PrintSpecParseConfidence"];
        };
        PrintSpecDocumentDto: {
            id: string;
            contentHash: string;
            sourceFilename: string;
            sourceMimeType: string;
            pageCount: number;
            previewStorageKey: string;
            previewUrl: string;
            detectedAreas: components["schemas"]["PrintSpecExtractedAreaDto"][];
            confidence: components["schemas"]["PrintSpecParseConfidence"];
            parserNotes: string[];
            category?: components["schemas"]["BlankCategory"] | null;
            manufacturer?: string | null;
            manufacturerSku?: string | null;
            catalogUid?: string | null;
            blankFamilyKey?: string | null;
            createdBy: string;
            /** Format: date-time */
            createdAt: string;
        };
        ProductReferencePhotoDto: {
            id: string;
            blankFamilyKey: string;
            category: components["schemas"]["BlankCategory"];
            view: string;
            label: string;
            notes?: string | null;
            colorSlug?: string | null;
            textilePattern?: components["schemas"]["TextilePattern"] | null;
            patternSubtype?: components["schemas"]["PatternSubtype"] | null;
            photoRole?: components["schemas"]["ReferencePhotoRole"];
            contentHash: string;
            storageKey: string;
            /** @enum {string} */
            mimeType: "image/png" | "image/jpeg" | "image/webp";
            widthPx: number;
            heightPx: number;
            imageUrl: string;
            createdBy: string;
            /** Format: date-time */
            createdAt: string;
        };
        GenerateGuidedMockupPreviewRequest: {
            category: components["schemas"]["BlankCategory"];
            view: string;
            placement: components["schemas"]["PrintPlacement"];
            artworkPackageId: string;
            referencePhotoIds: string[];
            printSpecIds?: string[];
            widthInches?: number;
            heightInches?: number;
            placementNotes?: string | null;
            colorHex?: string;
            colorName?: string;
            colorSlug?: string;
            textilePattern?: components["schemas"]["TextilePattern"];
            patternSubtype?: components["schemas"]["PatternSubtype"];
            contrastSpec?: components["schemas"]["ColorwayContrastSpecDto"];
            outputQuality?: components["schemas"]["GuidedOutputQuality"];
            scenePreset?: components["schemas"]["MockupScenePreset"] | null;
            customPrompt?: string;
            specProvenance?: components["schemas"]["PrintSpecProvenance"];
            visualCalibration?: components["schemas"]["PrintZoneVisualCalibrationDto"] | null;
        };
        GenerateGuidedMockupPreviewResponseDto: {
            previewBase64: string;
            /** @enum {string} */
            mimeType: "image/webp" | "image/png";
            widthPx: number;
            heightPx: number;
            view: string;
            placement: components["schemas"]["PrintPlacement"];
            referencePhotoCount: number;
            printGuideCount: number;
            /** @enum {string} */
            engine: "GEMINI_MULTIMODAL" | "GEMINI_MOCK";
            notes?: string | null;
            usedSyntheticGuide?: boolean;
        };
        SynthesizePatternedBlankRequest: {
            blankFamilyKey: string;
            category: components["schemas"]["BlankCategory"];
            view: string;
            baseReferencePhotoId: string;
            swatchReferencePhotoId?: string | null;
            colorSlug: string;
            colorName: string;
            colorHex?: string;
            textilePattern: components["schemas"]["TextilePattern"];
            patternSubtype?: components["schemas"]["PatternSubtype"];
            contrastSpec?: components["schemas"]["ColorwayContrastSpecDto"];
            outputQuality?: components["schemas"]["GuidedOutputQuality"];
            customPrompt?: string;
        };
        SynthesizePatternedBlankResponseDto: {
            photo: components["schemas"]["ProductReferencePhotoDto"];
            /** @enum {string} */
            engine: "GEMINI_MULTIMODAL" | "GEMINI_MOCK";
            replayed: boolean;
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
        /** @enum {string} */
        PrintSpecMatchConfidence: "EXACT_MANUFACTURER_SKU" | "SAME_FAMILY" | "EQUIVALENT_CATEGORY_DIMENSIONS";
        PrintSpecSuggestionDto: {
            spec: components["schemas"]["PrintSpecDocumentDto"];
            matchConfidence: components["schemas"]["PrintSpecMatchConfidence"];
            matchReason: string;
        };
        PrintSpecSuggestionsResponseDto: {
            items: components["schemas"]["PrintSpecSuggestionDto"][];
        };
        GenerateCalibrationGridRequest: {
            widthInches: number;
            heightInches: number;
            minDpi?: number;
            bleedMarginPx?: number;
            safeMarginPx?: number;
            requireAlpha?: boolean;
            label?: string | null;
        };
        CalibrationGridResponseDto: {
            contentHash: string;
            storageKey: string;
            imageUrl: string;
            widthPx: number;
            heightPx: number;
            dpi: number;
            requireAlpha: boolean;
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
    listPrintProfiles: {
        parameters: {
            query?: {
                category?: components["schemas"]["BlankCategory"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Print profiles */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["PrintProfileDto"][];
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
    resolvePrintProfiles: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ResolvePrintProfilesRequest"];
            };
        };
        responses: {
            /** @description Resolved print profiles */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ResolvePrintProfilesResponseDto"];
                };
            };
            /** @description Invalid resolution payload */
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
    listStudioBlankBases: {
        parameters: {
            query?: {
                category?: components["schemas"]["BlankCategory"];
                blankFamilyKey?: string;
                view?: string;
                textilePattern?: components["schemas"]["TextilePattern"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Studio blank bases */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["StudioBlankBaseDto"][];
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
    createStudioBlankBase: {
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
                "multipart/form-data": {
                    /** Format: binary */
                    file: string;
                    category: components["schemas"]["BlankCategory"];
                    view: string;
                    title: string;
                    blankFamilyKey: string;
                    textilePattern: components["schemas"]["TextilePattern"];
                    tintMode: components["schemas"]["BlankTintMode"];
                    colorSlug?: string;
                    /** @description Optional JSON-serialized StudioPrintZoneDto override */
                    printZone?: string;
                };
            };
        };
        responses: {
            /** @description Idempotent replay of existing calibrated studio blank base */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StudioBlankBaseDto"];
                };
            };
            /** @description Calibrated and persisted studio blank base */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StudioBlankBaseDto"];
                };
            };
            /** @description Invalid multipart payload or corrupt image */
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
            /** @description Invalid studio background or dimensions */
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
    getStudioBlankReadiness: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BlankFamilyReadinessRequest"];
            };
        };
        responses: {
            /** @description Blank readiness summary */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BlankFamilyReadinessResponseDto"];
                };
            };
            /** @description Invalid readiness request */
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
    getStudioBlankBase: {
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
            /** @description Studio blank base details */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StudioBlankBaseDto"];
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
            /** @description Not found */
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
    deleteStudioBlankBase: {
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
            /** @description Not found */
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
    getStudioBlankBaseImage: {
        parameters: {
            query?: {
                layer?: "base" | "mask" | "lighting" | "displacement";
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description BlankAssetPack layer PNG binary */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/png": string;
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
            /** @description Not found */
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
    updateStudioBlankCalibration: {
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
                "application/json": components["schemas"]["UpdateStudioBlankCalibrationRequest"];
            };
        };
        responses: {
            /** @description Updated studio blank base */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StudioBlankBaseDto"];
                };
            };
            /** @description Invalid calibration payload */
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
            /** @description Not found */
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
    previewStudioBlankBase: {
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
                "application/json": components["schemas"]["PreviewStudioBlankRequest"];
            };
        };
        responses: {
            /** @description Rendered ephemeral preview image */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PreviewStudioBlankResponseDto"];
                };
            };
            /** @description Invalid preview payload */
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
            /** @description Not found */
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
    listArtworkPackages: {
        parameters: {
            query?: {
                search?: string;
                profileId?: string;
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Paginated artwork packages */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PaginatedArtworkPackagesResponseDto"];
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
    uploadArtworkPackage: {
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
                "multipart/form-data": {
                    title?: string;
                    targetProfileId?: string;
                    /** Format: binary */
                    file: string;
                };
            };
        };
        responses: {
            /** @description Idempotent replay of existing artwork package */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ArtworkPackageDto"];
                };
            };
            /** @description Validated and persisted artwork package */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ArtworkPackageDto"];
                };
            };
            /** @description Invalid multipart payload or corrupt image */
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
            /** @description Artwork failed pre-flight validation (DPI/alpha/bounds) */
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
    getArtworkPackage: {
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
            /** @description Artwork package metadata */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ArtworkPackageDto"];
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
            /** @description Not found */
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
    deleteArtworkPackage: {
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
            /** @description Not found */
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
    getArtworkPackageFile: {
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
            /** @description Original artwork image bytes */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/octet-stream": string;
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
            /** @description Not found */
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
    getArtworkPackageThumbnail: {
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
            /** @description WebP thumbnail bytes */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/webp": string;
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
            /** @description Not found */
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
    createMockupRenderJob: {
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
                "application/json": components["schemas"]["CreateMockupRenderJobRequest"];
            };
        };
        responses: {
            /** @description Render job accepted or idempotent replay returned */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MockupRenderJobDto"];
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
            /** @description Artwork package or print profile not found */
            404: {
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
            /** @description Artwork incompatible with target print profile or bounds invalid */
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
    getMockupRenderJob: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                jobId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Mockup render job */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MockupRenderJobDto"];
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
            /** @description Job not found */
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
    listMockups: {
        parameters: {
            query?: {
                offerId?: string;
                bundleItemId?: string;
                artworkPackageId?: string;
                jobId?: string;
                latestOnly?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Mockup assets */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["MockupAssetDto"][];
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
    getMockupImage: {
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
            /** @description Mockup image bytes */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/webp": string;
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
            /** @description Not found */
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
    deleteMockup: {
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
            /** @description Not found */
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
    parsePrintSpecDocument: {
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
                "multipart/form-data": {
                    category?: components["schemas"]["BlankCategory"];
                    placement?: components["schemas"]["PrintPlacement"];
                    manufacturer?: string;
                    manufacturerSku?: string;
                    catalogUid?: string;
                    blankFamilyKey?: string;
                    /** Format: binary */
                    file: string;
                };
            };
        };
        responses: {
            /** @description Idempotent replay of existing PrintSpecDocument */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PrintSpecDocumentDto"];
                };
            };
            /** @description Parsed and persisted PrintSpecDocument */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PrintSpecDocumentDto"];
                };
            };
            /** @description Invalid multipart payload */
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
            /** @description Idempotency-Key conflict with different file payload */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Corrupt, encrypted, or unsupported print-spec document */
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
    suggestPrintSpecDocuments: {
        parameters: {
            query?: {
                category?: components["schemas"]["BlankCategory"];
                manufacturer?: string;
                manufacturerSku?: string;
                catalogUid?: string;
                blankFamilyKey?: string;
                placement?: components["schemas"]["PrintPlacement"];
                widthInches?: number;
                heightInches?: number;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Ranked reusable print-spec suggestions */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PrintSpecSuggestionsResponseDto"];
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
    generateCalibrationGrid: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GenerateCalibrationGridRequest"];
            };
        };
        responses: {
            /** @description Deterministic CalibrationGrid artwork metadata and download URL */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CalibrationGridResponseDto"];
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
            /** @description Canvas exceeds 10000 px per axis or 64 MP memory guardrail (CALIBRATION_GRID_TOO_LARGE) */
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
    getCalibrationGridImage: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                contentHash: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Calibration grid PNG image */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/png": string;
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
            /** @description Calibration grid image not found */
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
    getPrintSpecDocument: {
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
            /** @description PrintSpecDocument metadata */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PrintSpecDocumentDto"];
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
            /** @description Print spec document not found */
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
    getPrintSpecPreview: {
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
            /** @description Alignment overlay PNG image */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/png": string;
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
            /** @description Print spec preview not found */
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
    listPrintSpecs: {
        parameters: {
            query?: {
                ids?: string;
                colorSlug?: string;
                photoRole?: components["schemas"]["ReferencePhotoRole"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description PrintSpecDocument list */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["PrintSpecDocumentDto"][];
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
    listProductReferencePhotos: {
        parameters: {
            query?: {
                blankFamilyKey?: string;
                view?: string;
                ids?: string;
                colorSlug?: string;
                photoRole?: components["schemas"]["ReferencePhotoRole"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Product reference photos */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        items: components["schemas"]["ProductReferencePhotoDto"][];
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
    uploadProductReferencePhoto: {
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
                "multipart/form-data": {
                    /** Format: binary */
                    file: string;
                    blankFamilyKey: string;
                    category: components["schemas"]["BlankCategory"];
                    view: string;
                    label?: string;
                    notes?: string;
                    colorSlug?: string;
                    textilePattern?: components["schemas"]["TextilePattern"];
                    patternSubtype?: components["schemas"]["PatternSubtype"];
                    photoRole?: components["schemas"]["ReferencePhotoRole"];
                };
            };
        };
        responses: {
            /** @description Idempotent replay of existing product reference photo */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductReferencePhotoDto"];
                };
            };
            /** @description Stored product reference photo */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductReferencePhotoDto"];
                };
            };
            /** @description Invalid multipart payload or image */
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
            /** @description Invalid image dimensions or unsupported format */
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
    synthesizePatternedBlank: {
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
                "application/json": components["schemas"]["SynthesizePatternedBlankRequest"];
            };
        };
        responses: {
            /** @description Idempotent replay of synthesized colorway reference photo */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SynthesizePatternedBlankResponseDto"];
                };
            };
            /** @description Synthesized and persisted colorway reference photo */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SynthesizePatternedBlankResponseDto"];
                };
            };
            /** @description Invalid request */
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
            /** @description Base or swatch reference photo not found */
            404: {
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
            /** @description Blank synthesis failed */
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
    getProductReferencePhoto: {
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
            /** @description Product reference photo metadata */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProductReferencePhotoDto"];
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
            /** @description Not found */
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
    deleteProductReferencePhoto: {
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
            /** @description Not found */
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
    getProductReferencePhotoImage: {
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
            /** @description Reference photo image bytes */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "image/png": string;
                    "image/jpeg": string;
                    "image/webp": string;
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
            /** @description Not found */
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
    generateGuidedMockupPreview: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GenerateGuidedMockupPreviewRequest"];
            };
        };
        responses: {
            /** @description Generated guided mockup preview */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GenerateGuidedMockupPreviewResponseDto"];
                };
            };
            /** @description Invalid guided preview request */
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
            /** @description Artwork package or reference photo not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Guided mockup generation error */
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

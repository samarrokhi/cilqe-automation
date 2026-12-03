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
        /** List curated studio blank bases used for deterministic 2D mockup compositing */
        get: operations["listStudioBlankBases"];
        put?: never;
        post?: never;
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
        };
        PaginatedArtworkPackagesResponseDto: {
            items: components["schemas"]["ArtworkPackageDto"][];
            total: number;
            limit: number;
            offset: number;
            hasMore: boolean;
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
        };
        CreateMockupRenderJobRequest: {
            targetType: components["schemas"]["MockupRenderTargetType"];
            targetId: string;
            category: components["schemas"]["BlankCategory"];
            artworkPackageId: string;
            printProfileId: string;
            placement: components["schemas"]["PrintPlacement"];
            colors: components["schemas"]["CreateMockupRenderJobColorDto"][];
            views?: string[];
            xOffsetPx?: number;
            yOffsetPx?: number;
            scale?: number;
            aiScenePresets?: components["schemas"]["MockupScenePreset"][];
            printProfile?: components["schemas"]["PrintProfileDto"];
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
}

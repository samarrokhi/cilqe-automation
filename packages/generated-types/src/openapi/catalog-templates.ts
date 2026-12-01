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
}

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
        /** Register a new blank POD template */
        post: operations["createBlankTemplate"];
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
        PrintArea: {
            name: string;
            widthInches: number;
            heightInches: number;
            minDpi: number;
            xOffsetPx: number;
            yOffsetPx: number;
            bleedMarginPx: number;
            safeMarginPx: number;
        };
        BlankTemplate: {
            id: string;
            name: string;
            /** @enum {string} */
            category: "mug" | "t-shirt" | "hoodie" | "poster" | "tote";
            gelatoProductUid: string;
            printAreas: components["schemas"]["PrintArea"][];
            baseCostCents: number;
            currency: string;
            /** Format: date-time */
            createdAt: string;
        };
        CreateBlankTemplateRequest: {
            name: string;
            /** @enum {string} */
            category: "mug" | "t-shirt" | "hoodie" | "poster" | "tote";
            gelatoProductUid: string;
            printAreas: components["schemas"]["PrintArea"][];
            baseCostCents: number;
            currency: string;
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
    listBlankTemplates: {
        parameters: {
            query?: never;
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
        };
    };
    createBlankTemplate: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateBlankTemplateRequest"];
            };
        };
        responses: {
            /** @description Blank template created */
            201: {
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
        };
    };
}

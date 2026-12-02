/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

import { Ajv, type ErrorObject } from 'ajv';
import addFormatsModule from 'ajv-formats';
import type {
  PrintArea,
  BlankTemplateDto,
  IngestTemplatesRequest,
  UpdateBlankTemplateRequest,
  IngestionRunDto,
  BlankTemplateRevisionDto,
  CatalogSearchRequest,
  HydrateCatalogFamiliesRequest,
  IngestRawProductsRequest,
  UpdateRawProductFamilyRequest,
  EnrichFamilyPricesRequest,
  RawProductFamilyDto,
  RawProductIngestionRunDto,
} from './schemas/domain-primitives.js';
import type {
  UserProfileDto,
  CreateUserRequest,
  UpdateUserRolesRequest,
  LinkSlackUserRequest,
  InternalTokenResponse,
} from './schemas/auth.js';

const addFormats = addFormatsModule as unknown as (ajv: Ajv) => Ajv;

const AUTH_SCHEMA = {
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "AuthPrimitives",
  "type": "object",
  "additionalProperties": false,
  "definitions": {
    "Role": {
      "type": "string",
      "enum": [
        "admin",
        "operator",
        "viewer"
      ]
    },
    "UserProfileDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "email",
        "displayName",
        "roles",
        "slackUserId",
        "isActive",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "email": {
          "type": "string",
          "format": "email"
        },
        "displayName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "roles": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": {
            "$ref": "#/definitions/Role"
          }
        },
        "slackUserId": {
          "type": [
            "string",
            "null"
          ]
        },
        "isActive": {
          "type": "boolean"
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "CreateUserRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "email",
        "displayName",
        "password",
        "roles"
      ],
      "properties": {
        "email": {
          "type": "string",
          "format": "email"
        },
        "displayName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "password": {
          "type": "string",
          "minLength": 8,
          "maxLength": 128
        },
        "roles": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": {
            "$ref": "#/definitions/Role"
          }
        },
        "slackUserId": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "UpdateUserRolesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "roles"
      ],
      "properties": {
        "roles": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": {
            "$ref": "#/definitions/Role"
          }
        },
        "isActive": {
          "type": "boolean"
        }
      }
    },
    "LinkSlackUserRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "slackUserId"
      ],
      "properties": {
        "slackUserId": {
          "type": [
            "string",
            "null"
          ],
          "minLength": 1
        }
      }
    },
    "InternalTokenResponse": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "token",
        "expiresAt"
      ],
      "properties": {
        "token": {
          "type": "string",
          "minLength": 1
        },
        "expiresAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    }
  }
} as const;

const DOMAIN_PRIMITIVES_SCHEMA = {
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "DomainPrimitives",
  "type": "object",
  "additionalProperties": false,
  "definitions": {
    "ProviderMode": {
      "type": "string",
      "enum": [
        "mock",
        "sandbox",
        "live"
      ]
    },
    "ProviderId": {
      "type": "string",
      "enum": [
        "gelato"
      ]
    },
    "BlankCategory": {
      "type": "string",
      "enum": [
        "mug",
        "t-shirt",
        "hoodie",
        "poster",
        "tote",
        "phone-case",
        "pillow",
        "uncategorized"
      ]
    },
    "BlankTemplateStatus": {
      "type": "string",
      "enum": [
        "DRAFT",
        "ACTIVE",
        "NEEDS_REVIEW",
        "ARCHIVED"
      ]
    },
    "TemplateVariantStatus": {
      "type": "string",
      "enum": [
        "ACTIVE",
        "DISCONTINUED"
      ]
    },
    "IngestionRunStatus": {
      "type": "string",
      "enum": [
        "PENDING",
        "RUNNING",
        "COMPLETED",
        "PARTIAL_SUCCESS",
        "FAILED"
      ]
    },
    "IngestionItemOutcome": {
      "type": "string",
      "enum": [
        "CREATED",
        "UPDATED",
        "UNCHANGED",
        "FAILED"
      ]
    },
    "RevisionChangeSource": {
      "type": "string",
      "enum": [
        "INGESTION",
        "OPERATOR_EDIT",
        "STATUS_CHANGE"
      ]
    },
    "ReviewDecision": {
      "type": "string",
      "enum": [
        "APPROVE",
        "REJECT",
        "REQUEST_CHANGES"
      ]
    },
    "PrintArea": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placeholderName",
        "name",
        "widthInches",
        "heightInches",
        "minDpi",
        "xOffsetPx",
        "yOffsetPx",
        "bleedMarginPx",
        "safeMarginPx"
      ],
      "properties": {
        "placeholderName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 64
        },
        "widthInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "heightInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "minDpi": {
          "type": "integer",
          "minimum": 300
        },
        "xOffsetPx": {
          "type": "integer",
          "minimum": 0
        },
        "yOffsetPx": {
          "type": "integer",
          "minimum": 0
        },
        "bleedMarginPx": {
          "type": "integer",
          "minimum": 0
        },
        "safeMarginPx": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "MarketPriceDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "unitCostCents"
      ],
      "properties": {
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "unitCostCents": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "PreviewAssetDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "sourceUrl",
        "storageKey",
        "contentHash",
        "mimeType"
      ],
      "properties": {
        "sourceUrl": {
          "type": "string",
          "minLength": 1
        },
        "storageKey": {
          "type": "string",
          "minLength": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "mimeType": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "TemplateVariantDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "externalVariantId",
        "externalProductUid",
        "status",
        "title",
        "options",
        "prices",
        "printAreas"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "externalVariantId": {
          "type": "string",
          "minLength": 1
        },
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "$ref": "#/definitions/TemplateVariantStatus"
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "options": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "prices": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/MarketPriceDto"
          }
        },
        "printAreas": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/PrintArea"
          }
        }
      }
    },
    "BlankTemplateDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "provider",
        "externalTemplateId",
        "version",
        "contentHash",
        "name",
        "category",
        "status",
        "previewAsset",
        "variants",
        "lastSyncedAt",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "externalTemplateId": {
          "type": "string",
          "minLength": 1
        },
        "version": {
          "type": "integer",
          "minimum": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 160
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "status": {
          "$ref": "#/definitions/BlankTemplateStatus"
        },
        "previewAsset": {
          "anyOf": [
            {
              "$ref": "#/definitions/PreviewAssetDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/TemplateVariantDto"
          }
        },
        "lastSyncedAt": {
          "type": "string",
          "format": "date-time"
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "TemplateDiffSummaryDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "priceChanges",
        "variantsAdded",
        "variantsRemoved",
        "printAreaChanges",
        "placementOverrideChanges",
        "statusChange"
      ],
      "properties": {
        "priceChanges": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "externalVariantId",
              "country",
              "currency",
              "previousUnitCostCents",
              "nextUnitCostCents"
            ],
            "properties": {
              "externalVariantId": {
                "type": "string"
              },
              "country": {
                "type": "string"
              },
              "currency": {
                "type": "string"
              },
              "previousUnitCostCents": {
                "type": [
                  "integer",
                  "null"
                ]
              },
              "nextUnitCostCents": {
                "type": "integer"
              }
            }
          }
        },
        "variantsAdded": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "variantsRemoved": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "printAreaChanges": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "externalVariantId",
              "placeholderName",
              "reason",
              "breaking"
            ],
            "properties": {
              "externalVariantId": {
                "type": "string"
              },
              "placeholderName": {
                "type": "string"
              },
              "reason": {
                "type": "string"
              },
              "breaking": {
                "type": "boolean"
              }
            }
          }
        },
        "placementOverrideChanges": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "externalVariantId",
              "placeholderName"
            ],
            "properties": {
              "externalVariantId": {
                "type": "string"
              },
              "placeholderName": {
                "type": "string"
              }
            }
          }
        },
        "statusChange": {
          "anyOf": [
            {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "from",
                "to"
              ],
              "properties": {
                "from": {
                  "$ref": "#/definitions/BlankTemplateStatus"
                },
                "to": {
                  "$ref": "#/definitions/BlankTemplateStatus"
                }
              }
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "BlankTemplateRevisionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "templateId",
        "version",
        "changeSource",
        "actorId",
        "runId",
        "contentHash",
        "breakingPrintChange",
        "diffSummary",
        "snapshot",
        "createdAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "templateId": {
          "type": "string",
          "minLength": 1
        },
        "version": {
          "type": "integer",
          "minimum": 1
        },
        "changeSource": {
          "$ref": "#/definitions/RevisionChangeSource"
        },
        "actorId": {
          "type": [
            "string",
            "null"
          ]
        },
        "runId": {
          "type": [
            "string",
            "null"
          ]
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "breakingPrintChange": {
          "type": "boolean"
        },
        "diffSummary": {
          "$ref": "#/definitions/TemplateDiffSummaryDto"
        },
        "snapshot": {
          "$ref": "#/definitions/BlankTemplateDto"
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "IngestTemplatesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "templateIds"
      ],
      "properties": {
        "templateIds": {
          "type": "array",
          "minItems": 1,
          "maxItems": 50,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$",
          "default": "US"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$",
          "default": "USD"
        },
        "overwritePlacementOverrides": {
          "type": "boolean",
          "default": false
        }
      }
    },
    "PlacementOverridePatch": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalVariantId",
        "placeholderName"
      ],
      "properties": {
        "externalVariantId": {
          "type": "string",
          "minLength": 1
        },
        "placeholderName": {
          "type": "string",
          "minLength": 1
        },
        "xOffsetPx": {
          "type": "integer",
          "minimum": 0
        },
        "yOffsetPx": {
          "type": "integer",
          "minimum": 0
        },
        "bleedMarginPx": {
          "type": "integer",
          "minimum": 0
        },
        "safeMarginPx": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "UpdateBlankTemplateRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 160
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "status": {
          "$ref": "#/definitions/BlankTemplateStatus"
        },
        "placementOverrides": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/PlacementOverridePatch"
          }
        }
      }
    },
    "IngestionItemResultDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalTemplateId",
        "outcome"
      ],
      "properties": {
        "externalTemplateId": {
          "type": "string",
          "minLength": 1
        },
        "outcome": {
          "$ref": "#/definitions/IngestionItemOutcome"
        },
        "templateId": {
          "type": [
            "string",
            "null"
          ]
        },
        "version": {
          "type": [
            "integer",
            "null"
          ]
        },
        "errorCode": {
          "type": [
            "string",
            "null"
          ]
        },
        "errorMessage": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "IngestionRunDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "runId",
        "workflowId",
        "provider",
        "idempotencyKey",
        "requestedBy",
        "country",
        "currency",
        "status",
        "items",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "runId": {
          "type": "string",
          "minLength": 1
        },
        "workflowId": {
          "type": "string",
          "minLength": 1
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "idempotencyKey": {
          "type": "string",
          "minLength": 1
        },
        "requestedBy": {
          "type": "string",
          "minLength": 1
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "status": {
          "$ref": "#/definitions/IngestionRunStatus"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/IngestionItemResultDto"
          }
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "RawProductFamilyStatus": {
      "type": "string",
      "enum": [
        "IMPORTED",
        "SHORTLISTED",
        "ARCHIVED"
      ]
    },
    "RawProductVariantStatus": {
      "type": "string",
      "enum": [
        "ACTIVE",
        "DEACTIVATED",
        "DEPRECATED",
        "DISCONTINUED"
      ]
    },
    "RawProductRunMode": {
      "type": "string",
      "enum": [
        "catalog_filter",
        "product_uids",
        "enrich_prices"
      ]
    },
    "ProviderCatalogSummaryDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "catalogUid",
        "title"
      ],
      "properties": {
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "ProviderCatalogAttributeValueDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "valueUid",
        "title"
      ],
      "properties": {
        "valueUid": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "ProviderCatalogAttributeDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "attributeUid",
        "title",
        "values"
      ],
      "properties": {
        "attributeUid": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "values": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ProviderCatalogAttributeValueDto"
          }
        }
      }
    },
    "ProviderCatalogDetailDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "catalogUid",
        "title",
        "attributes"
      ],
      "properties": {
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "attributes": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ProviderCatalogAttributeDto"
          }
        }
      }
    },
    "CatalogSearchRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "attributeFilters": {
          "type": "object",
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            }
          }
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 25
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "default": 0
        }
      }
    },
    "CatalogSearchPreviewItemDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalProductUid",
        "familyKey",
        "familyTitle",
        "variantTitle",
        "attributes",
        "colorHex",
        "weightGrams",
        "isPrintable",
        "productStatus"
      ],
      "properties": {
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "familyKey": {
          "type": "string",
          "minLength": 1
        },
        "familyTitle": {
          "type": "string",
          "minLength": 1
        },
        "variantTitle": {
          "type": "string",
          "minLength": 1
        },
        "attributes": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "colorHex": {
          "type": [
            "string",
            "null"
          ]
        },
        "weightGrams": {
          "type": [
            "number",
            "null"
          ]
        },
        "isPrintable": {
          "type": [
            "boolean",
            "null"
          ]
        },
        "productStatus": {
          "$ref": "#/definitions/RawProductVariantStatus"
        }
      }
    },
    "CatalogColorOptionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name",
        "hex"
      ],
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1
        },
        "hex": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "CatalogFamilyBasePriceDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "unitCostCents"
      ],
      "properties": {
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "unitCostCents": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "CatalogSearchFamilyPreviewDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "familyKey",
        "familyTitle",
        "catalogUid",
        "inferredCategory",
        "brand",
        "printPlacementLabel",
        "fabricSummary",
        "supplierUrl",
        "previewImageUrl",
        "familyAttributes",
        "variantCount",
        "isExactSummary",
        "colorOptions",
        "sizeOptions",
        "colorSwatches",
        "sampleProductUids",
        "basePrice"
      ],
      "properties": {
        "familyKey": {
          "type": "string",
          "minLength": 1
        },
        "familyTitle": {
          "type": "string",
          "minLength": 1
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "inferredCategory": {
          "$ref": "#/definitions/BlankCategory"
        },
        "brand": {
          "type": [
            "string",
            "null"
          ]
        },
        "printPlacementLabel": {
          "type": [
            "string",
            "null"
          ]
        },
        "fabricSummary": {
          "type": [
            "string",
            "null"
          ]
        },
        "supplierUrl": {
          "type": "string",
          "minLength": 1
        },
        "previewImageUrl": {
          "type": [
            "string",
            "null"
          ]
        },
        "familyAttributes": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "variantCount": {
          "type": "integer",
          "minimum": 1
        },
        "isExactSummary": {
          "type": "boolean"
        },
        "colorOptions": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogColorOptionDto"
          }
        },
        "sizeOptions": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "colorSwatches": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "sampleProductUids": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "basePrice": {
          "anyOf": [
            {
              "$ref": "#/definitions/CatalogFamilyBasePriceDto"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "HydrateCatalogFamilyItemRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "familyKey",
        "familyAttributes",
        "sampleProductUid"
      ],
      "properties": {
        "familyKey": {
          "type": "string",
          "minLength": 1
        },
        "familyAttributes": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "sampleProductUid": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "HydrateCatalogFamiliesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "families"
      ],
      "properties": {
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "families": {
          "type": "array",
          "minItems": 1,
          "maxItems": 25,
          "items": {
            "$ref": "#/definitions/HydrateCatalogFamilyItemRequest"
          }
        }
      }
    },
    "HydratedCatalogFamilySummaryDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "familyKey",
        "variantCount",
        "isExactSummary",
        "colorOptions",
        "sizeOptions",
        "fabricSummary",
        "basePrice"
      ],
      "properties": {
        "familyKey": {
          "type": "string",
          "minLength": 1
        },
        "variantCount": {
          "type": "integer",
          "minimum": 0
        },
        "isExactSummary": {
          "type": "boolean"
        },
        "colorOptions": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogColorOptionDto"
          }
        },
        "sizeOptions": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "fabricSummary": {
          "type": [
            "string",
            "null"
          ]
        },
        "basePrice": {
          "anyOf": [
            {
              "$ref": "#/definitions/CatalogFamilyBasePriceDto"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "HydrateCatalogFamiliesResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "catalogUid",
        "country",
        "currency",
        "summaries"
      ],
      "properties": {
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "summaries": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/HydratedCatalogFamilySummaryDto"
          }
        }
      }
    },
    "CatalogSearchResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "catalogUid",
        "totalEstimated",
        "totalFamilies",
        "limit",
        "offset",
        "hasMore",
        "families",
        "items",
        "attributeHits"
      ],
      "properties": {
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "totalEstimated": {
          "type": "integer",
          "minimum": 0
        },
        "totalFamilies": {
          "type": [
            "integer",
            "null"
          ],
          "minimum": 0
        },
        "limit": {
          "type": "integer",
          "minimum": 1
        },
        "offset": {
          "type": "integer",
          "minimum": 0
        },
        "hasMore": {
          "type": "boolean"
        },
        "families": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogSearchFamilyPreviewDto"
          }
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogSearchPreviewItemDto"
          }
        },
        "attributeHits": {
          "type": "object",
          "additionalProperties": {
            "type": "object",
            "additionalProperties": {
              "type": "integer"
            }
          }
        }
      }
    },
    "PaginatedRawProductFamiliesResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "items",
        "total",
        "limit",
        "offset",
        "hasMore"
      ],
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/RawProductFamilyDto"
          }
        },
        "total": {
          "type": "integer",
          "minimum": 0
        },
        "limit": {
          "type": "integer",
          "minimum": 1
        },
        "offset": {
          "type": "integer",
          "minimum": 0
        },
        "hasMore": {
          "type": "boolean"
        }
      }
    },
    "RawProductDimensionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "key",
        "value",
        "measureUnit"
      ],
      "properties": {
        "key": {
          "type": "string",
          "minLength": 1
        },
        "value": {
          "type": "string"
        },
        "measureUnit": {
          "type": "string"
        }
      }
    },
    "RawProductFamilyBasePriceSummaryDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "minUnitCostCents",
        "maxUnitCostCents",
        "pricedVariantCount",
        "totalVariantCount"
      ],
      "properties": {
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "minUnitCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "maxUnitCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "pricedVariantCount": {
          "type": "integer",
          "minimum": 0
        },
        "totalVariantCount": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "RawProductVariantDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "externalProductUid",
        "status",
        "title",
        "options",
        "colorHex",
        "weightGrams",
        "dimensions",
        "isPrintable",
        "isStockable",
        "supportedCountries",
        "notSupportedCountries",
        "isSelectedForOffers",
        "prices"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "$ref": "#/definitions/RawProductVariantStatus"
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "options": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "colorHex": {
          "type": [
            "string",
            "null"
          ]
        },
        "weightGrams": {
          "type": [
            "number",
            "null"
          ]
        },
        "dimensions": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/RawProductDimensionDto"
          }
        },
        "isPrintable": {
          "type": [
            "boolean",
            "null"
          ]
        },
        "isStockable": {
          "type": [
            "boolean",
            "null"
          ]
        },
        "supportedCountries": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "notSupportedCountries": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "isSelectedForOffers": {
          "type": "boolean"
        },
        "prices": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/MarketPriceDto"
          }
        }
      }
    },
    "RawProductFamilyDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "provider",
        "externalFamilyKey",
        "catalogUid",
        "name",
        "category",
        "status",
        "version",
        "contentHash",
        "familyAttributes",
        "variantAxes",
        "basePriceSummaries",
        "variants",
        "lastSyncedAt",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "externalFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "status": {
          "$ref": "#/definitions/RawProductFamilyStatus"
        },
        "version": {
          "type": "integer",
          "minimum": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "familyAttributes": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "variantAxes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "basePriceSummaries": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/RawProductFamilyBasePriceSummaryDto"
          }
        },
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/RawProductVariantDto"
          }
        },
        "lastSyncedAt": {
          "type": "string",
          "format": "date-time"
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "IngestRawProductsRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "mode"
      ],
      "properties": {
        "mode": {
          "type": "string",
          "enum": [
            "catalog_filter",
            "product_uids"
          ]
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "attributeFilters": {
          "type": "object",
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1
            }
          }
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100,
          "default": 50
        },
        "offset": {
          "type": "integer",
          "minimum": 0,
          "default": 0
        },
        "productUids": {
          "type": "array",
          "minItems": 1,
          "maxItems": 100,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$",
          "default": "US"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$",
          "default": "USD"
        },
        "fetchBasePrice": {
          "type": "boolean",
          "default": true
        }
      }
    },
    "RawProductVariantSelectionPatch": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalProductUid",
        "isSelectedForOffers"
      ],
      "properties": {
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "isSelectedForOffers": {
          "type": "boolean"
        }
      }
    },
    "UpdateRawProductFamilyRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "status": {
          "$ref": "#/definitions/RawProductFamilyStatus"
        },
        "variantSelections": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/RawProductVariantSelectionPatch"
          }
        }
      }
    },
    "EnrichFamilyPricesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency"
      ],
      "properties": {
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "variantProductUids": {
          "type": "array",
          "minItems": 1,
          "maxItems": 100,
          "items": {
            "type": "string",
            "minLength": 1
          }
        }
      }
    },
    "RawProductIngestionItemResultDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalFamilyKey",
        "familyTitle",
        "outcome",
        "familyId",
        "version",
        "variantCount",
        "errorCode",
        "errorMessage"
      ],
      "properties": {
        "externalFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "familyTitle": {
          "type": [
            "string",
            "null"
          ]
        },
        "outcome": {
          "$ref": "#/definitions/IngestionItemOutcome"
        },
        "familyId": {
          "type": [
            "string",
            "null"
          ]
        },
        "version": {
          "type": [
            "integer",
            "null"
          ]
        },
        "variantCount": {
          "type": "integer",
          "minimum": 0
        },
        "errorCode": {
          "type": [
            "string",
            "null"
          ]
        },
        "errorMessage": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "RawProductIngestionRunDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "runId",
        "workflowId",
        "provider",
        "mode",
        "idempotencyKey",
        "requestedBy",
        "country",
        "currency",
        "status",
        "items",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "runId": {
          "type": "string",
          "minLength": 1
        },
        "workflowId": {
          "type": "string",
          "minLength": 1
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "mode": {
          "$ref": "#/definitions/RawProductRunMode"
        },
        "idempotencyKey": {
          "type": "string",
          "minLength": 1
        },
        "requestedBy": {
          "type": "string",
          "minLength": 1
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "status": {
          "$ref": "#/definitions/IngestionRunStatus"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/RawProductIngestionItemResultDto"
          }
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    }
  }
} as const;

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(AUTH_SCHEMA, 'auth.json');
ajv.addSchema(DOMAIN_PRIMITIVES_SCHEMA, 'domain-primitives.json');

export interface ValidationOutcome<T> {
  ok: boolean;
  data?: T;
  errors?: ErrorObject[];
}

function makeValidator<T>(schemaFile: string, defName: string) {
  const validate = ajv.getSchema<T>(`${schemaFile}#/definitions/${defName}`);
  if (!validate) {
    throw new Error(`Missing compiled schema definition: ${schemaFile}#${defName}`);
  }
  return (input: unknown): ValidationOutcome<T> => {
    if (validate(input)) {
      return { ok: true, data: input as T };
    }
    return { ok: false, errors: validate.errors ?? [] };
  };
}

export const validatePrintArea = makeValidator<PrintArea>('domain-primitives.json', 'PrintArea');
export const validateBlankTemplateDto = makeValidator<BlankTemplateDto>('domain-primitives.json', 'BlankTemplateDto');
export const validateIngestTemplatesRequest = makeValidator<IngestTemplatesRequest>('domain-primitives.json', 'IngestTemplatesRequest');
export const validateUpdateBlankTemplateRequest = makeValidator<UpdateBlankTemplateRequest>('domain-primitives.json', 'UpdateBlankTemplateRequest');
export const validateIngestionRunDto = makeValidator<IngestionRunDto>('domain-primitives.json', 'IngestionRunDto');
export const validateBlankTemplateRevisionDto = makeValidator<BlankTemplateRevisionDto>('domain-primitives.json', 'BlankTemplateRevisionDto');
export const validateCatalogSearchRequest = makeValidator<CatalogSearchRequest>('domain-primitives.json', 'CatalogSearchRequest');
export const validateHydrateCatalogFamiliesRequest = makeValidator<HydrateCatalogFamiliesRequest>('domain-primitives.json', 'HydrateCatalogFamiliesRequest');
export const validateIngestRawProductsRequest = makeValidator<IngestRawProductsRequest>('domain-primitives.json', 'IngestRawProductsRequest');
export const validateUpdateRawProductFamilyRequest = makeValidator<UpdateRawProductFamilyRequest>('domain-primitives.json', 'UpdateRawProductFamilyRequest');
export const validateEnrichFamilyPricesRequest = makeValidator<EnrichFamilyPricesRequest>('domain-primitives.json', 'EnrichFamilyPricesRequest');
export const validateRawProductFamilyDto = makeValidator<RawProductFamilyDto>('domain-primitives.json', 'RawProductFamilyDto');
export const validateRawProductIngestionRunDto = makeValidator<RawProductIngestionRunDto>('domain-primitives.json', 'RawProductIngestionRunDto');
export const validateUserProfileDto = makeValidator<UserProfileDto>('auth.json', 'UserProfileDto');
export const validateCreateUserRequest = makeValidator<CreateUserRequest>('auth.json', 'CreateUserRequest');
export const validateUpdateUserRolesRequest = makeValidator<UpdateUserRolesRequest>('auth.json', 'UpdateUserRolesRequest');
export const validateLinkSlackUserRequest = makeValidator<LinkSlackUserRequest>('auth.json', 'LinkSlackUserRequest');
export const validateInternalTokenResponse = makeValidator<InternalTokenResponse>('auth.json', 'InternalTokenResponse');

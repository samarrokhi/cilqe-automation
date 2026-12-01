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
export const validateUserProfileDto = makeValidator<UserProfileDto>('auth.json', 'UserProfileDto');
export const validateCreateUserRequest = makeValidator<CreateUserRequest>('auth.json', 'CreateUserRequest');
export const validateUpdateUserRolesRequest = makeValidator<UpdateUserRolesRequest>('auth.json', 'UpdateUserRolesRequest');
export const validateLinkSlackUserRequest = makeValidator<LinkSlackUserRequest>('auth.json', 'LinkSlackUserRequest');
export const validateInternalTokenResponse = makeValidator<InternalTokenResponse>('auth.json', 'InternalTokenResponse');

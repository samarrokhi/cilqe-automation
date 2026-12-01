/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

import { Ajv, type ErrorObject } from 'ajv';
import addFormatsModule from 'ajv-formats';
import type {
  BlankTemplateDto,
  CreateBlankTemplateRequest,
  PrintArea,
} from './schemas/domain-primitives.js';

const addFormats = addFormatsModule as unknown as (ajv: Ajv) => Ajv;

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
    "BlankTemplateDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name",
        "category",
        "gelatoProductUid",
        "printAreas",
        "baseCostCents",
        "currency",
        "createdAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "category": {
          "type": "string",
          "enum": [
            "mug",
            "t-shirt",
            "hoodie",
            "poster",
            "tote"
          ]
        },
        "gelatoProductUid": {
          "type": "string",
          "minLength": 1
        },
        "printAreas": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/PrintArea"
          }
        },
        "baseCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "CreateBlankTemplateRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name",
        "category",
        "gelatoProductUid",
        "printAreas",
        "baseCostCents",
        "currency"
      ],
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "category": {
          "type": "string",
          "enum": [
            "mug",
            "t-shirt",
            "hoodie",
            "poster",
            "tote"
          ]
        },
        "gelatoProductUid": {
          "type": "string",
          "minLength": 1
        },
        "printAreas": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/PrintArea"
          }
        },
        "baseCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        }
      }
    }
  }
} as const;

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(DOMAIN_PRIMITIVES_SCHEMA, 'domain-primitives.json');

export interface ValidationOutcome<T> {
  ok: boolean;
  data?: T;
  errors?: ErrorObject[];
}

function makeValidator<T>(defName: string) {
  const validate = ajv.getSchema<T>(`domain-primitives.json#/definitions/${defName}`);
  if (!validate) {
    throw new Error(`Missing compiled schema definition: ${defName}`);
  }
  return (input: unknown): ValidationOutcome<T> => {
    if (validate(input)) {
      return { ok: true, data: input as T };
    }
    return { ok: false, errors: validate.errors ?? [] };
  };
}

export const validatePrintArea = makeValidator<PrintArea>('PrintArea');
export const validateBlankTemplateDto = makeValidator<BlankTemplateDto>('BlankTemplateDto');
export const validateCreateBlankTemplateRequest = makeValidator<CreateBlankTemplateRequest>(
  'CreateBlankTemplateRequest',
);

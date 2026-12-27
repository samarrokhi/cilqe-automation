/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */

import { Ajv, type ErrorObject } from 'ajv';
import addFormatsModule from 'ajv-formats';
import type {
  CatalogSearchRequest,
  HydrateCatalogFamiliesRequest,
  CatalogFamilyVariantsRequest,
  CatalogFamilyPrintZonesRequest,
  ResolveSupplierProductRequest,
  CatalogVariantPricesRequest,
  ResolvePrintProfilesRequest,
  UpdateStudioBlankCalibrationRequest,
  PreviewStudioBlankRequest,
  BlankFamilyReadinessRequest,
  CreateMockupRenderJobRequest,
  GenerateGuidedMockupPreviewRequest,
  SynthesizePatternedBlankRequest,
  CreateProductOfferRequest,
  UpdateProductOfferRequest,
  RefreshOfferPricesRequest,
  UpdateOfferPricingRequest,
  UpdateOfferCreativeRequest,
  CreateProductBundleRequest,
  UpdateProductBundleRequest,
  AddBundleItemRequest,
  UpdateBundleItemRequest,
  RefreshBundlePricesRequest,
  UpdateBundlePricingRequest,
  UpdateBundleItemCreativeRequest,
  TransitionOfferStatusRequest,
  CreateProductTemplateRequest,
  UpdateProductTemplateRequest,
  CreateOfferFromTemplateRequest,
  AddTemplateToBundleRequest,
  GenerateCalibrationGridRequest,
  VerifyPrintZoneSampleRequest,
  AdminSpecOverrideRequest,
  CreateProductDraftRequest,
  UpdateProductDraftRequest,
  SubmitReviewDecisionRequest,
  EditAndApproveReviewRequest,
  PublishToShopifyRequest,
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
    "ReviewDecision": {
      "type": "string",
      "enum": [
        "APPROVE",
        "REJECT",
        "REQUEST_CHANGES"
      ]
    },
    "PrintPlacement": {
      "type": "string",
      "enum": [
        "default",
        "back",
        "sleeve_left",
        "sleeve_right",
        "neck_outer",
        "neck_inner"
      ]
    },
    "PrintProfileSource": {
      "type": "string",
      "enum": [
        "DYNAMIC_VARIANT",
        "CATEGORY_FALLBACK"
      ]
    },
    "PrintProfileDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "category",
        "placement",
        "name",
        "widthInches",
        "heightInches",
        "minDpi",
        "bleedMarginPx",
        "safeMarginPx",
        "requireAlpha",
        "defaultFileType"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "name": {
          "type": "string",
          "minLength": 1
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
        "bleedMarginPx": {
          "type": "integer",
          "minimum": 0
        },
        "safeMarginPx": {
          "type": "integer",
          "minimum": 0
        },
        "requireAlpha": {
          "type": "boolean"
        },
        "defaultFileType": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "source": {
          "$ref": "#/definitions/PrintProfileSource"
        },
        "derivationNote": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "ResolvePrintProfileVariantDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalProductUid",
        "dimensions"
      ],
      "properties": {
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string"
        },
        "options": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        },
        "dimensions": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogProductDimensionDto"
          }
        }
      }
    },
    "ResolvePrintProfilesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "variants"
      ],
      "properties": {
        "targetId": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "catalogUid": {
          "type": "string"
        },
        "familyName": {
          "type": "string"
        },
        "printPlacementLabel": {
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
        "variants": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ResolvePrintProfileVariantDto"
          }
        }
      }
    },
    "ResolvePrintProfilesResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "items"
      ],
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/PrintProfileDto"
          }
        }
      }
    },
    "ArtworkPreflightCheckDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "profileId",
        "passed",
        "requiredWidthPx",
        "requiredHeightPx",
        "reasons"
      ],
      "properties": {
        "profileId": {
          "type": "string",
          "minLength": 1
        },
        "passed": {
          "type": "boolean"
        },
        "requiredWidthPx": {
          "type": "integer",
          "minimum": 1
        },
        "requiredHeightPx": {
          "type": "integer",
          "minimum": 1
        },
        "reasons": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "unverifiedSafeMarginApplied": {
          "type": "boolean"
        },
        "hardBorderNearEdgeWarning": {
          "type": "boolean"
        }
      }
    },
    "ArtworkPackageDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "title",
        "contentHash",
        "storageKey",
        "thumbnailKey",
        "mimeType",
        "widthPx",
        "heightPx",
        "hasAlpha",
        "colorSpace",
        "fileSizeBytes",
        "compatibleProfileIds",
        "preflightChecks",
        "uploadedBy",
        "createdAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "storageKey": {
          "type": "string",
          "minLength": 1
        },
        "thumbnailKey": {
          "type": "string",
          "minLength": 1
        },
        "mimeType": {
          "type": "string",
          "enum": [
            "image/png",
            "image/jpeg",
            "image/webp"
          ]
        },
        "widthPx": {
          "type": "integer",
          "minimum": 1
        },
        "heightPx": {
          "type": "integer",
          "minimum": 1
        },
        "hasAlpha": {
          "type": "boolean"
        },
        "colorSpace": {
          "type": "string",
          "minLength": 1
        },
        "fileSizeBytes": {
          "type": "integer",
          "minimum": 1
        },
        "compatibleProfileIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "preflightChecks": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ArtworkPreflightCheckDto"
          }
        },
        "uploadedBy": {
          "type": "string",
          "minLength": 1
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "opaqueBackgroundWarning": {
          "type": "boolean"
        },
        "hardBorderNearEdgeWarning": {
          "type": "boolean"
        }
      }
    },
    "PaginatedArtworkPackagesResponseDto": {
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
            "$ref": "#/definitions/ArtworkPackageDto"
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
    "TextilePattern": {
      "type": "string",
      "enum": [
        "SOLID",
        "HEATHER",
        "GARMENT_DYED",
        "PATTERNED",
        "RIGID"
      ]
    },
    "PatternSubtype": {
      "type": "string",
      "enum": [
        "CONTRAST_TRIM",
        "ALLOVER_REPEAT",
        "ORGANIC_DYE"
      ]
    },
    "ReferencePhotoRole": {
      "type": "string",
      "enum": [
        "PRODUCT_BASE",
        "COLORWAY_EXACT",
        "PATTERN_SWATCH"
      ]
    },
    "GuidedOutputQuality": {
      "type": "string",
      "enum": [
        "STANDARD_2K",
        "HERO_PRO"
      ]
    },
    "ColorwayContrastSpecDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "bodyHex",
        "accentHex",
        "accentZone"
      ],
      "properties": {
        "bodyHex": {
          "type": "string",
          "pattern": "^#[0-9A-Fa-f]{6}$"
        },
        "accentHex": {
          "type": "string",
          "pattern": "^#[0-9A-Fa-f]{6}$"
        },
        "accentZone": {
          "type": "string",
          "enum": [
            "sleeves",
            "collar_cuffs",
            "hood_pocket",
            "panels"
          ]
        }
      }
    },
    "BlankTintMode": {
      "type": "string",
      "enum": [
        "NONE",
        "RECOLOR",
        "SVG"
      ]
    },
    "BlankReadinessStatus": {
      "type": "string",
      "enum": [
        "PHOTOREAL_READY",
        "PARTIAL",
        "SVG_FALLBACK"
      ]
    },
    "BlankInkProfile": {
      "type": "string",
      "enum": [
        "LIGHT",
        "DARK",
        "AUTO"
      ]
    },
    "BlankAssetPackKeysDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "baseImageKey",
        "maskImageKey",
        "displacementMapKey",
        "lightingMapKey"
      ],
      "properties": {
        "baseImageKey": {
          "type": "string",
          "minLength": 1
        },
        "maskImageKey": {
          "type": "string",
          "minLength": 1
        },
        "displacementMapKey": {
          "type": "string",
          "minLength": 1
        },
        "lightingMapKey": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "BlankGeometryCalibrationDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "centerXSlope",
        "centerXIntercept",
        "widthSlope",
        "widthIntercept",
        "refWidthPx",
        "drapeCurveFactor",
        "wrinkleScalePx",
        "inkProfile"
      ],
      "properties": {
        "centerXSlope": {
          "type": "number"
        },
        "centerXIntercept": {
          "type": "number"
        },
        "widthSlope": {
          "type": "number"
        },
        "widthIntercept": {
          "type": "number"
        },
        "refWidthPx": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "drapeCurveFactor": {
          "type": "number",
          "minimum": 0,
          "maximum": 0.2
        },
        "wrinkleScalePx": {
          "type": "number",
          "minimum": 0,
          "maximum": 20
        },
        "inkProfile": {
          "$ref": "#/definitions/BlankInkProfile"
        }
      }
    },
    "StudioPrintZoneDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "xPx",
        "yPx",
        "widthPx",
        "heightPx",
        "rotationDeg"
      ],
      "properties": {
        "xPx": {
          "type": "integer",
          "minimum": 0
        },
        "yPx": {
          "type": "integer",
          "minimum": 0
        },
        "widthPx": {
          "type": "integer",
          "minimum": 1
        },
        "heightPx": {
          "type": "integer",
          "minimum": 1
        },
        "rotationDeg": {
          "type": "number"
        }
      }
    },
    "StudioBlankBaseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "category",
        "view",
        "title",
        "printZone",
        "outputSizePx"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "view": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "printZone": {
          "$ref": "#/definitions/StudioPrintZoneDto"
        },
        "outputSizePx": {
          "type": "integer",
          "minimum": 1
        },
        "blankFamilyKey": {
          "type": [
            "string",
            "null"
          ]
        },
        "textilePattern": {
          "$ref": "#/definitions/TextilePattern"
        },
        "colorSlug": {
          "type": [
            "string",
            "null"
          ]
        },
        "tintMode": {
          "$ref": "#/definitions/BlankTintMode"
        },
        "assetPackKeys": {
          "anyOf": [
            {
              "$ref": "#/definitions/BlankAssetPackKeysDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "geometryCalibration": {
          "anyOf": [
            {
              "$ref": "#/definitions/BlankGeometryCalibrationDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "calibrationVersion": {
          "type": "integer",
          "minimum": 1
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
    "UpdateStudioBlankCalibrationRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "textilePattern": {
          "$ref": "#/definitions/TextilePattern"
        },
        "colorSlug": {
          "type": [
            "string",
            "null"
          ]
        },
        "tintMode": {
          "$ref": "#/definitions/BlankTintMode"
        },
        "printZone": {
          "$ref": "#/definitions/StudioPrintZoneDto"
        },
        "geometryCalibration": {
          "$ref": "#/definitions/BlankGeometryCalibrationDto"
        }
      }
    },
    "PreviewStudioBlankRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "colorHex"
      ],
      "properties": {
        "colorHex": {
          "type": "string",
          "pattern": "^#[0-9A-Fa-f]{6}$"
        },
        "artworkPackageId": {
          "type": "string",
          "minLength": 1
        },
        "xOffsetPx": {
          "type": "integer",
          "minimum": -500,
          "maximum": 500
        },
        "yOffsetPx": {
          "type": "integer",
          "minimum": -500,
          "maximum": 500
        },
        "scale": {
          "type": "number",
          "minimum": 0.25,
          "maximum": 2
        },
        "printZone": {
          "$ref": "#/definitions/StudioPrintZoneDto"
        },
        "geometryCalibration": {
          "$ref": "#/definitions/BlankGeometryCalibrationDto"
        }
      }
    },
    "PreviewStudioBlankResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "previewBase64",
        "mimeType",
        "widthPx",
        "heightPx",
        "resolvedTintMode"
      ],
      "properties": {
        "previewBase64": {
          "type": "string",
          "minLength": 1
        },
        "mimeType": {
          "type": "string",
          "enum": [
            "image/webp",
            "image/png"
          ]
        },
        "widthPx": {
          "type": "integer",
          "minimum": 1
        },
        "heightPx": {
          "type": "integer",
          "minimum": 1
        },
        "resolvedTintMode": {
          "$ref": "#/definitions/BlankTintMode"
        },
        "warning": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "BlankReadinessColorInputDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "colorHex"
      ],
      "properties": {
        "colorHex": {
          "type": "string",
          "minLength": 1
        },
        "colorName": {
          "type": "string"
        },
        "colorSlug": {
          "type": "string"
        },
        "fabricType": {
          "type": "string"
        },
        "textilePattern": {
          "$ref": "#/definitions/TextilePattern"
        }
      }
    },
    "BlankFamilyReadinessInputDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "blankFamilyKey",
        "category"
      ],
      "properties": {
        "blankFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "views": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "colors": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/BlankReadinessColorInputDto"
          }
        }
      }
    },
    "BlankFamilyReadinessRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "families"
      ],
      "properties": {
        "families": {
          "type": "array",
          "minItems": 1,
          "maxItems": 100,
          "items": {
            "$ref": "#/definitions/BlankFamilyReadinessInputDto"
          }
        }
      }
    },
    "BlankColorwayResolutionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "colorHex",
        "inferredPattern",
        "resolvedTier",
        "missingPatternOverride"
      ],
      "properties": {
        "colorHex": {
          "type": "string",
          "minLength": 1
        },
        "colorName": {
          "type": "string"
        },
        "colorSlug": {
          "type": "string"
        },
        "inferredPattern": {
          "$ref": "#/definitions/TextilePattern"
        },
        "resolvedTier": {
          "$ref": "#/definitions/BlankTintMode"
        },
        "resolvedBaseId": {
          "type": [
            "string",
            "null"
          ]
        },
        "missingPatternOverride": {
          "type": "boolean"
        }
      }
    },
    "BlankFamilyReadinessItemDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "blankFamilyKey",
        "category",
        "status",
        "calibratedViews",
        "calibratedPatterns",
        "missingPatternColorSlugs",
        "colorResolutions"
      ],
      "properties": {
        "blankFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "status": {
          "$ref": "#/definitions/BlankReadinessStatus"
        },
        "calibratedViews": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "calibratedPatterns": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/TextilePattern"
          }
        },
        "missingPatternColorSlugs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "colorResolutions": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/BlankColorwayResolutionDto"
          }
        }
      }
    },
    "BlankFamilyReadinessResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "items"
      ],
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/BlankFamilyReadinessItemDto"
          }
        }
      }
    },
    "MockupKind": {
      "type": "string",
      "enum": [
        "STUDIO_2D",
        "AI_LIFESTYLE"
      ]
    },
    "MockupScenePreset": {
      "type": "string",
      "enum": [
        "minimal-studio-model",
        "cafe-tabletop",
        "gallery-wall-frame",
        "urban-streetwear"
      ]
    },
    "MockupAssetDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "jobId",
        "kind",
        "scenePreset",
        "colorHex",
        "view",
        "contentHash",
        "storageKey",
        "mimeType",
        "widthPx",
        "heightPx",
        "offerId",
        "bundleItemId",
        "artworkPackageId",
        "createdAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "jobId": {
          "type": "string",
          "minLength": 1
        },
        "kind": {
          "$ref": "#/definitions/MockupKind"
        },
        "scenePreset": {
          "anyOf": [
            {
              "$ref": "#/definitions/MockupScenePreset"
            },
            {
              "type": "null"
            }
          ]
        },
        "colorHex": {
          "type": "string",
          "pattern": "^#[0-9A-Fa-f]{6}$"
        },
        "view": {
          "type": "string",
          "minLength": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "storageKey": {
          "type": "string",
          "minLength": 1
        },
        "mimeType": {
          "type": "string",
          "enum": [
            "image/webp",
            "image/png",
            "image/jpeg"
          ]
        },
        "widthPx": {
          "type": "integer",
          "minimum": 1
        },
        "heightPx": {
          "type": "integer",
          "minimum": 1
        },
        "offerId": {
          "type": [
            "string",
            "null"
          ]
        },
        "bundleItemId": {
          "type": [
            "string",
            "null"
          ]
        },
        "artworkPackageId": {
          "type": "string",
          "minLength": 1
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "MockupRenderJobStatus": {
      "type": "string",
      "enum": [
        "PENDING",
        "RUNNING",
        "COMPLETED",
        "PARTIAL_SUCCESS",
        "FAILED"
      ]
    },
    "MockupRenderTargetType": {
      "type": "string",
      "enum": [
        "OFFER",
        "BUNDLE_ITEM"
      ]
    },
    "MockupRenderItemResultDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind",
        "colorHex",
        "view",
        "scenePreset",
        "outcome",
        "mockupAssetId",
        "errorCode",
        "errorMessage"
      ],
      "properties": {
        "kind": {
          "$ref": "#/definitions/MockupKind"
        },
        "colorHex": {
          "type": "string"
        },
        "view": {
          "type": "string"
        },
        "scenePreset": {
          "anyOf": [
            {
              "$ref": "#/definitions/MockupScenePreset"
            },
            {
              "type": "null"
            }
          ]
        },
        "outcome": {
          "type": "string",
          "enum": [
            "CREATED",
            "FAILED"
          ]
        },
        "mockupAssetId": {
          "type": [
            "string",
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
    "CreateMockupRenderJobColorDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "colorHex"
      ],
      "properties": {
        "colorHex": {
          "type": "string",
          "pattern": "^#[0-9A-Fa-f]{6}$"
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        },
        "colorName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        },
        "colorSlug": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        },
        "textilePattern": {
          "$ref": "#/definitions/TextilePattern"
        },
        "patternSubtype": {
          "$ref": "#/definitions/PatternSubtype"
        },
        "contrastSpec": {
          "$ref": "#/definitions/ColorwayContrastSpecDto"
        }
      }
    },
    "CreateMockupRenderJobRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "targetType",
        "targetId",
        "category",
        "artworkPackageId",
        "printProfileId",
        "placement",
        "colors"
      ],
      "properties": {
        "targetType": {
          "$ref": "#/definitions/MockupRenderTargetType"
        },
        "targetId": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "blankFamilyKey": {
          "type": [
            "string",
            "null"
          ]
        },
        "artworkPackageId": {
          "type": "string",
          "minLength": 1
        },
        "printProfileId": {
          "type": "string",
          "minLength": 1
        },
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "colors": {
          "type": "array",
          "minItems": 1,
          "maxItems": 36,
          "items": {
            "$ref": "#/definitions/CreateMockupRenderJobColorDto"
          }
        },
        "views": {
          "type": "array",
          "minItems": 1,
          "maxItems": 4,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "xOffsetPx": {
          "type": "integer",
          "minimum": -500,
          "maximum": 500,
          "default": 0
        },
        "yOffsetPx": {
          "type": "integer",
          "minimum": -500,
          "maximum": 500,
          "default": 0
        },
        "scale": {
          "type": "number",
          "minimum": 0.25,
          "maximum": 2,
          "default": 1
        },
        "aiScenePresets": {
          "type": "array",
          "maxItems": 4,
          "items": {
            "$ref": "#/definitions/MockupScenePreset"
          }
        },
        "aiHeroColors": {
          "type": "array",
          "maxItems": 4,
          "items": {
            "type": "string",
            "pattern": "^#[0-9A-Fa-f]{6}$"
          }
        },
        "printProfile": {
          "$ref": "#/definitions/PrintProfileDto"
        },
        "referencePhotoIds": {
          "type": "array",
          "maxItems": 12,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "printSpecIds": {
          "type": "array",
          "maxItems": 8,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "placementNotes": {
          "type": [
            "string",
            "null"
          ]
        },
        "useGuidedAi": {
          "type": "boolean"
        },
        "specProvenance": {
          "$ref": "#/definitions/PrintSpecProvenance"
        },
        "visualCalibration": {
          "anyOf": [
            {
              "$ref": "#/definitions/PrintZoneVisualCalibrationDto"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "MockupRenderJobDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "jobId",
        "workflowId",
        "idempotencyKey",
        "targetType",
        "targetId",
        "status",
        "requestedBy",
        "items",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "jobId": {
          "type": "string",
          "minLength": 1
        },
        "workflowId": {
          "type": "string",
          "minLength": 1
        },
        "idempotencyKey": {
          "type": "string",
          "minLength": 1
        },
        "targetType": {
          "$ref": "#/definitions/MockupRenderTargetType"
        },
        "targetId": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "$ref": "#/definitions/MockupRenderJobStatus"
        },
        "requestedBy": {
          "type": "string",
          "minLength": 1
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/MockupRenderItemResultDto"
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
    "CatalogVariantStatus": {
      "type": "string",
      "enum": [
        "ACTIVE",
        "DEACTIVATED",
        "DEPRECATED",
        "DISCONTINUED"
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
    "CatalogSearchGroupBy": {
      "type": "string",
      "enum": [
        "print_config",
        "physical_blank"
      ]
    },
    "CatalogPrintTechnique": {
      "type": "string",
      "enum": [
        "dtg",
        "embroidery",
        "all"
      ]
    },
    "CatalogSearchSortBy": {
      "type": "string",
      "enum": [
        "default",
        "brand_asc",
        "most_colors",
        "most_variants"
      ]
    },
    "CatalogPrintConfigOptionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "familyKey",
        "printCode",
        "label",
        "isEmbroidery",
        "familyAttributes"
      ],
      "properties": {
        "familyKey": {
          "type": "string",
          "minLength": 1
        },
        "printCode": {
          "type": "string",
          "minLength": 1
        },
        "label": {
          "type": "string",
          "minLength": 1
        },
        "isEmbroidery": {
          "type": "boolean"
        },
        "familyAttributes": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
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
        "groupBy": {
          "$ref": "#/definitions/CatalogSearchGroupBy"
        },
        "printTechnique": {
          "$ref": "#/definitions/CatalogPrintTechnique"
        },
        "search": {
          "type": "string",
          "maxLength": 200
        },
        "sortBy": {
          "$ref": "#/definitions/CatalogSearchSortBy"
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
          "$ref": "#/definitions/CatalogVariantStatus"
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
    "CatalogProductDimensionDto": {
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
    "CatalogVariantDetailDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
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
        "notSupportedCountries"
      ],
      "properties": {
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "$ref": "#/definitions/CatalogVariantStatus"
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
            "$ref": "#/definitions/CatalogProductDimensionDto"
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
        }
      }
    },
    "CatalogFamilyVariantsRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "familyKey",
        "familyAttributes"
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
        }
      }
    },
    "CatalogFamilyVariantsResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "provider",
        "catalogUid",
        "familyKey",
        "familyTitle",
        "inferredCategory",
        "brand",
        "printPlacementLabel",
        "fabricSummary",
        "supplierUrl",
        "familyAttributes",
        "variantAxes",
        "totalVariants",
        "variants"
      ],
      "properties": {
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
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
        "totalVariants": {
          "type": "integer",
          "minimum": 0
        },
        "variants": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogVariantDetailDto"
          }
        },
        "availablePrintConfigs": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogPrintConfigOptionDto"
          }
        }
      }
    },
    "CatalogVariantPriceQuoteDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalProductUid",
        "country",
        "currency",
        "unitCostCents",
        "priceFetchedAt"
      ],
      "properties": {
        "externalProductUid": {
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
        "unitCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "priceFetchedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "CatalogVariantPricesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "productUids",
        "country",
        "currency"
      ],
      "properties": {
        "productUids": {
          "type": "array",
          "minItems": 1,
          "maxItems": 15,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        }
      }
    },
    "CatalogVariantPricesResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "provider",
        "country",
        "currency",
        "quotes",
        "missingProductUids"
      ],
      "properties": {
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "quotes": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/CatalogVariantPriceQuoteDto"
          }
        },
        "missingProductUids": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      }
    },
    "OfferVariantSnapshotDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalProductUid",
        "title",
        "options",
        "colorHex",
        "weightGrams",
        "dimensions",
        "supportedCountries",
        "notSupportedCountries",
        "unitCostCents",
        "currency",
        "priceFetchedAt"
      ],
      "properties": {
        "externalProductUid": {
          "type": "string",
          "minLength": 1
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
            "$ref": "#/definitions/CatalogProductDimensionDto"
          }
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
        "unitCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "priceFetchedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "OfferStatus": {
      "type": "string",
      "enum": [
        "DRAFT",
        "READY_FOR_REVIEW"
      ]
    },
    "OfferPricingStrategy": {
      "type": "string",
      "enum": [
        "UNIFORM",
        "PER_VARIANT"
      ]
    },
    "OfferPricingConfigDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "strategy",
        "uniformRetailPriceCents",
        "variantRetailPrices",
        "estimatedShippingCents",
        "channelFeeBps",
        "fixedChannelFeeCents",
        "targetMinMarginBps"
      ],
      "properties": {
        "strategy": {
          "$ref": "#/definitions/OfferPricingStrategy"
        },
        "uniformRetailPriceCents": {
          "type": [
            "integer",
            "null"
          ],
          "minimum": 1
        },
        "variantRetailPrices": {
          "type": "object",
          "additionalProperties": {
            "type": "integer",
            "minimum": 1
          }
        },
        "estimatedShippingCents": {
          "type": "integer",
          "minimum": 0
        },
        "channelFeeBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5000
        },
        "fixedChannelFeeCents": {
          "type": "integer",
          "minimum": 0
        },
        "targetMinMarginBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9500
        }
      }
    },
    "VariantMarginDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalProductUid",
        "retailPriceCents",
        "unitCostCents",
        "estimatedShippingCents",
        "channelFeeCents",
        "netProfitCents",
        "grossMarginBps",
        "meetsFloor"
      ],
      "properties": {
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "retailPriceCents": {
          "type": "integer",
          "minimum": 1
        },
        "unitCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "estimatedShippingCents": {
          "type": "integer",
          "minimum": 0
        },
        "channelFeeCents": {
          "type": "integer",
          "minimum": 0
        },
        "netProfitCents": {
          "type": "integer"
        },
        "grossMarginBps": {
          "type": "integer"
        },
        "meetsFloor": {
          "type": "boolean"
        }
      }
    },
    "MarginSummaryDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "currency",
        "targetMinMarginBps",
        "minMarginBps",
        "maxMarginBps",
        "minNetProfitCents",
        "maxNetProfitCents",
        "allVariantsMeetFloor",
        "variants"
      ],
      "properties": {
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "targetMinMarginBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9500
        },
        "minMarginBps": {
          "type": "integer"
        },
        "maxMarginBps": {
          "type": "integer"
        },
        "minNetProfitCents": {
          "type": "integer"
        },
        "maxNetProfitCents": {
          "type": "integer"
        },
        "allVariantsMeetFloor": {
          "type": "boolean"
        },
        "variants": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/VariantMarginDto"
          }
        }
      }
    },
    "OfferPlacementBindingDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placement",
        "printProfileId",
        "artworkPackageId",
        "artworkContentHash",
        "xOffsetPx",
        "yOffsetPx",
        "scale"
      ],
      "properties": {
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "printProfileId": {
          "type": "string",
          "minLength": 1
        },
        "artworkPackageId": {
          "type": "string",
          "minLength": 1
        },
        "artworkContentHash": {
          "type": "string",
          "minLength": 1
        },
        "xOffsetPx": {
          "type": "integer",
          "minimum": -500,
          "maximum": 500
        },
        "yOffsetPx": {
          "type": "integer",
          "minimum": -500,
          "maximum": 500
        },
        "scale": {
          "type": "number",
          "minimum": 0.25,
          "maximum": 2
        }
      }
    },
    "OfferCreativeBindingDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placements",
        "mockupAssetIds",
        "primaryMockupAssetId"
      ],
      "properties": {
        "placements": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferPlacementBindingDto"
          }
        },
        "mockupAssetIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "primaryMockupAssetId": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "BundlePricingConfigDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "bundleRetailPriceCents",
        "estimatedShippingCents",
        "channelFeeBps",
        "fixedChannelFeeCents",
        "targetMinMarginBps"
      ],
      "properties": {
        "bundleRetailPriceCents": {
          "type": "integer",
          "minimum": 1
        },
        "estimatedShippingCents": {
          "type": "integer",
          "minimum": 0
        },
        "channelFeeBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5000
        },
        "fixedChannelFeeCents": {
          "type": "integer",
          "minimum": 0
        },
        "targetMinMarginBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9500
        }
      }
    },
    "BundleMarginSummaryDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "currency",
        "targetMinMarginBps",
        "bundleRetailPriceCents",
        "worstCaseUnitCostCents",
        "estimatedShippingCents",
        "channelFeeCents",
        "worstCaseNetProfitCents",
        "worstCaseGrossMarginBps",
        "meetsFloor"
      ],
      "properties": {
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "targetMinMarginBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9500
        },
        "bundleRetailPriceCents": {
          "type": "integer",
          "minimum": 1
        },
        "worstCaseUnitCostCents": {
          "type": "integer",
          "minimum": 0
        },
        "estimatedShippingCents": {
          "type": "integer",
          "minimum": 0
        },
        "channelFeeCents": {
          "type": "integer",
          "minimum": 0
        },
        "worstCaseNetProfitCents": {
          "type": "integer"
        },
        "worstCaseGrossMarginBps": {
          "type": "integer"
        },
        "meetsFloor": {
          "type": "boolean"
        }
      }
    },
    "UpdateOfferPricingRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "strategy",
        "uniformRetailPriceCents",
        "variantRetailPrices",
        "estimatedShippingCents",
        "channelFeeBps",
        "fixedChannelFeeCents",
        "targetMinMarginBps"
      ],
      "properties": {
        "strategy": {
          "$ref": "#/definitions/OfferPricingStrategy"
        },
        "uniformRetailPriceCents": {
          "type": [
            "integer",
            "null"
          ],
          "minimum": 1
        },
        "variantRetailPrices": {
          "type": "object",
          "additionalProperties": {
            "type": "integer",
            "minimum": 1
          }
        },
        "estimatedShippingCents": {
          "type": "integer",
          "minimum": 0
        },
        "channelFeeBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5000
        },
        "fixedChannelFeeCents": {
          "type": "integer",
          "minimum": 0
        },
        "targetMinMarginBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9500
        }
      }
    },
    "UpdateOfferCreativeRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placements",
        "mockupAssetIds",
        "primaryMockupAssetId"
      ],
      "properties": {
        "placements": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferPlacementBindingDto"
          }
        },
        "mockupAssetIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "primaryMockupAssetId": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "UpdateBundlePricingRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "bundleRetailPriceCents",
        "estimatedShippingCents",
        "channelFeeBps",
        "fixedChannelFeeCents",
        "targetMinMarginBps"
      ],
      "properties": {
        "bundleRetailPriceCents": {
          "type": "integer",
          "minimum": 1
        },
        "estimatedShippingCents": {
          "type": "integer",
          "minimum": 0
        },
        "channelFeeBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5000
        },
        "fixedChannelFeeCents": {
          "type": "integer",
          "minimum": 0
        },
        "targetMinMarginBps": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9500
        }
      }
    },
    "UpdateBundleItemCreativeRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placements",
        "mockupAssetIds",
        "primaryMockupAssetId"
      ],
      "properties": {
        "placements": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferPlacementBindingDto"
          }
        },
        "mockupAssetIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "primaryMockupAssetId": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "TransitionOfferStatusRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "status"
      ],
      "properties": {
        "status": {
          "$ref": "#/definitions/OfferStatus"
        }
      }
    },
    "ProductOfferDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "title",
        "status",
        "provider",
        "catalogUid",
        "externalFamilyKey",
        "country",
        "currency",
        "familyName",
        "brand",
        "printPlacementLabel",
        "fabricSummary",
        "familyAttributes",
        "variantAxes",
        "variants",
        "pricing",
        "marginSummary",
        "creativeBinding",
        "createdBy",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "status": {
          "$ref": "#/definitions/OfferStatus"
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "externalFamilyKey": {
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
        "familyName": {
          "type": "string",
          "minLength": 1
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
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        },
        "pricing": {
          "anyOf": [
            {
              "$ref": "#/definitions/OfferPricingConfigDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "marginSummary": {
          "anyOf": [
            {
              "$ref": "#/definitions/MarginSummaryDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "creativeBinding": {
          "anyOf": [
            {
              "$ref": "#/definitions/OfferCreativeBindingDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "productTemplateId": {
          "type": [
            "string",
            "null"
          ]
        },
        "publishingEligibility": {
          "$ref": "#/definitions/PublishingEligibility"
        },
        "unverifiedPrintSpecWarnings": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "adminSpecOverride": {
          "anyOf": [
            {
              "$ref": "#/definitions/AdminSpecOverrideDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "createdBy": {
          "type": "string",
          "minLength": 1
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
    "CreateProductOfferRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "title",
        "provider",
        "catalogUid",
        "externalFamilyKey",
        "country",
        "currency",
        "familyName",
        "familyAttributes",
        "variantAxes",
        "variants"
      ],
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "externalFamilyKey": {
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
        "familyName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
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
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        }
      }
    },
    "UpdateProductOfferRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "variantUids": {
          "type": "array",
          "minItems": 1,
          "items": {
            "type": "string",
            "minLength": 1
          }
        }
      }
    },
    "RefreshOfferPricesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "quotes"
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
        "quotes": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/CatalogVariantPriceQuoteDto"
          }
        }
      }
    },
    "PaginatedProductOffersResponseDto": {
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
            "$ref": "#/definitions/ProductOfferDto"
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
    "ProductBundleItemDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "bundleId",
        "position",
        "label",
        "quantity",
        "provider",
        "catalogUid",
        "externalFamilyKey",
        "familyName",
        "brand",
        "printPlacementLabel",
        "fabricSummary",
        "familyAttributes",
        "variantAxes",
        "variants",
        "creativeBinding",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "bundleId": {
          "type": "string",
          "minLength": 1
        },
        "position": {
          "type": "integer",
          "minimum": 0
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "quantity": {
          "type": "integer",
          "minimum": 1
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "externalFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "familyName": {
          "type": "string",
          "minLength": 1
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
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        },
        "creativeBinding": {
          "anyOf": [
            {
              "$ref": "#/definitions/OfferCreativeBindingDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "productTemplateId": {
          "type": [
            "string",
            "null"
          ]
        },
        "publishingEligibility": {
          "$ref": "#/definitions/PublishingEligibility"
        },
        "unverifiedPrintSpecWarnings": {
          "type": "array",
          "items": {
            "type": "string"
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
    "ProductBundleDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "title",
        "status",
        "country",
        "currency",
        "items",
        "pricing",
        "marginSummary",
        "createdBy",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "status": {
          "$ref": "#/definitions/OfferStatus"
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ProductBundleItemDto"
          }
        },
        "pricing": {
          "anyOf": [
            {
              "$ref": "#/definitions/BundlePricingConfigDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "marginSummary": {
          "anyOf": [
            {
              "$ref": "#/definitions/BundleMarginSummaryDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "publishingEligibility": {
          "$ref": "#/definitions/PublishingEligibility"
        },
        "unverifiedPrintSpecWarnings": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "adminSpecOverride": {
          "anyOf": [
            {
              "$ref": "#/definitions/AdminSpecOverrideDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "createdBy": {
          "type": "string",
          "minLength": 1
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
    "AddBundleItemRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "provider",
        "catalogUid",
        "externalFamilyKey",
        "country",
        "currency",
        "familyName",
        "familyAttributes",
        "variantAxes",
        "variants"
      ],
      "properties": {
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "quantity": {
          "type": "integer",
          "minimum": 1,
          "default": 1
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "externalFamilyKey": {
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
        "familyName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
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
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        }
      }
    },
    "CreateProductBundleRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "title",
        "country",
        "currency"
      ],
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "initialItem": {
          "$ref": "#/definitions/AddBundleItemRequest"
        }
      }
    },
    "UpdateProductBundleRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "title"
      ],
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        }
      }
    },
    "UpdateBundleItemRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "quantity": {
          "type": "integer",
          "minimum": 1
        },
        "variantUids": {
          "type": "array",
          "minItems": 1,
          "items": {
            "type": "string",
            "minLength": 1
          }
        }
      }
    },
    "RefreshBundlePricesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "quotes"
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
        "quotes": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/CatalogVariantPriceQuoteDto"
          }
        }
      }
    },
    "PaginatedProductBundlesResponseDto": {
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
            "$ref": "#/definitions/ProductBundleDto"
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
    "CilqeProductTemplateStatus": {
      "type": "string",
      "enum": [
        "DRAFT",
        "ACTIVE",
        "ARCHIVED"
      ]
    },
    "SizeGuideUnit": {
      "type": "string",
      "enum": [
        "cm",
        "in"
      ]
    },
    "PrintSpecParseConfidence": {
      "type": "string",
      "enum": [
        "HIGH",
        "MEDIUM",
        "LOW"
      ]
    },
    "TemplateVariantSnapshotDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "externalProductUid",
        "title",
        "options",
        "colorHex",
        "weightGrams",
        "dimensions",
        "supportedCountries",
        "notSupportedCountries"
      ],
      "properties": {
        "externalProductUid": {
          "type": "string",
          "minLength": 1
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
            "$ref": "#/definitions/CatalogProductDimensionDto"
          }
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
        }
      }
    },
    "PrintSpecExtractedAreaDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placement",
        "widthInches",
        "heightInches",
        "widthCm",
        "heightCm",
        "requiredWidthPx",
        "requiredHeightPx",
        "minDpi",
        "confidence"
      ],
      "properties": {
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "label": {
          "type": "string",
          "minLength": 1
        },
        "widthInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "heightInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "widthCm": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "heightCm": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "requiredWidthPx": {
          "type": "integer",
          "minimum": 1
        },
        "requiredHeightPx": {
          "type": "integer",
          "minimum": 1
        },
        "minDpi": {
          "type": "integer",
          "minimum": 72
        },
        "confidence": {
          "$ref": "#/definitions/PrintSpecParseConfidence"
        }
      }
    },
    "PrintSpecDocumentDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "contentHash",
        "sourceFilename",
        "sourceMimeType",
        "pageCount",
        "previewStorageKey",
        "previewUrl",
        "detectedAreas",
        "confidence",
        "parserNotes",
        "createdBy",
        "createdAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "sourceFilename": {
          "type": "string",
          "minLength": 1
        },
        "sourceMimeType": {
          "type": "string",
          "minLength": 1
        },
        "pageCount": {
          "type": "integer",
          "minimum": 1
        },
        "previewStorageKey": {
          "type": "string",
          "minLength": 1
        },
        "previewUrl": {
          "type": "string",
          "minLength": 1
        },
        "detectedAreas": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/PrintSpecExtractedAreaDto"
          }
        },
        "confidence": {
          "$ref": "#/definitions/PrintSpecParseConfidence"
        },
        "parserNotes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "category": {
          "anyOf": [
            {
              "$ref": "#/definitions/BlankCategory"
            },
            {
              "type": "null"
            }
          ]
        },
        "manufacturer": {
          "type": [
            "string",
            "null"
          ]
        },
        "manufacturerSku": {
          "type": [
            "string",
            "null"
          ]
        },
        "catalogUid": {
          "type": [
            "string",
            "null"
          ]
        },
        "blankFamilyKey": {
          "type": [
            "string",
            "null"
          ]
        },
        "createdBy": {
          "type": "string",
          "minLength": 1
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "ProductTemplateDetailsDto": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "description": {
          "type": "string"
        },
        "bulletHighlights": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "fitSummary": {
          "type": "string"
        },
        "careInstructions": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "tags": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "skuPrefix": {
          "type": "string"
        }
      }
    },
    "ProductSizeGuideRowDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "label",
        "values"
      ],
      "properties": {
        "label": {
          "type": "string",
          "minLength": 1
        },
        "values": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        }
      }
    },
    "ProductSizeGuideDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "unit",
        "columns",
        "rows"
      ],
      "properties": {
        "unit": {
          "$ref": "#/definitions/SizeGuideUnit"
        },
        "columns": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "rows": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ProductSizeGuideRowDto"
          }
        },
        "diagramDataUrl": {
          "type": [
            "string",
            "null"
          ]
        },
        "notes": {
          "type": [
            "string",
            "null"
          ]
        }
      }
    },
    "ProductTemplatePrintZoneDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placement",
        "view",
        "widthInches",
        "heightInches",
        "minDpi",
        "studioBlankBaseIds"
      ],
      "properties": {
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "view": {
          "type": "string",
          "minLength": 1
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
        "printSpecId": {
          "type": [
            "string",
            "null"
          ]
        },
        "printSpecPreviewUrl": {
          "type": [
            "string",
            "null"
          ]
        },
        "printSpecIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "referencePhotoIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "placementNotes": {
          "type": [
            "string",
            "null"
          ]
        },
        "studioBlankBaseIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "specProvenance": {
          "$ref": "#/definitions/PrintSpecProvenance"
        },
        "riskTier": {
          "$ref": "#/definitions/PrintSpecRiskTier"
        },
        "visualCalibration": {
          "anyOf": [
            {
              "$ref": "#/definitions/PrintZoneVisualCalibrationDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "inheritedFromSpecId": {
          "type": [
            "string",
            "null"
          ]
        },
        "latestSampleVerification": {
          "anyOf": [
            {
              "$ref": "#/definitions/SampleVerificationRecordDto"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "CilqeProductTemplateDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "title",
        "status",
        "wizardStep",
        "category",
        "provider",
        "catalogUid",
        "externalFamilyKey",
        "familyName",
        "brand",
        "printPlacementLabel",
        "fabricSummary",
        "familyAttributes",
        "variantAxes",
        "variants",
        "details",
        "sizeGuide",
        "printZones",
        "studioBlankBaseIds",
        "createdBy",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "slug": {
          "type": [
            "string",
            "null"
          ]
        },
        "status": {
          "$ref": "#/definitions/CilqeProductTemplateStatus"
        },
        "wizardStep": {
          "type": "integer",
          "minimum": 1,
          "maximum": 5
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "externalFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "familyName": {
          "type": "string",
          "minLength": 1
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
        "variants": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/TemplateVariantSnapshotDto"
          }
        },
        "details": {
          "$ref": "#/definitions/ProductTemplateDetailsDto"
        },
        "sizeGuide": {
          "$ref": "#/definitions/ProductSizeGuideDto"
        },
        "printZones": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ProductTemplatePrintZoneDto"
          }
        },
        "studioBlankBaseIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "referencePhotoIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "printSpecIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "publishingEligibility": {
          "$ref": "#/definitions/PublishingEligibility"
        },
        "unverifiedPrintSpecWarnings": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "adminSpecOverride": {
          "anyOf": [
            {
              "$ref": "#/definitions/AdminSpecOverrideDto"
            },
            {
              "type": "null"
            }
          ]
        },
        "createdBy": {
          "type": "string",
          "minLength": 1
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
    "PaginatedProductTemplatesResponseDto": {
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
            "$ref": "#/definitions/CilqeProductTemplateDto"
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
    "CreateProductTemplateRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "title",
        "provider",
        "catalogUid",
        "externalFamilyKey",
        "familyName"
      ],
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "slug": {
          "type": [
            "string",
            "null"
          ]
        },
        "status": {
          "$ref": "#/definitions/CilqeProductTemplateStatus"
        },
        "wizardStep": {
          "type": "integer",
          "minimum": 1,
          "maximum": 5
        },
        "category": {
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
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "externalFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "familyName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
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
        "variants": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/TemplateVariantSnapshotDto"
          }
        },
        "details": {
          "$ref": "#/definitions/ProductTemplateDetailsDto"
        },
        "sizeGuide": {
          "$ref": "#/definitions/ProductSizeGuideDto"
        },
        "printZones": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ProductTemplatePrintZoneDto"
          }
        },
        "studioBlankBaseIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "referencePhotoIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "printSpecIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        }
      }
    },
    "UpdateProductTemplateRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "slug": {
          "type": [
            "string",
            "null"
          ]
        },
        "status": {
          "$ref": "#/definitions/CilqeProductTemplateStatus"
        },
        "wizardStep": {
          "type": "integer",
          "minimum": 1,
          "maximum": 5
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "familyName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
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
        "variants": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/TemplateVariantSnapshotDto"
          }
        },
        "details": {
          "$ref": "#/definitions/ProductTemplateDetailsDto"
        },
        "sizeGuide": {
          "$ref": "#/definitions/ProductSizeGuideDto"
        },
        "printZones": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ProductTemplatePrintZoneDto"
          }
        },
        "studioBlankBaseIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "referencePhotoIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "printSpecIds": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        }
      }
    },
    "CreateOfferFromTemplateRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "variants"
      ],
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        }
      }
    },
    "AddTemplateToBundleRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "country",
        "currency",
        "variants"
      ],
      "properties": {
        "bundleId": {
          "type": "string",
          "minLength": 1
        },
        "newBundleTitle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "quantity": {
          "type": "integer",
          "minimum": 1
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        }
      }
    },
    "ProductReferencePhotoDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "blankFamilyKey",
        "category",
        "view",
        "label",
        "contentHash",
        "storageKey",
        "mimeType",
        "widthPx",
        "heightPx",
        "imageUrl",
        "createdBy",
        "createdAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "blankFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "view": {
          "type": "string",
          "minLength": 1
        },
        "label": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "notes": {
          "type": [
            "string",
            "null"
          ]
        },
        "colorSlug": {
          "type": [
            "string",
            "null"
          ]
        },
        "textilePattern": {
          "anyOf": [
            {
              "$ref": "#/definitions/TextilePattern"
            },
            {
              "type": "null"
            }
          ]
        },
        "patternSubtype": {
          "anyOf": [
            {
              "$ref": "#/definitions/PatternSubtype"
            },
            {
              "type": "null"
            }
          ]
        },
        "photoRole": {
          "$ref": "#/definitions/ReferencePhotoRole"
        },
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "storageKey": {
          "type": "string",
          "minLength": 1
        },
        "mimeType": {
          "type": "string",
          "enum": [
            "image/png",
            "image/jpeg",
            "image/webp"
          ]
        },
        "widthPx": {
          "type": "integer",
          "minimum": 1
        },
        "heightPx": {
          "type": "integer",
          "minimum": 1
        },
        "imageUrl": {
          "type": "string",
          "minLength": 1
        },
        "createdBy": {
          "type": "string",
          "minLength": 1
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "GenerateGuidedMockupPreviewRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "category",
        "view",
        "placement",
        "artworkPackageId",
        "referencePhotoIds"
      ],
      "properties": {
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "view": {
          "type": "string",
          "minLength": 1
        },
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "artworkPackageId": {
          "type": "string",
          "minLength": 1
        },
        "referencePhotoIds": {
          "type": "array",
          "minItems": 1,
          "maxItems": 8,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "printSpecIds": {
          "type": "array",
          "maxItems": 6,
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "widthInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "heightInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "placementNotes": {
          "type": [
            "string",
            "null"
          ]
        },
        "colorHex": {
          "type": "string",
          "pattern": "^#[0-9A-Fa-f]{6}$"
        },
        "colorName": {
          "type": "string",
          "maxLength": 100
        },
        "colorSlug": {
          "type": "string",
          "maxLength": 100
        },
        "textilePattern": {
          "$ref": "#/definitions/TextilePattern"
        },
        "patternSubtype": {
          "$ref": "#/definitions/PatternSubtype"
        },
        "contrastSpec": {
          "$ref": "#/definitions/ColorwayContrastSpecDto"
        },
        "outputQuality": {
          "$ref": "#/definitions/GuidedOutputQuality"
        },
        "scenePreset": {
          "anyOf": [
            {
              "$ref": "#/definitions/MockupScenePreset"
            },
            {
              "type": "null"
            }
          ]
        },
        "customPrompt": {
          "type": "string",
          "maxLength": 500
        },
        "specProvenance": {
          "$ref": "#/definitions/PrintSpecProvenance"
        },
        "visualCalibration": {
          "anyOf": [
            {
              "$ref": "#/definitions/PrintZoneVisualCalibrationDto"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "GenerateGuidedMockupPreviewResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "previewBase64",
        "mimeType",
        "widthPx",
        "heightPx",
        "view",
        "placement",
        "referencePhotoCount",
        "printGuideCount",
        "engine"
      ],
      "properties": {
        "previewBase64": {
          "type": "string"
        },
        "mimeType": {
          "type": "string",
          "enum": [
            "image/webp",
            "image/png"
          ]
        },
        "widthPx": {
          "type": "integer",
          "minimum": 1
        },
        "heightPx": {
          "type": "integer",
          "minimum": 1
        },
        "view": {
          "type": "string",
          "minLength": 1
        },
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "referencePhotoCount": {
          "type": "integer",
          "minimum": 1
        },
        "printGuideCount": {
          "type": "integer",
          "minimum": 0
        },
        "engine": {
          "type": "string",
          "enum": [
            "GEMINI_MULTIMODAL",
            "GEMINI_MOCK"
          ]
        },
        "notes": {
          "type": [
            "string",
            "null"
          ]
        },
        "usedSyntheticGuide": {
          "type": "boolean"
        }
      }
    },
    "SynthesizePatternedBlankRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "blankFamilyKey",
        "category",
        "view",
        "baseReferencePhotoId",
        "colorSlug",
        "colorName",
        "textilePattern"
      ],
      "properties": {
        "blankFamilyKey": {
          "type": "string",
          "minLength": 1
        },
        "category": {
          "$ref": "#/definitions/BlankCategory"
        },
        "view": {
          "type": "string",
          "minLength": 1
        },
        "baseReferencePhotoId": {
          "type": "string",
          "minLength": 1
        },
        "swatchReferencePhotoId": {
          "type": [
            "string",
            "null"
          ]
        },
        "colorSlug": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        },
        "colorName": {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        },
        "colorHex": {
          "type": "string",
          "pattern": "^#[0-9A-Fa-f]{6}$"
        },
        "textilePattern": {
          "$ref": "#/definitions/TextilePattern"
        },
        "patternSubtype": {
          "$ref": "#/definitions/PatternSubtype"
        },
        "contrastSpec": {
          "$ref": "#/definitions/ColorwayContrastSpecDto"
        },
        "outputQuality": {
          "$ref": "#/definitions/GuidedOutputQuality"
        },
        "customPrompt": {
          "type": "string",
          "maxLength": 500
        },
        "specProvenance": {
          "$ref": "#/definitions/PrintSpecProvenance"
        },
        "visualCalibration": {
          "anyOf": [
            {
              "$ref": "#/definitions/PrintZoneVisualCalibrationDto"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "SynthesizePatternedBlankResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "photo",
        "engine",
        "replayed"
      ],
      "properties": {
        "photo": {
          "$ref": "#/definitions/ProductReferencePhotoDto"
        },
        "engine": {
          "type": "string",
          "enum": [
            "GEMINI_MULTIMODAL",
            "GEMINI_MOCK"
          ]
        },
        "replayed": {
          "type": "boolean"
        }
      }
    },
    "SupplierPrintZoneDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "placement",
        "view",
        "label",
        "sourceCodes",
        "includedInSelectedFamily"
      ],
      "properties": {
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "view": {
          "type": "string",
          "minLength": 1
        },
        "label": {
          "type": "string",
          "minLength": 1
        },
        "sourceCodes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "includedInSelectedFamily": {
          "type": "boolean"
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
        }
      }
    },
    "CatalogFamilyPrintZonesRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "familyKey"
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
    "CatalogFamilyPrintZonesResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "provider",
        "catalogUid",
        "familyKey",
        "zones"
      ],
      "properties": {
        "provider": {
          "$ref": "#/definitions/ProviderId"
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "familyKey": {
          "type": "string",
          "minLength": 1
        },
        "zones": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/SupplierPrintZoneDto"
          }
        }
      }
    },
    "ResolveSupplierProductRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "productUid"
      ],
      "properties": {
        "productUid": {
          "type": "string",
          "minLength": 1
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "PrintSpecRiskTier": {
      "type": "string",
      "enum": [
        "TIER_1_PLATEN",
        "TIER_2_GEOMETRY",
        "TIER_3_STRUCTURAL"
      ]
    },
    "PrintSpecProvenance": {
      "type": "string",
      "enum": [
        "SUPPLIER_GUIDE",
        "SAMPLE_VERIFIED",
        "MANUFACTURER_SKU_INHERITED",
        "DYNAMIC_DIMENSIONS",
        "VISUAL_CALIBRATED",
        "MANUAL_ESTIMATE",
        "CATEGORY_FALLBACK"
      ]
    },
    "PrintAnchorMode": {
      "type": "string",
      "enum": [
        "TOP_CENTER",
        "CENTER",
        "BOTTOM_CENTER",
        "FULL_WRAP"
      ]
    },
    "PrintExclusionZoneKind": {
      "type": "string",
      "enum": [
        "COLLAR",
        "POCKET",
        "SEAM",
        "HANDLE",
        "CAMERA_CUTOUT",
        "RIM",
        "CUSTOM"
      ]
    },
    "NormalizedPrintRegionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "xNorm",
        "yNorm",
        "widthNorm",
        "heightNorm",
        "anchorMode"
      ],
      "properties": {
        "xNorm": {
          "type": "number",
          "minimum": 0,
          "exclusiveMaximum": 1
        },
        "yNorm": {
          "type": "number",
          "minimum": 0,
          "exclusiveMaximum": 1
        },
        "widthNorm": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 1
        },
        "heightNorm": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 1
        },
        "rotationDeg": {
          "type": "number",
          "minimum": -45,
          "maximum": 45
        },
        "anchorMode": {
          "$ref": "#/definitions/PrintAnchorMode"
        }
      }
    },
    "PrintExclusionZoneDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind",
        "xNorm",
        "yNorm",
        "widthNorm",
        "heightNorm"
      ],
      "properties": {
        "kind": {
          "$ref": "#/definitions/PrintExclusionZoneKind"
        },
        "label": {
          "type": [
            "string",
            "null"
          ],
          "maxLength": 80
        },
        "xNorm": {
          "type": "number",
          "minimum": 0,
          "exclusiveMaximum": 1
        },
        "yNorm": {
          "type": "number",
          "minimum": 0,
          "exclusiveMaximum": 1
        },
        "widthNorm": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 1
        },
        "heightNorm": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 1
        }
      }
    },
    "PrintZoneVisualCalibrationDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "referencePhotoId",
        "region",
        "updatedAt"
      ],
      "properties": {
        "referencePhotoId": {
          "type": "string",
          "minLength": 1
        },
        "region": {
          "$ref": "#/definitions/NormalizedPrintRegionDto"
        },
        "exclusionZones": {
          "type": "array",
          "maxItems": 8,
          "items": {
            "$ref": "#/definitions/PrintExclusionZoneDto"
          }
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "ResolveSupplierProductResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "matchedProductUid",
        "catalogUid",
        "fallbackSingleVariant",
        "family"
      ],
      "properties": {
        "matchedProductUid": {
          "type": "string",
          "minLength": 1
        },
        "catalogUid": {
          "type": "string",
          "minLength": 1
        },
        "fallbackSingleVariant": {
          "type": "boolean"
        },
        "family": {
          "$ref": "#/definitions/CatalogFamilyVariantsResponseDto"
        }
      }
    },
    "PrintSpecMatchConfidence": {
      "type": "string",
      "enum": [
        "EXACT_MANUFACTURER_SKU",
        "SAME_FAMILY",
        "EQUIVALENT_CATEGORY_DIMENSIONS"
      ]
    },
    "PublishingEligibility": {
      "type": "string",
      "enum": [
        "LIVE_READY",
        "SAMPLE_ONLY",
        "BLOCKED"
      ]
    },
    "PrintSpecSuggestionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "spec",
        "matchConfidence",
        "matchReason"
      ],
      "properties": {
        "spec": {
          "$ref": "#/definitions/PrintSpecDocumentDto"
        },
        "matchConfidence": {
          "$ref": "#/definitions/PrintSpecMatchConfidence"
        },
        "matchReason": {
          "type": "string",
          "minLength": 1
        }
      }
    },
    "PrintSpecSuggestionsResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "items"
      ],
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/PrintSpecSuggestionDto"
          }
        }
      }
    },
    "GenerateCalibrationGridRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "widthInches",
        "heightInches"
      ],
      "properties": {
        "widthInches": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 100
        },
        "heightInches": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 100
        },
        "minDpi": {
          "type": "integer",
          "minimum": 300,
          "maximum": 600
        },
        "bleedMarginPx": {
          "type": "integer",
          "minimum": 0,
          "maximum": 1000
        },
        "safeMarginPx": {
          "type": "integer",
          "minimum": 0,
          "maximum": 2000
        },
        "requireAlpha": {
          "type": "boolean"
        },
        "label": {
          "type": [
            "string",
            "null"
          ],
          "maxLength": 120
        }
      }
    },
    "CalibrationGridResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "contentHash",
        "storageKey",
        "imageUrl",
        "widthPx",
        "heightPx",
        "dpi",
        "requireAlpha"
      ],
      "properties": {
        "contentHash": {
          "type": "string",
          "minLength": 1
        },
        "storageKey": {
          "type": "string",
          "minLength": 1
        },
        "imageUrl": {
          "type": "string",
          "minLength": 1
        },
        "widthPx": {
          "type": "integer",
          "minimum": 1
        },
        "heightPx": {
          "type": "integer",
          "minimum": 1
        },
        "dpi": {
          "type": "integer",
          "minimum": 300
        },
        "requireAlpha": {
          "type": "boolean"
        }
      }
    },
    "SampleVerificationRecordDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "productTemplateId",
        "placement",
        "measuredWidthInches",
        "measuredHeightInches",
        "verifiedBy",
        "verifiedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "productTemplateId": {
          "type": "string",
          "minLength": 1
        },
        "placement": {
          "$ref": "#/definitions/PrintPlacement"
        },
        "sampleOrderRef": {
          "type": [
            "string",
            "null"
          ]
        },
        "measuredWidthInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "measuredHeightInches": {
          "type": "number",
          "exclusiveMinimum": 0
        },
        "topOffsetInches": {
          "type": [
            "number",
            "null"
          ],
          "minimum": 0
        },
        "horizontalDriftMm": {
          "type": [
            "number",
            "null"
          ]
        },
        "bleedObservedMm": {
          "type": [
            "number",
            "null"
          ],
          "minimum": 0
        },
        "samplePhotoReferenceId": {
          "type": [
            "string",
            "null"
          ]
        },
        "notes": {
          "type": [
            "string",
            "null"
          ]
        },
        "verifiedBy": {
          "type": "string",
          "minLength": 1
        },
        "verifiedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "VerifyPrintZoneSampleRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "measuredWidthInches",
        "measuredHeightInches"
      ],
      "properties": {
        "sampleOrderRef": {
          "type": [
            "string",
            "null"
          ],
          "maxLength": 120
        },
        "measuredWidthInches": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 200
        },
        "measuredHeightInches": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 200
        },
        "topOffsetInches": {
          "type": [
            "number",
            "null"
          ],
          "minimum": 0,
          "maximum": 100
        },
        "horizontalDriftMm": {
          "type": [
            "number",
            "null"
          ],
          "minimum": -500,
          "maximum": 500
        },
        "bleedObservedMm": {
          "type": [
            "number",
            "null"
          ],
          "minimum": 0,
          "maximum": 100
        },
        "samplePhotoReferenceId": {
          "type": [
            "string",
            "null"
          ],
          "maxLength": 120
        },
        "notes": {
          "type": [
            "string",
            "null"
          ],
          "maxLength": 1000
        }
      }
    },
    "VerifyPrintZoneSampleResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "template",
        "verification"
      ],
      "properties": {
        "template": {
          "$ref": "#/definitions/CilqeProductTemplateDto"
        },
        "verification": {
          "$ref": "#/definitions/SampleVerificationRecordDto"
        }
      }
    },
    "SampleVerificationsListResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "items"
      ],
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/SampleVerificationRecordDto"
          }
        }
      }
    },
    "AdminSpecOverrideDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "reason",
        "approvedBy",
        "approvedAt",
        "riskTier"
      ],
      "properties": {
        "reason": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500
        },
        "approvedBy": {
          "type": "string",
          "minLength": 1
        },
        "approvedAt": {
          "type": "string",
          "format": "date-time"
        },
        "riskTier": {
          "type": "string",
          "enum": [
            "TIER_2_GEOMETRY"
          ]
        }
      }
    },
    "AdminSpecOverrideRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "reason"
      ],
      "properties": {
        "reason": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500
        }
      }
    },
    "ReviewStatus": {
      "type": "string",
      "enum": [
        "PENDING_REVIEW",
        "APPROVED",
        "REJECTED",
        "CHANGES_REQUESTED"
      ]
    },
    "ReviewDecisionType": {
      "type": "string",
      "enum": [
        "APPROVE",
        "REJECT",
        "REQUEST_CHANGES"
      ]
    },
    "ReviewDecisionSource": {
      "type": "string",
      "enum": [
        "DASHBOARD",
        "SLACK"
      ]
    },
    "RejectionReasonCode": {
      "type": "string",
      "enum": [
        "LOW_DPI_OR_BLURRY",
        "MISALIGNED_PRINT_ZONE",
        "COLOR_OR_MOCKUP_DEFECT",
        "UNSAFE_MARGIN",
        "COPY_OR_BRAND_VOICE",
        "MISSING_SIZE_GUIDE",
        "IP_OR_TRADEMARK_RISK",
        "PRINT_SPEC_UNVERIFIED",
        "OTHER"
      ]
    },
    "PublishTargetStatus": {
      "type": "string",
      "enum": [
        "DRAFT",
        "ACTIVE"
      ]
    },
    "PublishJobStatus": {
      "type": "string",
      "enum": [
        "PENDING",
        "RUNNING",
        "COMPLETED",
        "FAILED"
      ]
    },
    "StorefrontListingCopyDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "seoTitle",
        "metaDescription",
        "handle",
        "descriptionHtml",
        "bulletHighlights",
        "careInstructions",
        "tags",
        "collections"
      ],
      "properties": {
        "seoTitle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 70
        },
        "metaDescription": {
          "type": "string",
          "minLength": 1,
          "maxLength": 160
        },
        "handle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120,
          "pattern": "^[a-z0-9]+(?:-[a-z0-9]+)*$"
        },
        "descriptionHtml": {
          "type": "string",
          "minLength": 1
        },
        "bulletHighlights": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "fitSummary": {
          "type": [
            "string",
            "null"
          ]
        },
        "careInstructions": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "tags": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "collections": {
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "productType": {
          "type": [
            "string",
            "null"
          ]
        },
        "vendor": {
          "type": [
            "string",
            "null"
          ]
        },
        "sizeGuide": {
          "anyOf": [
            {
              "$ref": "#/definitions/ProductSizeGuideDto"
            },
            {
              "type": "null"
            }
          ]
        }
      }
    },
    "ProductDraftDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "offerId",
        "version",
        "contentHash",
        "reviewId",
        "reviewStatus",
        "title",
        "listingCopy",
        "country",
        "currency",
        "variants",
        "pricing",
        "marginSummary",
        "creativeBinding",
        "publishingEligibility",
        "unverifiedPrintSpecWarnings",
        "skuPrefix",
        "seoWarnings",
        "createdBy",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "offerId": {
          "type": "string",
          "minLength": 1
        },
        "productTemplateId": {
          "type": [
            "string",
            "null"
          ]
        },
        "version": {
          "type": "integer",
          "minimum": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 64,
          "maxLength": 64
        },
        "reviewId": {
          "type": "string",
          "minLength": 1
        },
        "reviewStatus": {
          "$ref": "#/definitions/ReviewStatus"
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "listingCopy": {
          "$ref": "#/definitions/StorefrontListingCopyDto"
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "familyName": {
          "type": [
            "string",
            "null"
          ]
        },
        "brand": {
          "type": [
            "string",
            "null"
          ]
        },
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        },
        "pricing": {
          "$ref": "#/definitions/OfferPricingConfigDto"
        },
        "marginSummary": {
          "$ref": "#/definitions/MarginSummaryDto"
        },
        "creativeBinding": {
          "$ref": "#/definitions/OfferCreativeBindingDto"
        },
        "publishingEligibility": {
          "$ref": "#/definitions/PublishingEligibility"
        },
        "unverifiedPrintSpecWarnings": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "skuPrefix": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        },
        "seoWarnings": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "createdBy": {
          "type": "string",
          "minLength": 1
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
    "CreateProductDraftRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "offerId",
        "title",
        "listingCopy",
        "country",
        "currency",
        "variants",
        "pricing",
        "marginSummary",
        "creativeBinding",
        "publishingEligibility",
        "skuPrefix"
      ],
      "properties": {
        "offerId": {
          "type": "string",
          "minLength": 1
        },
        "productTemplateId": {
          "type": [
            "string",
            "null"
          ]
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "listingCopy": {
          "$ref": "#/definitions/StorefrontListingCopyDto"
        },
        "country": {
          "type": "string",
          "pattern": "^[A-Z]{2}$"
        },
        "currency": {
          "type": "string",
          "pattern": "^[A-Z]{3}$"
        },
        "familyName": {
          "type": [
            "string",
            "null"
          ]
        },
        "brand": {
          "type": [
            "string",
            "null"
          ]
        },
        "variants": {
          "type": "array",
          "minItems": 1,
          "items": {
            "$ref": "#/definitions/OfferVariantSnapshotDto"
          }
        },
        "pricing": {
          "$ref": "#/definitions/OfferPricingConfigDto"
        },
        "marginSummary": {
          "$ref": "#/definitions/MarginSummaryDto"
        },
        "creativeBinding": {
          "$ref": "#/definitions/OfferCreativeBindingDto"
        },
        "publishingEligibility": {
          "$ref": "#/definitions/PublishingEligibility"
        },
        "unverifiedPrintSpecWarnings": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "skuPrefix": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        }
      }
    },
    "UpdateProductDraftRequest": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "listingCopy": {
          "$ref": "#/definitions/StorefrontListingCopyDto"
        },
        "skuPrefix": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        }
      }
    },
    "PaginatedProductDraftsResponseDto": {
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
            "$ref": "#/definitions/ProductDraftDto"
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
    "ReviewItemDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "reviewId",
        "draftId",
        "offerId",
        "title",
        "currentVersion",
        "currentContentHash",
        "status",
        "triagePriority",
        "publishingEligibility",
        "minMarginBps",
        "submittedBy",
        "submittedAt",
        "updatedAt"
      ],
      "properties": {
        "reviewId": {
          "type": "string",
          "minLength": 1
        },
        "draftId": {
          "type": "string",
          "minLength": 1
        },
        "offerId": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "currentVersion": {
          "type": "integer",
          "minimum": 1
        },
        "currentContentHash": {
          "type": "string",
          "minLength": 64,
          "maxLength": 64
        },
        "status": {
          "$ref": "#/definitions/ReviewStatus"
        },
        "triagePriority": {
          "type": "integer",
          "minimum": 0
        },
        "publishingEligibility": {
          "$ref": "#/definitions/PublishingEligibility"
        },
        "minMarginBps": {
          "type": "integer"
        },
        "submittedBy": {
          "type": "string",
          "minLength": 1
        },
        "submittedAt": {
          "type": "string",
          "format": "date-time"
        },
        "updatedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "ReviewDecisionDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "reviewId",
        "version",
        "contentHash",
        "decision",
        "source",
        "reasonCodes",
        "reviewerId",
        "reviewerRoles",
        "decidedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "reviewId": {
          "type": "string",
          "minLength": 1
        },
        "version": {
          "type": "integer",
          "minimum": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 64,
          "maxLength": 64
        },
        "decision": {
          "$ref": "#/definitions/ReviewDecisionType"
        },
        "source": {
          "$ref": "#/definitions/ReviewDecisionSource"
        },
        "reasonCodes": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/RejectionReasonCode"
          }
        },
        "notes": {
          "type": [
            "string",
            "null"
          ]
        },
        "reviewerId": {
          "type": "string",
          "minLength": 1
        },
        "reviewerRoles": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "dwellMs": {
          "type": [
            "integer",
            "null"
          ],
          "minimum": 0
        },
        "decidedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "ReviewDetailDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "review",
        "draft",
        "decisions"
      ],
      "properties": {
        "review": {
          "$ref": "#/definitions/ReviewItemDto"
        },
        "draft": {
          "$ref": "#/definitions/ProductDraftDto"
        },
        "decisions": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ReviewDecisionDto"
          }
        }
      }
    },
    "SubmitReviewDecisionRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "expectedVersion",
        "expectedContentHash",
        "decision"
      ],
      "properties": {
        "expectedVersion": {
          "type": "integer",
          "minimum": 1
        },
        "expectedContentHash": {
          "type": "string",
          "minLength": 64,
          "maxLength": 64
        },
        "decision": {
          "$ref": "#/definitions/ReviewDecisionType"
        },
        "reasonCodes": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/RejectionReasonCode"
          }
        },
        "notes": {
          "type": [
            "string",
            "null"
          ],
          "maxLength": 2000
        },
        "dwellMs": {
          "type": [
            "integer",
            "null"
          ],
          "minimum": 0
        }
      }
    },
    "EditAndApproveReviewRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "expectedVersion",
        "expectedContentHash",
        "listingCopy"
      ],
      "properties": {
        "expectedVersion": {
          "type": "integer",
          "minimum": 1
        },
        "expectedContentHash": {
          "type": "string",
          "minLength": 64,
          "maxLength": 64
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "listingCopy": {
          "$ref": "#/definitions/StorefrontListingCopyDto"
        },
        "skuPrefix": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        },
        "notes": {
          "type": [
            "string",
            "null"
          ],
          "maxLength": 2000
        },
        "dwellMs": {
          "type": [
            "integer",
            "null"
          ],
          "minimum": 0
        }
      }
    },
    "ReviewMetricsSummaryDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "totalDecisions",
        "approvedCount",
        "rejectedCount",
        "changesRequestedCount",
        "approvalRate",
        "medianDwellMs",
        "rubberStampAlert",
        "sampleSize"
      ],
      "properties": {
        "totalDecisions": {
          "type": "integer",
          "minimum": 0
        },
        "approvedCount": {
          "type": "integer",
          "minimum": 0
        },
        "rejectedCount": {
          "type": "integer",
          "minimum": 0
        },
        "changesRequestedCount": {
          "type": "integer",
          "minimum": 0
        },
        "approvalRate": {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        "medianDwellMs": {
          "type": [
            "number",
            "null"
          ],
          "minimum": 0
        },
        "rubberStampAlert": {
          "type": "boolean"
        },
        "sampleSize": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "PaginatedReviewsResponseDto": {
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
            "$ref": "#/definitions/ReviewItemDto"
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
    "PublishToShopifyRequest": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "draft",
        "approvedDecision"
      ],
      "properties": {
        "draft": {
          "$ref": "#/definitions/ProductDraftDto"
        },
        "approvedDecision": {
          "$ref": "#/definitions/ReviewDecisionDto"
        },
        "targetStatus": {
          "$ref": "#/definitions/PublishTargetStatus"
        },
        "mockupDataUrls": {
          "type": "object",
          "additionalProperties": {
            "type": "string"
          }
        }
      }
    },
    "PublishJobDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "jobId",
        "workflowId",
        "provider",
        "idempotencyKey",
        "offerId",
        "productDraftId",
        "reviewId",
        "reviewVersion",
        "contentHash",
        "targetStatus",
        "providerMode",
        "dryRun",
        "status",
        "requestedBy",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "jobId": {
          "type": "string",
          "minLength": 1
        },
        "workflowId": {
          "type": "string",
          "minLength": 1
        },
        "provider": {
          "type": "string",
          "enum": [
            "shopify"
          ]
        },
        "idempotencyKey": {
          "type": "string",
          "minLength": 1
        },
        "offerId": {
          "type": "string",
          "minLength": 1
        },
        "productDraftId": {
          "type": "string",
          "minLength": 1
        },
        "reviewId": {
          "type": "string",
          "minLength": 1
        },
        "reviewVersion": {
          "type": "integer",
          "minimum": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 64,
          "maxLength": 64
        },
        "targetStatus": {
          "$ref": "#/definitions/PublishTargetStatus"
        },
        "providerMode": {
          "$ref": "#/definitions/ProviderMode"
        },
        "dryRun": {
          "type": "boolean"
        },
        "status": {
          "$ref": "#/definitions/PublishJobStatus"
        },
        "receiptId": {
          "type": [
            "string",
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
        },
        "requestedBy": {
          "type": "string",
          "minLength": 1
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
    "PublishReceiptDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "jobId",
        "provider",
        "providerMode",
        "dryRun",
        "shopifyStoreDomain",
        "shopifyProductId",
        "shopifyAdminUrl",
        "handle",
        "status",
        "targetStatus",
        "offerId",
        "productDraftId",
        "reviewId",
        "reviewVersion",
        "contentHash",
        "idempotencyKey",
        "uploadedMediaCount",
        "variantCount",
        "publishedBy",
        "publishedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "jobId": {
          "type": "string",
          "minLength": 1
        },
        "provider": {
          "type": "string",
          "enum": [
            "shopify"
          ]
        },
        "providerMode": {
          "$ref": "#/definitions/ProviderMode"
        },
        "dryRun": {
          "type": "boolean"
        },
        "shopifyStoreDomain": {
          "type": "string",
          "minLength": 1
        },
        "shopifyProductId": {
          "type": "string",
          "minLength": 1
        },
        "shopifyAdminUrl": {
          "type": "string",
          "minLength": 1
        },
        "handle": {
          "type": "string",
          "minLength": 1
        },
        "status": {
          "$ref": "#/definitions/PublishTargetStatus"
        },
        "targetStatus": {
          "$ref": "#/definitions/PublishTargetStatus"
        },
        "offerId": {
          "type": "string",
          "minLength": 1
        },
        "productDraftId": {
          "type": "string",
          "minLength": 1
        },
        "reviewId": {
          "type": "string",
          "minLength": 1
        },
        "reviewVersion": {
          "type": "integer",
          "minimum": 1
        },
        "contentHash": {
          "type": "string",
          "minLength": 64,
          "maxLength": 64
        },
        "idempotencyKey": {
          "type": "string",
          "minLength": 1
        },
        "uploadedMediaCount": {
          "type": "integer",
          "minimum": 0
        },
        "variantCount": {
          "type": "integer",
          "minimum": 1
        },
        "publishedBy": {
          "type": "string",
          "minLength": 1
        },
        "publishedAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "PaginatedPublishReceiptsResponseDto": {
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
            "$ref": "#/definitions/PublishReceiptDto"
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
    "ShopifyVariantBindingDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "shopifyStoreDomain",
        "shopifyProductId",
        "shopifyVariantId",
        "sku",
        "offerId",
        "productDraftId",
        "externalProductUid",
        "placementsJson",
        "artworkContentHash",
        "createdAt",
        "updatedAt"
      ],
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        },
        "shopifyStoreDomain": {
          "type": "string",
          "minLength": 1
        },
        "shopifyProductId": {
          "type": "string",
          "minLength": 1
        },
        "shopifyVariantId": {
          "type": "string",
          "minLength": 1
        },
        "sku": {
          "type": "string",
          "minLength": 1
        },
        "offerId": {
          "type": "string",
          "minLength": 1
        },
        "productDraftId": {
          "type": "string",
          "minLength": 1
        },
        "externalProductUid": {
          "type": "string",
          "minLength": 1
        },
        "placementsJson": {
          "type": "string",
          "minLength": 2
        },
        "artworkContentHash": {
          "type": "string",
          "minLength": 1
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
    "ShopifyVariantBindingsResponseDto": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "items"
      ],
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/definitions/ShopifyVariantBindingDto"
          }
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

export const validateCatalogSearchRequest = makeValidator<CatalogSearchRequest>('domain-primitives.json', 'CatalogSearchRequest');
export const validateHydrateCatalogFamiliesRequest = makeValidator<HydrateCatalogFamiliesRequest>('domain-primitives.json', 'HydrateCatalogFamiliesRequest');
export const validateCatalogFamilyVariantsRequest = makeValidator<CatalogFamilyVariantsRequest>('domain-primitives.json', 'CatalogFamilyVariantsRequest');
export const validateCatalogFamilyPrintZonesRequest = makeValidator<CatalogFamilyPrintZonesRequest>('domain-primitives.json', 'CatalogFamilyPrintZonesRequest');
export const validateResolveSupplierProductRequest = makeValidator<ResolveSupplierProductRequest>('domain-primitives.json', 'ResolveSupplierProductRequest');
export const validateCatalogVariantPricesRequest = makeValidator<CatalogVariantPricesRequest>('domain-primitives.json', 'CatalogVariantPricesRequest');
export const validateResolvePrintProfilesRequest = makeValidator<ResolvePrintProfilesRequest>('domain-primitives.json', 'ResolvePrintProfilesRequest');
export const validateUpdateStudioBlankCalibrationRequest = makeValidator<UpdateStudioBlankCalibrationRequest>('domain-primitives.json', 'UpdateStudioBlankCalibrationRequest');
export const validatePreviewStudioBlankRequest = makeValidator<PreviewStudioBlankRequest>('domain-primitives.json', 'PreviewStudioBlankRequest');
export const validateBlankFamilyReadinessRequest = makeValidator<BlankFamilyReadinessRequest>('domain-primitives.json', 'BlankFamilyReadinessRequest');
export const validateCreateMockupRenderJobRequest = makeValidator<CreateMockupRenderJobRequest>('domain-primitives.json', 'CreateMockupRenderJobRequest');
export const validateGenerateGuidedMockupPreviewRequest = makeValidator<GenerateGuidedMockupPreviewRequest>('domain-primitives.json', 'GenerateGuidedMockupPreviewRequest');
export const validateSynthesizePatternedBlankRequest = makeValidator<SynthesizePatternedBlankRequest>('domain-primitives.json', 'SynthesizePatternedBlankRequest');
export const validateCreateProductOfferRequest = makeValidator<CreateProductOfferRequest>('domain-primitives.json', 'CreateProductOfferRequest');
export const validateUpdateProductOfferRequest = makeValidator<UpdateProductOfferRequest>('domain-primitives.json', 'UpdateProductOfferRequest');
export const validateRefreshOfferPricesRequest = makeValidator<RefreshOfferPricesRequest>('domain-primitives.json', 'RefreshOfferPricesRequest');
export const validateUpdateOfferPricingRequest = makeValidator<UpdateOfferPricingRequest>('domain-primitives.json', 'UpdateOfferPricingRequest');
export const validateUpdateOfferCreativeRequest = makeValidator<UpdateOfferCreativeRequest>('domain-primitives.json', 'UpdateOfferCreativeRequest');
export const validateCreateProductBundleRequest = makeValidator<CreateProductBundleRequest>('domain-primitives.json', 'CreateProductBundleRequest');
export const validateUpdateProductBundleRequest = makeValidator<UpdateProductBundleRequest>('domain-primitives.json', 'UpdateProductBundleRequest');
export const validateAddBundleItemRequest = makeValidator<AddBundleItemRequest>('domain-primitives.json', 'AddBundleItemRequest');
export const validateUpdateBundleItemRequest = makeValidator<UpdateBundleItemRequest>('domain-primitives.json', 'UpdateBundleItemRequest');
export const validateRefreshBundlePricesRequest = makeValidator<RefreshBundlePricesRequest>('domain-primitives.json', 'RefreshBundlePricesRequest');
export const validateUpdateBundlePricingRequest = makeValidator<UpdateBundlePricingRequest>('domain-primitives.json', 'UpdateBundlePricingRequest');
export const validateUpdateBundleItemCreativeRequest = makeValidator<UpdateBundleItemCreativeRequest>('domain-primitives.json', 'UpdateBundleItemCreativeRequest');
export const validateTransitionOfferStatusRequest = makeValidator<TransitionOfferStatusRequest>('domain-primitives.json', 'TransitionOfferStatusRequest');
export const validateCreateProductTemplateRequest = makeValidator<CreateProductTemplateRequest>('domain-primitives.json', 'CreateProductTemplateRequest');
export const validateUpdateProductTemplateRequest = makeValidator<UpdateProductTemplateRequest>('domain-primitives.json', 'UpdateProductTemplateRequest');
export const validateCreateOfferFromTemplateRequest = makeValidator<CreateOfferFromTemplateRequest>('domain-primitives.json', 'CreateOfferFromTemplateRequest');
export const validateAddTemplateToBundleRequest = makeValidator<AddTemplateToBundleRequest>('domain-primitives.json', 'AddTemplateToBundleRequest');
export const validateGenerateCalibrationGridRequest = makeValidator<GenerateCalibrationGridRequest>('domain-primitives.json', 'GenerateCalibrationGridRequest');
export const validateVerifyPrintZoneSampleRequest = makeValidator<VerifyPrintZoneSampleRequest>('domain-primitives.json', 'VerifyPrintZoneSampleRequest');
export const validateAdminSpecOverrideRequest = makeValidator<AdminSpecOverrideRequest>('domain-primitives.json', 'AdminSpecOverrideRequest');
export const validateCreateProductDraftRequest = makeValidator<CreateProductDraftRequest>('domain-primitives.json', 'CreateProductDraftRequest');
export const validateUpdateProductDraftRequest = makeValidator<UpdateProductDraftRequest>('domain-primitives.json', 'UpdateProductDraftRequest');
export const validateSubmitReviewDecisionRequest = makeValidator<SubmitReviewDecisionRequest>('domain-primitives.json', 'SubmitReviewDecisionRequest');
export const validateEditAndApproveReviewRequest = makeValidator<EditAndApproveReviewRequest>('domain-primitives.json', 'EditAndApproveReviewRequest');
export const validatePublishToShopifyRequest = makeValidator<PublishToShopifyRequest>('domain-primitives.json', 'PublishToShopifyRequest');
export const validateUserProfileDto = makeValidator<UserProfileDto>('auth.json', 'UserProfileDto');
export const validateCreateUserRequest = makeValidator<CreateUserRequest>('auth.json', 'CreateUserRequest');
export const validateUpdateUserRolesRequest = makeValidator<UpdateUserRolesRequest>('auth.json', 'UpdateUserRolesRequest');
export const validateLinkSlackUserRequest = makeValidator<LinkSlackUserRequest>('auth.json', 'LinkSlackUserRequest');
export const validateInternalTokenResponse = makeValidator<InternalTokenResponse>('auth.json', 'InternalTokenResponse');

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { inflateSync } from 'node:zlib';
import { DomainError } from '@cilqe/domain-primitives';
import type {
  PrintPlacement,
  PrintSpecExtractedAreaDto,
  PrintSpecParseConfidence,
} from '@cilqe/generated-types';
import sharp from 'sharp';
import {
  DEFAULT_PRINT_SPEC_DPI,
  PDF_POINTS_PER_INCH,
  buildExtractedArea,
  parseDimensionsAndPlacementsFromText,
} from '../../../domain/entities/print-spec-document.js';
import type {
  ExtractedPrintSpecResult,
  ParsePrintSpecInput,
  PrintSpecExtractorPort,
} from '../../../domain/ports/print-spec-extractor.port.js';

const execFileAsync = promisify(execFile);

const PLACEMENT_LABEL: Record<PrintPlacement, string> = {
  default: 'Front',
  back: 'Back',
  sleeve_left: 'Left Sleeve',
  sleeve_right: 'Right Sleeve',
  neck_outer: 'Neck Outer',
  neck_inner: 'Neck Inner',
};

function isPdfBuffer(bytes: Uint8Array, declaredMimeType?: string, filename?: string): boolean {
  if (bytes.byteLength >= 5) {
    const sig = Buffer.from(bytes.subarray(0, 5)).toString('ascii');
    if (sig === '%PDF-') return true;
  }
  const mime = declaredMimeType?.toLowerCase() ?? '';
  const name = filename?.toLowerCase() ?? '';
  return mime === 'application/pdf' || name.endsWith('.pdf');
}

function extractPdfBox(
  latin1: string,
  boxName: 'TrimBox' | 'ArtBox' | 'CropBox' | 'MediaBox',
): { widthPt: number; heightPt: number } | null {
  const re = new RegExp(
    `/${boxName}\\s*\\[\\s*(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s+(-?\\d+(?:\\.\\d+)?)\\s*\\]`,
  );
  const match = latin1.match(re);
  if (!match) return null;
  const x0 = Number(match[1]);
  const y0 = Number(match[2]);
  const x1 = Number(match[3]);
  const y1 = Number(match[4]);
  const widthPt = Math.abs(x1 - x0);
  const heightPt = Math.abs(y1 - y0);
  if (!Number.isFinite(widthPt) || !Number.isFinite(heightPt) || widthPt <= 0 || heightPt <= 0) {
    return null;
  }
  return { widthPt, heightPt };
}

function extractPdfTextHints(latin1: string): string {
  const chunks: string[] = [latin1];
  const streamRe = /stream\r?\n([\s\S]*?)endstream/g;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = streamRe.exec(latin1)) !== null && count < 32) {
    count++;
    const rawStream = match[1];
    if (!rawStream) continue;
    try {
      const inflated = inflateSync(Buffer.from(rawStream, 'latin1'));
      const text = inflated.toString('latin1');
      if (/[A-Za-z0-9]{4,}/.test(text)) {
        chunks.push(text);
      }
    } catch {
      // Non-Flate (e.g., JPEG XObject) or partial stream — safe to ignore
    }
  }
  return chunks.join('\n');
}

async function renderFallbackPdfOverlayPng(
  widthInches: number,
  heightInches: number,
  areas: readonly PrintSpecExtractedAreaDto[],
): Promise<Uint8Array> {
  const aspect = Math.max(0.35, Math.min(2.5, widthInches / Math.max(0.1, heightInches)));
  const maxDim = 900;
  const canvasW = aspect >= 1 ? maxDim : Math.round(maxDim * aspect);
  const canvasH = aspect >= 1 ? Math.round(maxDim / aspect) : maxDim;
  const padX = Math.round(canvasW * 0.14);
  const padY = Math.round(canvasH * 0.14);
  const boxW = Math.max(40, canvasW - padX * 2);
  const boxH = Math.max(40, canvasH - padY * 2);
  const primary = areas[0];
  const dimLabel = primary
    ? `${primary.widthInches} x ${primary.heightInches} in (${primary.widthCm} x ${primary.heightCm} cm)`
    : `${widthInches.toFixed(1)} x ${heightInches.toFixed(1)} in`;
  const placementLabel = areas.map((a) => a.label ?? PLACEMENT_LABEL[a.placement]).join(' · ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
    <rect width="${canvasW}" height="${canvasH}" fill="#ffffff" fill-opacity="0"/>
    <rect x="${padX}" y="${padY}" width="${boxW}" height="${boxH}" fill="none" stroke="#ec4899" stroke-width="4" stroke-dasharray="14 8"/>
    <line x1="${canvasW / 2}" y1="${padY}" x2="${canvasW / 2}" y2="${padY + boxH}" stroke="#ec4899" stroke-width="1.5" stroke-dasharray="6 6" opacity="0.55"/>
    <line x1="${padX}" y1="${canvasH / 2}" x2="${padX + boxW}" y2="${canvasH / 2}" stroke="#ec4899" stroke-width="1.5" stroke-dasharray="6 6" opacity="0.55"/>
    <rect x="${Math.round(canvasW * 0.16)}" y="${Math.max(12, padY - 46)}" width="${Math.round(canvasW * 0.68)}" height="32" rx="6" fill="#0f172a" opacity="0.88"/>
    <text x="${canvasW / 2}" y="${Math.max(33, padY - 25)}" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="bold" fill="#f8fafc">${dimLabel}</text>
    <text x="${canvasW / 2}" y="${canvasH - 18}" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#db2777">${placementLabel || 'Print Area Guide'}</text>
  </svg>`;

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

async function renderPdfPreviewViaPoppler(pdfBytes: Uint8Array): Promise<Uint8Array | null> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cilqe-print-spec-'));
  try {
    const pdfPath = path.join(tempDir, 'input.pdf');
    const outPrefix = path.join(tempDir, 'page');
    await fs.writeFile(pdfPath, pdfBytes);
    await execFileAsync(
      'pdftoppm',
      ['-png', '-r', '150', '-f', '1', '-l', '1', '-singlefile', pdfPath, outPrefix],
      { timeout: 15_000 },
    );
    const pngBuf = await fs.readFile(`${outPrefix}.png`);
    const normalized = await sharp(pngBuf)
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    return new Uint8Array(normalized);
  } catch {
    return null;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export class SharpPdfPrintSpecExtractorAdapter implements PrintSpecExtractorPort {
  public async parsePrintSpec(input: ParsePrintSpecInput): Promise<ExtractedPrintSpecResult> {
    const contentHash = createHash('sha256').update(input.bytes).digest('hex');

    if (isPdfBuffer(input.bytes, input.declaredMimeType, input.filename)) {
      return this.parsePdf(input.bytes, contentHash, input.placementHint);
    }

    return this.parseRasterImage(input.bytes, contentHash, input.placementHint);
  }

  private async parsePdf(
    bytes: Uint8Array,
    contentHash: string,
    placementHint?: PrintPlacement,
  ): Promise<ExtractedPrintSpecResult> {
    const header = Buffer.from(bytes.subarray(0, 5)).toString('ascii');
    if (header !== '%PDF-') {
      throw new DomainError(
        'INVALID_PRINT_SPEC',
        'Invalid PDF header. Upload an unencrypted PDF or PNG/JPEG/WebP guide.',
      );
    }

    const latin1 = Buffer.from(bytes).toString('latin1');
    if (/\/Encrypt\b/.test(latin1)) {
      throw new DomainError(
        'INVALID_PRINT_SPEC',
        'Encrypted PDFs are not supported. Upload an unencrypted PDF or PNG/JPEG guide.',
      );
    }

    const trimBox = extractPdfBox(latin1, 'TrimBox');
    const artBox = extractPdfBox(latin1, 'ArtBox');
    const cropBox = extractPdfBox(latin1, 'CropBox');
    const mediaBox = extractPdfBox(latin1, 'MediaBox');
    const selectedBox = trimBox ?? artBox ?? cropBox ?? mediaBox;
    const selectedBoxName = trimBox
      ? 'TrimBox'
      : artBox
        ? 'ArtBox'
        : cropBox
          ? 'CropBox'
          : 'MediaBox';

    if (!selectedBox) {
      throw new DomainError(
        'INVALID_PRINT_SPEC',
        'PDF contains no readable MediaBox/TrimBox dimensions. Upload an unencrypted vector/Photoshop PDF or PNG/JPEG guide.',
      );
    }

    const pageMatches = latin1.match(/\/Type\s*\/Page\b(?!s)/g);
    const pageCount = Math.max(1, pageMatches?.length ?? 1);

    const boxWidthIn = selectedBox.widthPt / PDF_POINTS_PER_INCH;
    const boxHeightIn = selectedBox.heightPt / PDF_POINTS_PER_INCH;

    const extractedText = extractPdfTextHints(latin1);
    const hints = parseDimensionsAndPlacementsFromText(extractedText);

    const parserNotes: string[] = [
      `PDF ${selectedBoxName}: ${selectedBox.widthPt.toFixed(1)} x ${selectedBox.heightPt.toFixed(1)} pt (${boxWidthIn.toFixed(2)} x ${boxHeightIn.toFixed(2)} in)`,
    ];

    let widthInches = boxWidthIn;
    let heightInches = boxHeightIn;
    let confidence: PrintSpecParseConfidence = 'MEDIUM';

    if (hints.dimensions) {
      widthInches = hints.dimensions.widthInches;
      heightInches = hints.dimensions.heightInches;
      confidence = 'HIGH';
      parserNotes.push(`Detected explicit print-area text: "${hints.dimensions.source}"`);
    } else if (trimBox || artBox) {
      confidence = 'HIGH';
      parserNotes.push(`Used ${selectedBoxName} vector page bounds at 72 pt/in.`);
    } else {
      parserNotes.push('No explicit text dimensions found; derived print size from MediaBox.');
    }

    const placements: PrintPlacement[] =
      hints.placements.length > 0
        ? hints.placements
        : [placementHint ?? 'default'];

    const detectedAreas = placements.map((placement) =>
      buildExtractedArea({
        placement,
        label: PLACEMENT_LABEL[placement],
        widthInches,
        heightInches,
        minDpi: DEFAULT_PRINT_SPEC_DPI,
        confidence,
      }),
    );

    const popplerPng = await renderPdfPreviewViaPoppler(bytes);
    if (popplerPng) {
      parserNotes.push('Rendered page 1 alignment preview PNG via pdftoppm.');
    } else {
      parserNotes.push('Generated proportional vector alignment overlay PNG.');
    }

    const previewPngBytes =
      popplerPng ?? (await renderFallbackPdfOverlayPng(widthInches, heightInches, detectedAreas));

    return {
      contentHash,
      sourceExtension: 'pdf',
      sourceMimeType: 'application/pdf',
      pageCount,
      previewPngBytes,
      detectedAreas,
      confidence,
      parserNotes,
    };
  }

  private async parseRasterImage(
    bytes: Uint8Array,
    contentHash: string,
    placementHint?: PrintPlacement,
  ): Promise<ExtractedPrintSpecResult> {
    let meta;
    try {
      meta = await sharp(Buffer.from(bytes)).metadata();
    } catch {
      throw new DomainError(
        'INVALID_PRINT_SPEC',
        'Corrupt or unsupported print-spec file. Upload an unencrypted PDF or PNG/JPEG/WebP image.',
      );
    }

    const widthPx = meta.width ?? 0;
    const heightPx = meta.height ?? 0;
    const format = meta.format;
    if (
      widthPx < 100 ||
      heightPx < 100 ||
      (format !== 'png' && format !== 'jpeg' && format !== 'webp')
    ) {
      throw new DomainError(
        'INVALID_PRINT_SPEC',
        'Print-spec image must be a valid PNG, JPEG, or WebP file of at least 100x100 pixels.',
      );
    }

    const hasExplicitDpi =
      typeof meta.density === 'number' &&
      Number.isFinite(meta.density) &&
      meta.density >= 72 &&
      meta.density <= 1200;
    const sourceDpi = hasExplicitDpi ? Math.round(meta.density!) : DEFAULT_PRINT_SPEC_DPI;
    const widthInches = widthPx / sourceDpi;
    const heightInches = heightPx / sourceDpi;
    const confidence: PrintSpecParseConfidence = hasExplicitDpi ? 'HIGH' : 'MEDIUM';
    const placement = placementHint ?? 'default';

    const parserNotes: string[] = [
      `Raster ${format.toUpperCase()}: ${widthPx} x ${heightPx} px`,
      hasExplicitDpi
        ? `Embedded DPI metadata: ${sourceDpi} DPI`
        : `No embedded DPI metadata; assumed ${DEFAULT_PRINT_SPEC_DPI} DPI`,
    ];

    const previewBuf = await sharp(Buffer.from(bytes))
      .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();

    return {
      contentHash,
      sourceExtension: format === 'jpeg' ? 'jpg' : format,
      sourceMimeType: format === 'jpeg' ? 'image/jpeg' : `image/${format}`,
      pageCount: 1,
      previewPngBytes: new Uint8Array(previewBuf),
      detectedAreas: [
        buildExtractedArea({
          placement,
          label: PLACEMENT_LABEL[placement],
          widthInches,
          heightInches,
          minDpi: DEFAULT_PRINT_SPEC_DPI,
          confidence,
        }),
      ],
      confidence,
      parserNotes,
    };
  }
}

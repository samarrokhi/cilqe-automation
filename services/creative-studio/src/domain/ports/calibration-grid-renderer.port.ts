export interface RenderCalibrationGridInput {
  readonly widthInches: number;
  readonly heightInches: number;
  readonly dpi: number;
  readonly bleedMarginPx: number;
  readonly safeMarginPx: number;
  readonly requireAlpha: boolean;
  readonly label?: string | null;
}

export interface RenderedCalibrationGrid {
  readonly pngBytes: Uint8Array;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly dpi: number;
  readonly requireAlpha: boolean;
}

export interface CalibrationGridRendererPort {
  renderCalibrationGrid(input: RenderCalibrationGridInput): Promise<RenderedCalibrationGrid>;
}

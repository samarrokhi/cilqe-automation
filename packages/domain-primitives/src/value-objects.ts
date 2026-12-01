import { ValueObject } from './ddd.js';
import { DomainError, err, ok, type Result } from './result.js';

export const MIN_PRINT_DPI = 300;

export class PrintDpi extends ValueObject<{ value: number }> {
  public get value(): number {
    return this.props.value;
  }

  public static create(value: number): Result<PrintDpi> {
    if (!Number.isInteger(value) || value < MIN_PRINT_DPI) {
      return err(
        new DomainError(
          'INVALID_PRINT_DPI',
          `Print DPI must be an integer >= ${MIN_PRINT_DPI}, received ${value}.`,
          { value, minDpi: MIN_PRINT_DPI },
        ),
      );
    }
    return ok(new PrintDpi({ value }));
  }
}

export interface PrintCoordinatesProps {
  placeholderName: string;
  name: string;
  widthInches: number;
  heightInches: number;
  minDpi: number;
  xOffsetPx: number;
  yOffsetPx: number;
  bleedMarginPx: number;
  safeMarginPx: number;
}

export class PrintCoordinates extends ValueObject<PrintCoordinatesProps> {
  public get value(): Readonly<PrintCoordinatesProps> {
    return this.props;
  }

  public get requiredWidthPx(): number {
    return Math.ceil(this.props.widthInches * this.props.minDpi);
  }

  public get requiredHeightPx(): number {
    return Math.ceil(this.props.heightInches * this.props.minDpi);
  }

  public static create(input: PrintCoordinatesProps): Result<PrintCoordinates> {
    const trimmedPlaceholder = input.placeholderName.trim();
    if (trimmedPlaceholder.length === 0) {
      return err(
        new DomainError('INVALID_PRINT_AREA', 'Print area placeholderName cannot be empty.'),
      );
    }
    const trimmedName = input.name.trim();
    if (trimmedName.length === 0) {
      return err(new DomainError('INVALID_PRINT_AREA', 'Print area name cannot be empty.'));
    }
    if (!Number.isFinite(input.widthInches) || input.widthInches <= 0) {
      return err(new DomainError('INVALID_PRINT_AREA', 'Print area widthInches must be > 0.'));
    }
    if (!Number.isFinite(input.heightInches) || input.heightInches <= 0) {
      return err(new DomainError('INVALID_PRINT_AREA', 'Print area heightInches must be > 0.'));
    }
    const dpiResult = PrintDpi.create(input.minDpi);
    if (!dpiResult.ok) {
      return err(dpiResult.error);
    }
    const integerFields: Array<[string, number]> = [
      ['xOffsetPx', input.xOffsetPx],
      ['yOffsetPx', input.yOffsetPx],
      ['bleedMarginPx', input.bleedMarginPx],
      ['safeMarginPx', input.safeMarginPx],
    ];
    for (const [field, val] of integerFields) {
      if (!Number.isInteger(val) || val < 0) {
        return err(
          new DomainError('INVALID_PRINT_AREA', `${field} must be a non-negative integer.`),
        );
      }
    }

    const totalWidthPx = Math.ceil(input.widthInches * input.minDpi);
    const totalHeightPx = Math.ceil(input.heightInches * input.minDpi);
    if (input.safeMarginPx * 2 >= totalWidthPx || input.safeMarginPx * 2 >= totalHeightPx) {
      return err(
        new DomainError(
          'INVALID_PRINT_AREA',
          'Safe margin exceeds printable dimensions for this print area.',
        ),
      );
    }

    return ok(
      new PrintCoordinates({
        ...input,
        placeholderName: trimmedPlaceholder,
        name: trimmedName,
      }),
    );
  }
}

export class GelatoProductUid extends ValueObject<{ value: string }> {
  public get value(): string {
    return this.props.value;
  }

  public static create(raw: string): Result<GelatoProductUid> {
    const trimmed = raw.trim();
    if (trimmed.length < 3) {
      return err(
        new DomainError(
          'INVALID_GELATO_UID',
          'GelatoProductUid must be at least 3 non-whitespace characters.',
        ),
      );
    }
    return ok(new GelatoProductUid({ value: trimmed }));
  }
}

export class Money extends ValueObject<{ cents: number; currency: string }> {
  public get cents(): number {
    return this.props.cents;
  }

  public get currency(): string {
    return this.props.currency;
  }

  public static create(cents: number, currency: string): Result<Money> {
    if (!Number.isInteger(cents) || cents < 0) {
      return err(new DomainError('INVALID_MONEY', 'Money cents must be a non-negative integer.'));
    }
    const normalizedCurrency = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
      return err(
        new DomainError('INVALID_MONEY', 'Currency must be a 3-letter ISO-4217 code.'),
      );
    }
    return ok(new Money({ cents, currency: normalizedCurrency }));
  }
}

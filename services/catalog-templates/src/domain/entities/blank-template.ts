import {
  DomainError,
  Entity,
  GelatoProductUid,
  Money,
  PrintCoordinates,
  err,
  ok,
  type PrintCoordinatesProps,
  type Result,
} from '@cilqe/domain-primitives';
import type { BlankTemplateCreatedEvent } from '../events/blank-template-created.event.js';

export type BlankCategory = 'mug' | 't-shirt' | 'hoodie' | 'poster' | 'tote';

const VALID_CATEGORIES = new Set<BlankCategory>([
  'mug',
  't-shirt',
  'hoodie',
  'poster',
  'tote',
]);

export interface CreateBlankTemplateProps {
  readonly id?: string;
  readonly name: string;
  readonly category: BlankCategory;
  readonly gelatoProductUid: string;
  readonly printAreas: readonly PrintCoordinatesProps[];
  readonly baseCostCents: number;
  readonly currency: string;
  readonly createdAt?: string;
}

export class BlankTemplate extends Entity<string> {
  public readonly name: string;
  public readonly category: BlankCategory;
  public readonly gelatoProductUid: GelatoProductUid;
  public readonly printAreas: readonly PrintCoordinates[];
  public readonly baseCost: Money;
  public readonly createdAt: string;

  private constructor(params: {
    id: string;
    name: string;
    category: BlankCategory;
    gelatoProductUid: GelatoProductUid;
    printAreas: readonly PrintCoordinates[];
    baseCost: Money;
    createdAt: string;
  }) {
    super(params.id);
    this.name = params.name;
    this.category = params.category;
    this.gelatoProductUid = params.gelatoProductUid;
    this.printAreas = Object.freeze([...params.printAreas]);
    this.baseCost = params.baseCost;
    this.createdAt = params.createdAt;
  }

  public static create(props: CreateBlankTemplateProps): Result<BlankTemplate> {
    const trimmedName = props.name.trim();
    if (trimmedName.length === 0 || trimmedName.length > 120) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_NAME',
          'BlankTemplate name must be between 1 and 120 characters.',
        ),
      );
    }
    if (!VALID_CATEGORIES.has(props.category)) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_CATEGORY',
          `Unsupported blank category: ${String(props.category)}`,
        ),
      );
    }
    const uidResult = GelatoProductUid.create(props.gelatoProductUid);
    if (!uidResult.ok) {
      return err(uidResult.error);
    }
    if (props.printAreas.length === 0) {
      return err(
        new DomainError(
          'MISSING_PRINT_AREAS',
          'BlankTemplate must define at least one print area.',
        ),
      );
    }
    const compiledAreas: PrintCoordinates[] = [];
    for (const rawArea of props.printAreas) {
      const areaResult = PrintCoordinates.create(rawArea);
      if (!areaResult.ok) {
        return err(areaResult.error);
      }
      compiledAreas.push(areaResult.value);
    }
    const moneyResult = Money.create(props.baseCostCents, props.currency);
    if (!moneyResult.ok) {
      return err(moneyResult.error);
    }

    const id = props.id ?? globalThis.crypto.randomUUID();
    const createdAt = props.createdAt ?? new Date().toISOString();

    const template = new BlankTemplate({
      id,
      name: trimmedName,
      category: props.category,
      gelatoProductUid: uidResult.value,
      printAreas: compiledAreas,
      baseCost: moneyResult.value,
      createdAt,
    });

    const event: BlankTemplateCreatedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'BlankTemplateCreated',
      occurredAt: createdAt,
      templateId: id,
      gelatoProductUid: uidResult.value.value,
      category: props.category,
    };
    template.recordEvent(event);

    return ok(template);
  }

  public static rehydrate(props: Required<CreateBlankTemplateProps>): Result<BlankTemplate> {
    const created = BlankTemplate.create(props);
    if (created.ok) {
      created.value.pullDomainEvents();
    }
    return created;
  }

  public assertPrintReady(): Result<true> {
    if (this.printAreas.length === 0) {
      return err(new DomainError('NOT_PRINT_READY', 'Template has no print areas.'));
    }
    return ok(true);
  }
}

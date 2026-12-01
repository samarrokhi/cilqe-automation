import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BlankTemplate } from '../../../../domain/entities/blank-template.js';
import {
  mapGelatoProductToBlankTemplateInput,
  type GelatoExternalProductDto,
} from '../gelato-catalog.mapper.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(__dirname, '../../../../../fixtures/gelato-blank-mug.json');

describe('Gelato Catalog ACL Mapper', () => {
  it('translates gelato-blank-mug.json into a valid BlankTemplate aggregate', () => {
    const raw = JSON.parse(
      fs.readFileSync(fixturePath, 'utf8'),
    ) as GelatoExternalProductDto;

    const domainInput = mapGelatoProductToBlankTemplateInput(raw);
    const entityResult = BlankTemplate.create(domainInput);

    expect(entityResult.ok).toBe(true);
    if (!entityResult.ok) return;

    expect(entityResult.value.gelatoProductUid.value).toBe(
      'mug_11oz_ceramic_white_wrap',
    );
    expect(entityResult.value.printAreas[0]?.value.widthInches).toBe(8.5);
    expect(entityResult.value.printAreas[0]?.value.heightInches).toBe(3.5);
    expect(entityResult.value.baseCost.cents).toBe(495);
  });
});

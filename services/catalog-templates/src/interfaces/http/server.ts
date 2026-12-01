import Fastify, { type FastifyInstance } from 'fastify';
import {
  validateCreateBlankTemplateRequest,
  type BlankTemplateDto,
} from '@cilqe/generated-types';
import type { BlankTemplateRepository } from '../../domain/ports/blank-template.repository.js';
import {
  CreateBlankTemplateUseCase,
  type BlankTemplateRecord,
} from '../../application/use-cases/create-blank-template.use-case.js';
import { ListBlankTemplatesUseCase } from '../../application/use-cases/list-blank-templates.use-case.js';

export interface BuildServerDeps {
  repository: BlankTemplateRepository;
}

function toBlankTemplateDto(record: BlankTemplateRecord): BlankTemplateDto {
  return {
    ...record,
    printAreas: record.printAreas as BlankTemplateDto['printAreas'],
  };
}

export function buildServer(deps: BuildServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const createTemplate = new CreateBlankTemplateUseCase(deps.repository);
  const listTemplates = new ListBlankTemplatesUseCase(deps.repository);

  app.get('/health', async () => ({
    status: 'ok',
    service: 'catalog-templates',
  }));

  app.get('/v1/blank-templates', async () => {
    const records = await listTemplates.execute();
    return { items: records.map(toBlankTemplateDto) };
  });

  app.post('/v1/blank-templates', async (request, reply) => {
    const validation = validateCreateBlankTemplateRequest(request.body);
    if (!validation.ok || !validation.data) {
      return reply.status(400).send({
        code: 'CONTRACT_VALIDATION_ERROR',
        message: 'Request body failed CreateBlankTemplateRequest schema validation.',
      });
    }

    const result = await createTemplate.execute(validation.data);
    if (!result.ok) {
      return reply.status(400).send({
        code: result.error.code,
        message: result.error.message,
      });
    }

    return reply.status(201).send(toBlankTemplateDto(result.value));
  });

  return app;
}

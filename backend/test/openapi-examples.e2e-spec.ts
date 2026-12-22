import 'reflect-metadata';

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { CreateRouteDto } from '../src/modules/routes/dto/create-route.dto';
import { UpdateRouteDto } from '../src/modules/routes/dto/update-route.dto';
import { CreateTripDto } from '../src/modules/trips/dto/create-trip.dto';
import { UpdateTripDto } from '../src/modules/trips/dto/update-trip.dto';

// Use the YAML parser already installed by the existing backend tooling.
const yaml = createRequire(__filename)('js-yaml') as {
  load: (text: string) => unknown;
};
const document = yaml.load(
  readFileSync(resolve(__dirname, '../../docs/api/openapi.yaml'), 'utf8'),
) as {
  paths: Record<
    string,
    Record<
      string,
      { requestBody: { content: { 'application/json': { example: object } } } }
    >
  >;
};

it('keeps temporal example values as strings and discussions outside the API contract', () => {
  expect(document).not.toHaveProperty('x-open-decisions');
  const temporalFields = new Set([
    'date',
    'startTime',
    'endTime',
    'startsAt',
    'endsAt',
    'occurredAt',
  ]);
  let examples = 0;
  const visit = (value: unknown) => {
    expect(value).not.toBeInstanceOf(Date);
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (
        temporalFields.has(key) &&
        (child instanceof Date || typeof child !== 'object')
      ) {
        expect(typeof child).toBe('string');
        examples += 1;
      }
      visit(child);
    }
  };
  visit(document);
  expect(examples).toBeGreaterThan(0);
});

it.each([
  ['/routes', 'post', CreateRouteDto],
  ['/routes/{id}', 'patch', UpdateRouteDto],
  ['/trips', 'post', CreateTripDto],
  ['/trips/{id}', 'patch', UpdateTripDto],
] as const)(
  'validates %s %s examples against the current DTO',
  (path, method, Dto) => {
    const example =
      document.paths[path][method].requestBody.content['application/json']
        .example;
    const instance = plainToInstance(Dto as new () => object, example);
    expect(
      validateSync(instance, { whitelist: true, forbidNonWhitelisted: true }),
    ).toEqual([]);
  },
);

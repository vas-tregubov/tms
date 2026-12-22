import type { DataSource } from 'typeorm';

import { LogisticsPointsRepository } from './logistics-points.repository';

describe('LogisticsPointsRepository city validation', () => {
  it.each([
    '',
    '   ',
    '\t',
    '\n',
    ' \t\r\n ',
    '\u00a0',
    null,
    undefined,
    123,
    {},
    [],
  ])('rejects invalid city %p before starting a transaction', (city) => {
    const transaction = jest.fn();
    const repository = new LogisticsPointsRepository({
      transaction,
    } as unknown as DataSource);
    expect(() =>
      repository.create({
        name: 'Point',
        address: 'Address',
        status: 'available',
        schedule: '09:00–18:00',
        city: city as string,
      }),
    ).toThrow('City must be a nonblank string.');
    expect(transaction).not.toHaveBeenCalled();
  });
});

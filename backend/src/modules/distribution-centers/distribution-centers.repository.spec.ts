import type { DataSource } from 'typeorm';

import { DistributionCentersRepository } from './distribution-centers.repository';

describe('DistributionCentersRepository city validation', () => {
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
    const repository = new DistributionCentersRepository({
      transaction,
    } as unknown as DataSource);
    expect(() =>
      repository.create({
        name: 'Point',
        address: 'Address',
        status: 'available',
        city: city as string,
      }),
    ).toThrow('City must be a nonblank string.');
    expect(transaction).not.toHaveBeenCalled();
  });
});

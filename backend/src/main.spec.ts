const mockListen = jest.fn().mockResolvedValue(undefined);

jest.mock('@nestjs/core', () => ({
  NestFactory: {
    create: jest.fn().mockResolvedValue({
      setGlobalPrefix: jest.fn(),
      enableCors: jest.fn(),
      enableShutdownHooks: jest.fn(),
      listen: (...args: unknown[]) => {
        mockListen(...args);
        return Promise.resolve();
      },
    }),
  },
}));
jest.mock('./app.module', () => ({ AppModule: class {} }));

const originalHost = process.env.HOST;
afterEach(() => {
  if (originalHost === undefined) delete process.env.HOST;
  else process.env.HOST = originalHost;
  mockListen.mockClear();
});

it.each([
  [undefined, '127.0.0.1'],
  ['', '127.0.0.1'],
  ['   ', '127.0.0.1'],
  ['\t\n', '127.0.0.1'],
  ['0.0.0.0', '0.0.0.0'],
  [' ::1 ', '::1'],
])('binds safely for HOST %p', async (host, expected) => {
  if (host === undefined) delete process.env.HOST;
  else process.env.HOST = host;
  jest.isolateModules(() => jest.requireActual('./main'));
  await new Promise(setImmediate);
  expect(mockListen).toHaveBeenCalledWith(process.env.PORT ?? 3000, expected);
});

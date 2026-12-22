const mockConfigure = jest.fn(() => {
  throw new Error('Stop before opening database connections');
});
jest.mock('./database.config', () => ({
  createDatabaseOptions: () => mockConfigure(),
}));
jest.mock('../../app.module', () => ({ AppModule: class {} }));

const originalName = process.env.DB_NAME;
const originalExitCode = process.exitCode;
let error: jest.SpyInstance;
beforeEach(() => {
  error = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  if (originalName === undefined) delete process.env.DB_NAME;
  else process.env.DB_NAME = originalName;
  process.exitCode = originalExitCode;
  error.mockRestore();
  mockConfigure.mockClear();
});

it.each([undefined, '', '   ', '\t\n', 'tms_dev', 'TMS_TEST', ' tms_test '])(
  'refuses DB_NAME %p before loading configuration or connecting',
  async (name) => {
    if (name === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = name;
    jest.isolateModules(() =>
      jest.requireActual('../../../test/trip-smoke-server'),
    );
    await new Promise(setImmediate);
    expect(mockConfigure).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
    expect(error).toHaveBeenCalledWith(
      'Trip smoke server failed. Check the test database configuration.',
    );
  },
);

it('loads configuration only for explicitly provided tms_test', async () => {
  process.env.DB_NAME = 'tms_test';
  jest.isolateModules(() =>
    jest.requireActual('../../../test/trip-smoke-server'),
  );
  await new Promise(setImmediate);
  expect(mockConfigure).toHaveBeenCalledTimes(1);
  expect(process.exitCode).toBe(1);
});

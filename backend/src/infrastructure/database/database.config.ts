import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

import type { DataSourceOptions } from 'typeorm';

import { DistributionCenterEntity } from '../../modules/distribution-centers/distribution-center.entity';
import { DriverEntity } from '../../modules/drivers/driver.entity';
import { LogisticsPointEntity } from '../../modules/logistics-points/logistics-point.entity';
import { PointEntity } from '../../modules/points/point.entity';
import { RouteEntity } from '../../modules/routes/route.entity';
import { TripRouteEntity } from '../../modules/trips/trip-route.entity';
import { TripEntity } from '../../modules/trips/trip.entity';
import { UserEntity } from '../../modules/users/user.entity';
import { VehicleEntity } from '../../modules/vehicles/vehicle.entity';

export const readDatabaseOptions = (
  environment: NodeJS.ProcessEnv,
): DataSourceOptions => {
  const required = (name: string): string => {
    const value = environment[name]?.trim();
    if (!value)
      throw new Error(`Missing required environment variable: ${name}`);
    return value;
  };
  const portText = required('DB_PORT');
  const port = Number(portText);
  if (
    !/^\d+$/.test(portText) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    throw new Error('DB_PORT must be an integer between 1 and 65535');

  return {
    type: 'postgres',
    host: required('DB_HOST'),
    port,
    username: required('DB_USER'),
    password: environment.DB_PASSWORD || undefined,
    database: required('DB_NAME'),
    entities: [
      PointEntity,
      DistributionCenterEntity,
      LogisticsPointEntity,
      RouteEntity,
      DriverEntity,
      VehicleEntity,
      UserEntity,
      TripEntity,
      TripRouteEntity,
    ],
    migrations: [resolve(__dirname, 'migrations', '*.js')],
    synchronize: false,
    migrationsRun: false,
    logging: false,
    connectTimeoutMS: 5000,
  };
};

export const readDatabaseEnvironment = (
  environment: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv => {
  if (environment.DB_NAME?.trim() === 'tms_test') return environment;
  // Source and compiled infrastructure/database resolve to backend/.env.
  const envFile = resolve(__dirname, '..', '..', '..', '.env');
  const localEnvironment = existsSync(envFile)
    ? parseEnv(readFileSync(envFile, 'utf8'))
    : {};
  // Merge explicitly instead of mutating process.env (also works in Jest).
  return { ...localEnvironment, ...environment };
};

export const createDatabaseOptions = (
  environment: NodeJS.ProcessEnv = process.env,
): DataSourceOptions =>
  readDatabaseOptions(readDatabaseEnvironment(environment));

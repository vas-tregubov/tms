import { useState } from 'react'

import type {
  DirectoryKind,
  DirectorySubmission,
} from '@/features/manage-directory'

import {
  useGetDirectoryDistributionCentersQuery,
  useSaveDirectoryDistributionCenterMutation,
  getDistributionCenterPage,
} from '@/entities/distribution-center'
import {
  useGetDirectoryDriversQuery,
  useGetDriversSnapshotQuery,
  hasMockDriverWrites,
  useSaveDirectoryDriverMutation,
  getDriverPage,
} from '@/entities/driver'
import {
  useGetDirectoryLogisticsPointsQuery,
  useSaveDirectoryLogisticsPointMutation,
  getLogisticsPointPage,
} from '@/entities/logistics-point'
import {
  useGetDirectoryVehiclesQuery,
  useGetVehiclesSnapshotQuery,
  hasMockVehicleWrites,
  useSaveDirectoryVehicleMutation,
  getVehiclePage,
} from '@/entities/vehicle'

import { DIRECTORY_PAGE_SIZE } from '../config'
export const useDirectoriesData = (
  kind: DirectoryKind,
  page: number,
  search: string,
) => {
  const [refreshDriversOnMount] = useState(hasMockDriverWrites)
  const [refreshVehiclesOnMount] = useState(hasMockVehicleWrites)
  const driversSnapshot = useGetDriversSnapshotQuery(undefined, {
    skip: !hasMockDriverWrites(),
    refetchOnMountOrArgChange: refreshDriversOnMount,
  })
  const vehiclesSnapshot = useGetVehiclesSnapshotQuery(undefined, {
    skip: !hasMockVehicleWrites(),
    refetchOnMountOrArgChange: refreshVehiclesOnMount,
  })
  const args = {
    page,
    limit: DIRECTORY_PAGE_SIZE,
    search: search.trim() || undefined,
  }
  const countArgs = { page: 1, limit: 1 }
  const centersCount = useGetDirectoryDistributionCentersQuery(countArgs)
  const pointsCount = useGetDirectoryLogisticsPointsQuery(countArgs)
  const driversCount = useGetDirectoryDriversQuery(countArgs)
  const vehiclesCount = useGetDirectoryVehiclesQuery(countArgs)
  const centers = useGetDirectoryDistributionCentersQuery(args, {
    skip: kind !== 'distribution-centers',
  })
  const points = useGetDirectoryLogisticsPointsQuery(args, {
    skip: kind !== 'logistics-points',
  })
  const drivers = useGetDirectoryDriversQuery(args, {
    skip: kind !== 'drivers',
  })
  const vehicles = useGetDirectoryVehiclesQuery(args, {
    skip: kind !== 'vehicles',
  })
  const queries = {
    'distribution-centers': centers,
    'logistics-points': points,
    drivers,
    vehicles,
  }
  const counts = {
    'distribution-centers': centersCount,
    'logistics-points': pointsCount,
    drivers: driversCount,
    vehicles: vehiclesCount,
  }
  const selectedQuery = queries[kind]
  const snapshot =
    kind === 'drivers'
      ? driversSnapshot
      : kind === 'vehicles'
        ? vehiclesSnapshot
        : undefined
  const query = {
    ...selectedQuery,
    isError: selectedQuery.isError || Boolean(snapshot?.isError),
    isFetching: selectedQuery.isFetching || Boolean(snapshot?.isFetching),
    refetch: () =>
      snapshot && !snapshot.isUninitialized
        ? snapshot.refetch()
        : selectedQuery.refetch(),
  }
  const [saveCenter] = useSaveDirectoryDistributionCenterMutation()
  const [savePoint] = useSaveDirectoryLogisticsPointMutation()
  const [saveDriver] = useSaveDirectoryDriverMutation()
  const [saveVehicle] = useSaveDirectoryVehicleMutation()

  const save = async (submission: DirectorySubmission) => {
    switch (submission.kind) {
      case 'distribution-centers':
        return getDistributionCenterPage(
          (await saveCenter(submission.request).unwrap()).id,
          DIRECTORY_PAGE_SIZE,
        )
      case 'logistics-points':
        return getLogisticsPointPage(
          (await savePoint(submission.request).unwrap()).id,
          DIRECTORY_PAGE_SIZE,
        )
      case 'drivers':
        return getDriverPage(
          (await saveDriver(submission.request).unwrap()).id,
          DIRECTORY_PAGE_SIZE,
        )
      case 'vehicles':
        return getVehiclePage(
          (await saveVehicle(submission.request).unwrap()).id,
          DIRECTORY_PAGE_SIZE,
        )
    }
  }
  return {
    query,
    counts,
    save,
    vehicleTypes: Array.from(
      new Set(vehicles.currentData?.items.map((item) => item.type) ?? []),
    ),
  }
}

import type {
  DirectoryKind,
  DirectorySubmission,
} from '@/features/manage-directory'

import {
  useGetDirectoryDistributionCentersQuery,
  useSaveDirectoryDistributionCenterMutation,
} from '@/entities/distribution-center'
import {
  useGetDirectoryDriversQuery,
  useSaveDirectoryDriverMutation,
} from '@/entities/driver'
import {
  useGetDirectoryLogisticsPointsQuery,
  useSaveDirectoryLogisticsPointMutation,
} from '@/entities/logistics-point'
import {
  useGetDirectoryVehiclesQuery,
  useSaveDirectoryVehicleMutation,
} from '@/entities/vehicle'

import { DIRECTORY_PAGE_SIZE } from '../config'
export const useDirectoriesData = (
  kind: DirectoryKind,
  page: number,
  search: string,
) => {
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
  const query = queries[kind]
  const [saveCenter] = useSaveDirectoryDistributionCenterMutation()
  const [savePoint] = useSaveDirectoryLogisticsPointMutation()
  const [saveDriver] = useSaveDirectoryDriverMutation()
  const [saveVehicle] = useSaveDirectoryVehicleMutation()

  const save = async (submission: DirectorySubmission) => {
    switch (submission.kind) {
      case 'distribution-centers':
        await saveCenter(submission.request).unwrap()
        break
      case 'logistics-points':
        await savePoint(submission.request).unwrap()
        break
      case 'drivers':
        await saveDriver(submission.request).unwrap()
        break
      case 'vehicles':
        await saveVehicle(submission.request).unwrap()
        break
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

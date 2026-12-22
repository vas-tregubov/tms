import type { Route } from '../model/types'

const distributionCenter: Route['startPoint'] = {
  city: 'Test city',
  status: 'available',
  code: 'РЦ-0001',
  id: 'dc-001',
  name: 'РЦ Северный',
  address: 'Москва, Складская улица, 1',
  latitude: null,
  longitude: null,
}

const logisticsPoint: Route['endPoint'] = {
  city: 'Test city',
  code: 'ЛТ-0001',
  id: 'point-001',
  name: 'Логистический пункт Центральный',
  address: 'Москва, Транспортная улица, 10',
  latitude: 55.7558,
  longitude: 37.6173,
  schedule: 'Ежедневно 08:00–20:00',
  status: 'available',
}

// Internal fixtures; these values are not an exhaustive domain status dictionary.
export const mockRoutes: Route[] = [
  {
    id: 'route-001',
    number: 'MR-000123',
    date: '2026-11-02',
    startPoint: distributionCenter,
    endPoint: logisticsPoint,
    startTime: '09:00',
    endTime: '10:30',
    status: 'assigned',
    comment: 'Температурный режим +2…+6 °C',
  },
  {
    id: 'route-002',
    number: 'MR-000122',
    date: '2026-11-02',
    startPoint: logisticsPoint,
    endPoint: distributionCenter,
    startTime: '11:00',
    endTime: '12:30',
    status: 'created',
  },
  {
    id: 'route-003',
    number: 'MR-000121',
    date: '2026-11-01',
    startPoint: distributionCenter,
    endPoint: logisticsPoint,
    startTime: '09:00',
    endTime: '10:30',
    status: 'completed',
    comment: 'Доставка завершена, груз принят.',
  },
]

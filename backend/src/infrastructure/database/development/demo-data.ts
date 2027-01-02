// Stable technical IDs only. PostgreSQL owns every public code and number.
export const demoId = (group: number, index: number) =>
  `25800000-0000-4000-8000-${String(group * 100 + index).padStart(12, '0')}`;

export const demoDrivers = [
  {
    firstName: 'Иван',
    lastName: 'Петров',
    middleName: 'Сергеевич',
    phone: '+7 900 000-25-81',
    status: 'available',
  },
  {
    firstName: 'Анна',
    lastName: 'Соколова',
    middleName: null,
    phone: '+7 900 000-25-82',
    status: 'available',
  },
  {
    firstName: 'Олег',
    lastName: 'Морозов',
    middleName: 'Иванович',
    phone: '+7 900 000-25-83',
    status: 'unavailable',
  },
] as const;
export const demoVehicles = [
  {
    registrationNumber: 'DEMO-258-1',
    type: 'Фургон',
    maxWeightKg: 1500,
    maxVolumeM3: 10.5,
    status: 'available',
  },
  {
    registrationNumber: 'DEMO-258-2',
    type: 'Грузовик',
    maxWeightKg: 10000,
    maxVolumeM3: 45,
    status: 'available',
  },
  {
    registrationNumber: 'DEMO-258-3',
    type: 'Рефрижератор',
    maxWeightKg: 5000,
    maxVolumeM3: 24.5,
    status: 'unavailable',
  },
] as const;
export const demoCenters = [
  {
    name: 'Демо РЦ Север',
    city: 'Москва',
    address: 'Складская улица, 1',
    status: 'available',
    latitude: 55.85,
    longitude: 37.55,
  },
  {
    name: 'Демо РЦ Юг',
    city: 'Москва',
    address: 'Складская улица, 2',
    status: 'unavailable',
    latitude: null,
    longitude: null,
  },
] as const;
export const demoLogisticsPoints = [
  {
    name: 'Демо магазин Центр',
    city: 'Москва',
    address: 'Торговая улица, 1',
    schedule: 'Ежедневно 08:00–20:00',
    status: 'available',
    latitude: 55.75,
    longitude: 37.61,
  },
  {
    name: 'Демо магазин Восток',
    city: 'Москва',
    address: 'Торговая улица, 2',
    schedule: 'Ежедневно 09:00–18:00',
    status: 'available',
    latitude: null,
    longitude: null,
  },
  {
    name: 'Демо ночной склад',
    city: 'Москва',
    address: 'Торговая улица, 3',
    schedule: 'Ежедневно, круглосуточно',
    status: 'available',
    latitude: null,
    longitude: null,
  },
  {
    name: 'Демо магазин Запад',
    city: 'Москва',
    address: 'Торговая улица, 4',
    schedule: 'Вт–Сб 10:00–17:00',
    status: 'unavailable',
    latitude: null,
    longitude: null,
  },
] as const;

export const demoRoutes = [
  { endPointId: demoId(4, 1), day: 0, startTime: '09:00', endTime: '10:00' },
  { endPointId: demoId(4, 3), day: 0, startTime: '22:00', endTime: '23:00' },
  { endPointId: demoId(4, 3), day: 1, startTime: '00:00', endTime: '01:00' },
  { endPointId: demoId(4, 1), day: 0, startTime: '12:00', endTime: '14:00' },
  { endPointId: demoId(4, 2), day: 0, startTime: '12:00', endTime: '14:00' },
  { endPointId: demoId(4, 3), day: 0, startTime: '12:00', endTime: '14:00' },
] as const;

export const demoTrips = [
  {
    driverId: demoId(1, 1),
    vehicleId: demoId(2, 1),
    routeIds: [demoId(5, 1)],
    startTime: '08:00',
    endTime: '11:00',
    endDay: 0,
  },
  {
    driverId: demoId(1, 2),
    vehicleId: demoId(2, 2),
    routeIds: [demoId(5, 2), demoId(5, 3)],
    startTime: '21:00',
    endTime: '02:00',
    endDay: 1,
  },
] as const;

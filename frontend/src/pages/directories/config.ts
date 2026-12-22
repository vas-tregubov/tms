import DistributionCenterIcon from '@/shared/assets/icons/distribution-center.svg?react'
import LocationIcon from '@/shared/assets/icons/location.svg?react'
import PersonIcon from '@/shared/assets/icons/person.svg?react'
import TruckIcon from '@/shared/assets/icons/truck.svg?react'

export const DIRECTORIES = [
  {
    kind: 'distribution-centers',
    title: 'РЦ',
    heading: 'Распределительные центры (РЦ)',
    description: 'Распределительные центры',
    icon: DistributionCenterIcon,
    iconClassName: 'size-12',
    add: 'Добавить распределительный центр',
    edit: 'Редактировать распределительный центр',
  },
  {
    kind: 'logistics-points',
    title: 'Логистические точки',
    heading: 'Логистические точки',
    description: 'Точки приёмки транспорта',
    icon: LocationIcon,
    iconClassName: 'size-[34.8px]',
    add: 'Добавить логистическую точку',
    edit: 'Редактировать логистическую точку',
  },
  {
    kind: 'drivers',
    title: 'Водители',
    heading: 'Водители',
    description: 'Участники рейсов',
    icon: PersonIcon,
    iconClassName: 'size-[56.4px]',
    add: 'Добавить водителя',
    edit: 'Редактировать водителя',
  },
  {
    kind: 'vehicles',
    title: 'Транспортные средства',
    heading: 'Транспортные средства',
    description: 'Парк транспорта',
    icon: TruckIcon,
    iconClassName: 'size-12',
    add: 'Добавить транспортное средство',
    edit: 'Редактировать транспортное средство',
  },
] as const

export const DIRECTORY_PAGE_SIZE = 5

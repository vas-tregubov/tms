import { expect, it } from 'vitest'

import { tripResponse } from '@/test/tripFixtures'
import { tripFromResponse } from '@/entities/trip'

import { filterTrips } from './filterTrips'

it('searches planned Trips without dereferencing missing resources', () => {
  const trip = tripFromResponse({
    ...tripResponse,
    driver: null,
    vehicle: null,
    status: 'created',
  })
  const filters = {
    search: trip.number,
    startDate: '',
    endDate: '',
    status: 'created',
  }
  expect(filterTrips([trip], filters)).toEqual([trip])
  expect(filterTrips([trip], { ...filters, search: 'Петров' })).toEqual([])
  expect(filterTrips([trip], { ...filters, search: 'TEST-1' })).toEqual([])
})

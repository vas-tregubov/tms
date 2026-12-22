import { Route, Routes } from 'react-router'

import CreateRoutePage from '@/pages/create-route'
import CreateTripPage from '@/pages/create-trip'
import DirectoriesPage from '@/pages/directories'
import EditRoutePage from '@/pages/edit-route'
import PlaceholderPage from '@/pages/placeholder'
import RouteDetailsPage from '@/pages/route-details'
import RoutesPage from '@/pages/routes'
import TripDetailsPage from '@/pages/trip-details'
import TripsPage from '@/pages/trips'

import RoutedAppLayout from './RoutedAppLayout'

const AppRouter = () => (
  <Routes>
    <Route
      path="/login"
      element={
        <main className="p-5">
          <PlaceholderPage title="Вход" />
        </main>
      }
    />
    <Route element={<RoutedAppLayout />}>
      <Route index element={<PlaceholderPage title="Главная" />} />
      <Route path="routes">
        <Route index element={<RoutesPage />} />
        <Route path="new" element={<CreateRoutePage />} />
        <Route path=":routeId" element={<RouteDetailsPage />} />
        <Route path=":routeId/edit" element={<EditRoutePage />} />
      </Route>
      <Route path="trips">
        <Route index element={<TripsPage />} />
        <Route path="new" element={<CreateTripPage />} />
        <Route path=":tripId" element={<TripDetailsPage />} />
      </Route>
      <Route path="directories" element={<DirectoriesPage />} />
      <Route path="reports" element={<PlaceholderPage title="Отчёты" />} />
      <Route path="settings" element={<PlaceholderPage title="Настройки" />} />
      <Route
        path="*"
        element={<PlaceholderPage title="Страница не найдена" />}
      />
    </Route>
  </Routes>
)

export default AppRouter

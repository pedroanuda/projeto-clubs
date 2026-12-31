import { BrowserRouter, Navigate, Routes, Route } from 'react-router';
import {
  Configs,
  PetDetails,
  Help,
  OwnerDetails,
  WatchingPets,
  WatchingOwners,
  ProviderPage,
  ErrorPage,
  Catalog,
  WatchingServices,
  ServiceDetails,
  WatchingPackages,
  PackageDetails,
  Agenda,
  SchedulingDetails,
} from '@/pages';

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ProviderPage />}>
          <Route index element={<WatchingPets />} />
          <Route path="owners" element={<WatchingOwners />}>
            <Route path="view/:id" element={<OwnerDetails />} />
            <Route path="create" element={<OwnerDetails createMode={true} />} />
          </Route>
          <Route path="agenda" element={<Agenda />}>
            <Route path="view/:id" element={<SchedulingDetails />} />
          </Route>
          <Route path="catalog" element={<Catalog />}>
            <Route index element={<Navigate to="services" replace />} />
            <Route path="services" element={<WatchingServices />}>
              <Route path="create" element={<ServiceDetails createMode={true} />} />
              <Route path="view/:id" element={<ServiceDetails />} />
            </Route>
            <Route path="packages" element={<WatchingPackages />}>
              <Route path="create" element={<PackageDetails createMode={true} />} />
              <Route path="view/:id" element={<PackageDetails />} />
            </Route>
          </Route>
          <Route path="dogdetails/:id" element={<PetDetails />} />
          <Route path="settings" element={<Configs />} />
          <Route path="help" element={<Help />} />
          <Route
            path="*"
            element={
              <ErrorPage
                locationTo="/"
                buttonText="Ir para página inicial"
                title="Página ainda em desenvolvimento"
              />
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

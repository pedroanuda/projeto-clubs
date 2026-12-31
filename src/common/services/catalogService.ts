import api from '@/common/api';
import IPackageModel from '@/common/interfaces/IPackageModel';
import IService from '@/common/interfaces/IService';
import { parseSqliteDate } from '@/utils/date';

export interface DeleteOutcome {
  archived: boolean;
}

export interface ListCatalogParams {
  includeArchived?: boolean;
  search?: string | null;
}

function hydrateDates<T extends { register_date?: unknown; update_date?: unknown }>(
  item: T
): T {
  return {
    ...item,
    register_date: parseSqliteDate(item.register_date as string | null | undefined),
    update_date: parseSqliteDate(item.update_date as string | null | undefined),
  };
}

// --- Serviços ---

export async function getServices(params?: ListCatalogParams): Promise<IService[]> {
  const result = await api.list<IService[]>('Service', {
    include_archived: params?.includeArchived ?? false,
    search: params?.search?.trim() || null,
  });

  return (result ?? []).map(hydrateDates);
}

export async function getService(id: number): Promise<IService> {
  const result = await api.getById<IService>('Service', id);
  return hydrateDates(result);
}

export async function addService(service: IService): Promise<number> {
  return api.create<number>('Service', {
    name: service.name.trim(),
    icon: service.icon || null,
    base_price: service.base_price,
  });
}

export async function saveService(service: IService): Promise<void> {
  await api.update('Service', {
    id: service.id,
    name: service.name.trim(),
    icon: service.icon || null,
    base_price: service.base_price,
  });
}

export async function deleteService(id: number): Promise<DeleteOutcome> {
  return api.deleteById<DeleteOutcome>('Service', id);
}

export async function restoreService(id: number): Promise<void> {
  await api.call('Service', 'Restore', { id });
}

// --- Modelos de Pacote ---

export async function getPackageModels(
  params?: ListCatalogParams
): Promise<IPackageModel[]> {
  const result = await api.list<IPackageModel[]>('PackageModel', {
    include_archived: params?.includeArchived ?? false,
    search: params?.search?.trim() || null,
  });

  return (result ?? []).map(hydrateDates);
}

export async function getPackageModel(id: number): Promise<IPackageModel> {
  const result = await api.getById<IPackageModel>('PackageModel', id);
  return hydrateDates(result);
}

export async function addPackageModel(pkg: IPackageModel): Promise<number> {
  return api.create<number>('PackageModel', {
    name: pkg.name.trim(),
    base_price: pkg.base_price,
    cycle_type: pkg.cycle_type ?? 'monthly',
    visits_quota: pkg.cycle_type === 'visits' ? (pkg.visits_quota ?? null) : null,
    services: pkg.services.map((item) => ({
      service_id: item.service_id,
      amount: item.amount,
      frequency: item.frequency,
    })),
  });
}

export async function savePackageModel(pkg: IPackageModel): Promise<void> {
  await api.update('PackageModel', {
    id: pkg.id,
    name: pkg.name.trim(),
    base_price: pkg.base_price,
    cycle_type: pkg.cycle_type ?? 'monthly',
    visits_quota: pkg.cycle_type === 'visits' ? (pkg.visits_quota ?? null) : null,
    services: pkg.services.map((item) => ({
      service_id: item.service_id,
      amount: item.amount,
      frequency: item.frequency,
    })),
  });
}

export async function deletePackageModel(id: number): Promise<DeleteOutcome> {
  return api.deleteById<DeleteOutcome>('PackageModel', id);
}

export async function restorePackageModel(id: number): Promise<void> {
  await api.call('PackageModel', 'Restore', { id });
}

import api from '@/common/api';
import IPetPackage, {
  ILinkedPetPackage,
  IRenewPreview,
} from '@/common/interfaces/IPetPackage';
import { parseSqliteDate, todayIso } from '@/utils/date';

export interface AssignPetPackageParams {
  dog_id: string;
  model_id: number;
  price?: number;
  replace_active?: boolean;
  start_date?: string | null;
  cycle_end_date?: string | null;
  visits_quota?: number | null;
  service_quotas?: { service_id: number; quota: number }[] | null;
  today?: string;
}

export interface UpdatePetPackageCycleParams {
  id: number;
  cycle_end_date?: string | null;
  visits_quota: number;
  service_quotas?: { service_id: number; quota: number }[] | null;
}

export interface RenewPackageParams {
  id: number;
  start_date?: string | null;
  keep_recurrence: boolean;
  today?: string;
}

function hydratePetPackage(raw: IPetPackage): IPetPackage {
  return {
    ...raw,
    start_date: parseSqliteDate(raw.start_date as unknown as string | null | undefined),
    end_date: parseSqliteDate(raw.end_date as unknown as string | null | undefined),
    register_date: parseSqliteDate(raw.register_date as unknown as string | null | undefined),
    update_date: parseSqliteDate(raw.update_date as unknown as string | null | undefined),
  };
}

function hydrateLinkedPetPackage(raw: ILinkedPetPackage): ILinkedPetPackage {
  return {
    ...raw,
    start_date: parseSqliteDate(raw.start_date as unknown as string | null | undefined),
  };
}

export async function getPetPackages(dogId: string): Promise<IPetPackage[]> {
  const result = await api.call<IPetPackage[]>('Package', 'ListByPet', { dog_id: dogId });
  return (result ?? []).map(hydratePetPackage);
}

export async function assignPetPackage(params: AssignPetPackageParams): Promise<number> {
  return api.create<number>('Package', {
    dog_id: params.dog_id,
    model_id: params.model_id,
    price: params.price ?? null,
    replace_active: params.replace_active ?? false,
    start_date: params.start_date ?? null,
    cycle_end_date: params.cycle_end_date ?? null,
    visits_quota: params.visits_quota ?? null,
    service_quotas: params.service_quotas ?? null,
    today: params.today ?? todayIso(),
  });
}

export async function updatePetPackagePrice(id: number, price: number): Promise<void> {
  await api.update('Package', { id, price });
}

export async function updatePetPackageCycle(
  params: UpdatePetPackageCycleParams
): Promise<void> {
  await api.call('Package', 'UpdateCycle', {
    id: params.id,
    cycle_end_date: params.cycle_end_date ?? null,
    visits_quota: params.visits_quota,
    service_quotas: params.service_quotas ?? null,
  });
}

export async function countPackageFutureOpen(
  id: number,
  today: string = todayIso()
): Promise<number> {
  const result = await api.call<number>('Package', 'CountFutureOpen', { id, today });
  return result ?? 0;
}

export async function completePetPackage(
  id: number,
  today: string = todayIso()
): Promise<void> {
  await api.call('Package', 'Complete', { id, today });
}

export async function previewRenewPetPackage(
  params: RenewPackageParams
): Promise<IRenewPreview> {
  return api.call<IRenewPreview>('Package', 'PreviewRenew', {
    id: params.id,
    start_date: params.start_date ?? null,
    keep_recurrence: params.keep_recurrence,
    today: params.today ?? todayIso(),
  });
}

export async function renewPetPackage(params: RenewPackageParams): Promise<number> {
  return api.call<number>('Package', 'Renew', {
    id: params.id,
    start_date: params.start_date ?? null,
    keep_recurrence: params.keep_recurrence,
    today: params.today ?? todayIso(),
  });
}

export async function deletePetPackage(id: number): Promise<void> {
  await api.deleteById('Package', id);
}

export async function getPetsByPackageModel(
  modelId: number,
  includeCompleted: boolean = false
): Promise<ILinkedPetPackage[]> {
  const result = await api.call<ILinkedPetPackage[]>('Package', 'ListPetsByModel', {
    model_id: modelId,
    include_completed: includeCompleted,
  });

  return (result ?? []).map(hydrateLinkedPetPackage);
}

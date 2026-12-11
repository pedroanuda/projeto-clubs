import api from '@/common/api';
import IPetPackage, { ILinkedPetPackage } from '@/common/interfaces/IPetPackage';
import { parseSqliteDate } from '@/utils/date';

export interface AssignPetPackageParams {
  dog_id: string;
  model_id: number;
  price?: number;
  replace_active?: boolean;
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
  });
}

export async function updatePetPackagePrice(id: number, price: number): Promise<void> {
  await api.update('Package', { id, price });
}

export async function completePetPackage(id: number): Promise<void> {
  await api.call('Package', 'Complete', { id });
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

import api from '@/common/api';
import {
  ICreatePaymentParams,
  IPaymentDetail,
  IPendingPaymentItem,
} from '@/common/interfaces/IPayment';
import { todayIso } from '@/utils/date';

export async function listPendingPaymentsByOwner(params: {
  ownerId?: string | null;
  dogId?: string | null;
  today?: string;
}): Promise<IPendingPaymentItem[]> {
  const result = await api.call<IPendingPaymentItem[]>('Payment', 'ListPendingByOwner', {
    owner_id: params.ownerId ?? null,
    dog_id: params.dogId ?? null,
    today: params.today ?? todayIso(),
  });
  return result ?? [];
}

export async function createPayment(params: ICreatePaymentParams): Promise<number> {
  return api.create<number>('Payment', {
    owner_id: params.owner_id ?? null,
    items: params.items,
    discount: params.discount ?? 0,
    type: params.type,
    date: params.date,
    notes: params.notes ?? null,
  });
}

export async function getPaymentDetail(id: number): Promise<IPaymentDetail> {
  return api.getById<IPaymentDetail>('Payment', id);
}

export async function deletePayment(id: number): Promise<void> {
  await api.deleteById('Payment', id);
}

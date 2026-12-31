import api from '@/common/api';
import IScheduling, {
  IDaySummary,
  IRecurrence,
  IRecurrencePreview,
  ISaveRecurrenceParams,
  ISchedulingServiceInput,
  SchedulingStatus,
} from '@/common/interfaces/IScheduling';

export interface CreateSchedulingParams {
  dog_id: string;
  date: string;
  time?: string | null;
  observations?: string | null;
  link_active_package?: boolean;
  allow_over_quota?: boolean;
  services?: ISchedulingServiceInput[] | null;
}

export async function getSchedulingsByDate(date: string): Promise<IScheduling[]> {
  const result = await api.call<IScheduling[]>('Scheduling', 'ListByDate', { date });
  return result ?? [];
}

export async function getSchedulingsSummaryByRange(
  from: string,
  to: string
): Promise<IDaySummary[]> {
  const result = await api.call<IDaySummary[]>('Scheduling', 'SummaryByRange', { from, to });
  return result ?? [];
}

export async function getSchedulingsByPet(
  dogId: string,
  from?: string,
  to?: string
): Promise<IScheduling[]> {
  const result = await api.call<IScheduling[]>('Scheduling', 'ListByPet', {
    dog_id: dogId,
    from: from ?? null,
    to: to ?? null,
  });
  return result ?? [];
}

export async function getSchedulingsByPackage(packageId: number): Promise<IScheduling[]> {
  const result = await api.call<IScheduling[]>('Scheduling', 'ListByPackage', {
    package_id: packageId,
  });
  return result ?? [];
}

export async function getScheduling(id: number): Promise<IScheduling> {
  return api.getById<IScheduling>('Scheduling', id);
}

export async function createScheduling(params: CreateSchedulingParams): Promise<number> {
  return api.create<number>('Scheduling', {
    dog_id: params.dog_id,
    date: params.date,
    time: params.time ?? null,
    observations: params.observations ?? null,
    link_active_package: params.link_active_package ?? true,
    allow_over_quota: params.allow_over_quota ?? false,
    services: params.services ?? null,
  });
}

export async function rescheduleScheduling(
  id: number,
  date: string,
  time?: string | null
): Promise<void> {
  await api.call('Scheduling', 'Reschedule', { id, date, time: time ?? null });
}

export async function setSchedulingStatus(
  id: number,
  status: SchedulingStatus,
  reason?: string | null
): Promise<void> {
  await api.call('Scheduling', 'SetStatus', {
    id,
    status,
    reason: reason ?? null,
  });
}

export async function setSchedulingStatusBulk(
  ids: number[],
  status: 'fulfilled' | 'todate'
): Promise<void> {
  await api.call('Scheduling', 'SetStatusBulk', { ids, status });
}

export async function updateSchedulingServices(
  id: number,
  services: ISchedulingServiceInput[]
): Promise<void> {
  await api.call('Scheduling', 'UpdateServices', { id, services });
}

export async function updateSchedulingObservations(
  id: number,
  observations: string | null
): Promise<void> {
  await api.call('Scheduling', 'UpdateObservations', { id, observations });
}

export async function deleteScheduling(id: number): Promise<void> {
  await api.deleteById('Scheduling', id);
}

export async function getPackageRecurrence(packageId: number): Promise<IRecurrence | null> {
  const result = await api.call<IRecurrence | null>('Scheduling', 'GetRecurrence', {
    package_id: packageId,
  });
  return result ?? null;
}

export async function previewPackageRecurrence(
  params: ISaveRecurrenceParams
): Promise<IRecurrencePreview> {
  return api.call<IRecurrencePreview>('Scheduling', 'PreviewRecurrence', {
    ...params,
    time: params.time ?? null,
    monthly_services_on: params.monthly_services_on ?? 'none',
  });
}

export async function savePackageRecurrence(
  params: ISaveRecurrenceParams
): Promise<IRecurrence> {
  return api.call<IRecurrence>('Scheduling', 'SaveRecurrence', {
    ...params,
    time: params.time ?? null,
    monthly_services_on: params.monthly_services_on ?? 'none',
  });
}

export async function stopPackageRecurrence(
  packageId: number,
  effectiveFrom: string
): Promise<void> {
  await api.call('Scheduling', 'StopRecurrence', {
    package_id: packageId,
    effective_from: effectiveFrom,
  });
}

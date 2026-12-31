import { IPaymentSummary } from './IPayment';
import { PackageCycleType } from './IPackageModel';

export type SchedulingStatus = 'todate' | 'fulfilled' | 'lost' | 'cancelled';
export type SchedulingPaymentStatus = 'included' | 'pending' | 'paid';
export type SchedulingServiceSource = 'package' | 'extra';
export type LessFrequentPlacement = 'none' | 'first' | 'last';

export interface ISchedulingService {
  service_id: number;
  name: string;
  icon?: string | null;
  price: number;
  source: SchedulingServiceSource;
  charged: boolean;
}

export interface ISchedulingServiceInput {
  service_id: number;
  price: number;
  source: SchedulingServiceSource;
  charged: boolean;
}

export default interface IScheduling {
  id: number;
  date: string;
  time?: string | null;
  status: SchedulingStatus;
  status_reason?: string | null;
  observations?: string | null;
  payment_status: SchedulingPaymentStatus;
  payment?: IPaymentSummary | null;
  total_charged: number;
  package_id?: number | null;
  package_name?: string | null;
  package_cycle_type?: PackageCycleType | null;
  package_payment_status?: 'paid' | 'pending' | null;
  recurrence_id?: number | null;
  visit_index?: number | null;
  visits_quota?: number | null;
  dog_id: string;
  dog_name: string;
  dog_picture_path?: string | null;
  breed_name: string;
  owner_id?: string | null;
  owner_name?: string | null;
  services: ISchedulingService[];
}

export interface IDaySummary {
  date: string;
  total: number;
  fulfilled: number;
  pending_payment: number;
}

export interface IRecurrence {
  id: number;
  package_id: number;
  interval_weeks: number;
  weekdays: number[];
  time?: string | null;
  start_date: string;
  monthly_services_on: LessFrequentPlacement;
  status: 'active' | 'ended';
}

export interface ISaveRecurrenceParams {
  package_id: number;
  interval_weeks: number;
  weekdays: number[];
  time?: string | null;
  start_date: string;
  effective_from: string;
  monthly_services_on?: LessFrequentPlacement;
}

export interface IRecurrencePreview {
  dates_to_create: string[];
  conflict_dates: string[];
  removed_dates: string[];
  unscheduled_remaining: number;
  resulting_visits_quota: number;
  cycle_type: PackageCycleType;
}

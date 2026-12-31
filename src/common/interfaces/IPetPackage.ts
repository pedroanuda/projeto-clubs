import { IPackageModelItem, PackageCycleType } from './IPackageModel';
import { CatalogStatus } from './IService';
import { PetStatus } from './IPet';
import { IPaymentSummary } from './IPayment';
import { IRecurrence } from './IScheduling';

export type PackageContractStatus = 'in-progress' | 'completed';

export interface IPackageServiceQuota {
  service_id: number;
  quota: number;
  used: number;
  name?: string | null;
  icon?: string | null;
}

export interface IPackageUsage {
  visits_quota: number;
  booked: number;
  consumed: number;
  to_schedule: number;
  // Reservado para próxima etapa (consumo por serviço)
  services?: { service_id: number; quota: number; consumed: number }[];
}

export default interface IPetPackage {
  id: number;
  status: PackageContractStatus;
  cycle_type: PackageCycleType;
  model_id: number;
  dog_id: string;
  payment_id?: number | null;
  payment?: IPaymentSummary | null;
  price: number;
  start_date?: Date | null;
  cycle_end_date?: string | null;
  end_date?: Date | null;
  visits_quota: number;
  renewed_from_id?: number | null;
  register_date?: Date | null;
  update_date?: Date | null;
  model_name: string;
  model_base_price: number;
  model_status: CatalogStatus;
  services: IPackageModelItem[];
  service_quotas: IPackageServiceQuota[];
  usage: IPackageUsage;
  recurrence?: IRecurrence | null;
}

export interface IRenewPreview {
  start_date: string;
  cycle_end_date?: string | null;
  visits_quota: number;
  cycle_type: PackageCycleType;
  has_recurrence: boolean;
  future_open_to_remove: number;
  next_dates: string[];
}

export interface ILinkedPetPackage {
  package_id: number;
  package_status: PackageContractStatus;
  cycle_type: PackageCycleType;
  price: number;
  start_date?: Date | null;
  dog_id: string;
  dog_name: string;
  dog_status: PetStatus;
  dog_picture_path?: string | null;
  breed_name: string;
  owners_names: string[];
}

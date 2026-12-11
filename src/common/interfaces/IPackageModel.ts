import { CatalogStatus } from './IService';

export type PackageFrequency = 'monthly' | 'weekly';

export interface IPackageModelItem {
  service_id: number;
  amount: number;
  frequency: PackageFrequency;
  name?: string;
  icon?: string | null;
  base_price?: number;
  service_status?: CatalogStatus;
}

export default interface IPackageModel {
  id?: number;
  name: string;
  base_price: number;
  status?: CatalogStatus;
  register_date?: Date | null;
  update_date?: Date | null;
  services: IPackageModelItem[];
}

import { IPackageModelItem } from './IPackageModel';
import { CatalogStatus } from './IService';
import { PetStatus } from './IPet';

export type PackageContractStatus = 'in-progress' | 'completed';

export default interface IPetPackage {
  id: number;
  status: PackageContractStatus;
  model_id: number;
  dog_id: string;
  payment_id?: number | null;
  price: number;
  start_date?: Date | null;
  end_date?: Date | null;
  register_date?: Date | null;
  update_date?: Date | null;
  model_name: string;
  model_base_price: number;
  model_status: CatalogStatus;
  services: IPackageModelItem[];
}

export interface ILinkedPetPackage {
  package_id: number;
  package_status: PackageContractStatus;
  price: number;
  start_date?: Date | null;
  dog_id: string;
  dog_name: string;
  dog_status: PetStatus;
  dog_picture_path?: string | null;
  breed_name: string;
  owners_names: string[];
}

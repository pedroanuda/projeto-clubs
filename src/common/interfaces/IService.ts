export type CatalogStatus = 'active' | 'archived';

export default interface IService {
  id?: number;
  name: string;
  icon?: string | null;
  base_price: number;
  status?: CatalogStatus;
  register_date?: Date | null;
  update_date?: Date | null;
}

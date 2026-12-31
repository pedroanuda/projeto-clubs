export type PaymentType = 'cash' | 'pix' | 'credit' | 'debit';
export type PaymentItemType = 'package' | 'scheduling';

export interface IPaymentSummary {
  id: number;
  value: number;
  subtotal: number;
  discount: number;
  type: PaymentType;
  date: string;
  notes?: string | null;
  items_count: number;
}

export interface IPaymentItemDetail {
  id: number;
  item_type: PaymentItemType;
  package_id?: number | null;
  scheduling_id?: number | null;
  amount: number;
  dog_id: string;
  dog_name: string;
  description: string;
  item_date?: string | null;
}

export interface IPaymentDetail {
  id: number;
  value: number;
  subtotal: number;
  discount: number;
  type: PaymentType;
  date: string;
  owner_id?: string | null;
  owner_name?: string | null;
  notes?: string | null;
  items: IPaymentItemDetail[];
}

export interface IPendingPaymentItem {
  item_type: PaymentItemType;
  package_id?: number | null;
  scheduling_id?: number | null;
  dog_id: string;
  dog_name: string;
  title: string;
  subtitle: string;
  date?: string | null;
  amount: number;
  is_overdue: boolean;
}

export interface IPaymentItemInput {
  item_type: PaymentItemType;
  package_id?: number | null;
  scheduling_id?: number | null;
}

export interface ICreatePaymentParams {
  owner_id?: string | null;
  items: IPaymentItemInput[];
  discount?: number;
  type: PaymentType;
  date: string;
  notes?: string | null;
}

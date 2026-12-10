export interface ServiceIconOption {
  name: string;
  label: string;
}

export const DEFAULT_SERVICE_ICON = 'pets';

export const SERVICE_ICONS: ServiceIconOption[] = [
  { name: 'shower', label: 'Banho' },
  { name: 'content_cut', label: 'Tosa' },
  { name: 'soap', label: 'Hidratação' },
  { name: 'brush', label: 'Escovação' },
  { name: 'water_drop', label: 'Perfume' },
  { name: 'pets', label: 'Geral' },
  { name: 'spa', label: 'Spa' },
  { name: 'dentistry', label: 'Dentes' },
  { name: 'hearing', label: 'Ouvidos' },
  { name: 'back_hand', label: 'Unhas' },
  { name: 'bug_report', label: 'Antipulgas' },
  { name: 'local_taxi', label: 'Leva e traz' },
  { name: 'healing', label: 'Cuidados' },
  { name: 'medication', label: 'Remédio' },
  { name: 'air', label: 'Secagem' },
  { name: 'self_care', label: 'Cuidado pessoal' },
  { name: 'face', label: 'Rosto' },
  { name: 'sanitizer', label: 'Higienização' },
  { name: 'star', label: 'Especial' },
  { name: 'bolt', label: 'Express' },
  { name: 'checkroom', label: 'Roupinha' },
  { name: 'redeem', label: 'Brinde' },
];

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Icon,
  IconButton,
  MenuButton,
  MenuItem,
  SegmentedButton,
  SegmentedButtonSet,
} from 'actify';
import { ISchedulingServiceInput } from '@/common/interfaces/IScheduling';
import IService from '@/common/interfaces/IService';
import { getServices } from '@/common/services/catalogService';
import CurrencyField from '@/components/Catalog/CurrencyField';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { formatBRL, formatDecimalInput, parseBRL } from '@/utils/currency';

export interface EditableSchedulingService extends ISchedulingServiceInput {
  name: string;
  icon?: string | null;
  priceText: string;
  basePrice?: number;
}

export interface PackageServiceEntitlement {
  service_id: number;
  quota: number;
  usedByOthers: number;
}

type ServiceBillingMode = 'package' | 'charged' | 'courtesy';

function getBillingMode(item: EditableSchedulingService): ServiceBillingMode {
  if (item.source === 'package') return 'package';
  return item.charged ? 'charged' : 'courtesy';
}

interface SchedulingServicesEditorProps {
  items: EditableSchedulingService[];
  onChange: (next: EditableSchedulingService[]) => void;
  /** Quotas dos serviços do pacote vinculado a este agendamento (vazio se avulso) */
  packageQuotas?: PackageServiceEntitlement[];
  disabled?: boolean;
}

export default function SchedulingServicesEditor({
  items,
  onChange,
  packageQuotas = [],
  disabled = false,
}: SchedulingServicesEditorProps) {
  const [editingServiceId, setEditingServiceId] = React.useState<number | null>(null);

  const servicesQuery = useQuery({
    queryKey: ['services', { includeArchived: false, searchQuery: null }],
    queryFn: () => getServices({ includeArchived: false }),
  });

  const catalogServices = servicesQuery.data ?? [];
  const catalogById = React.useMemo(() => {
    const map = new Map<number, IService>();
    for (const s of catalogServices) {
      if (s.id !== undefined) map.set(s.id, s);
    }
    return map;
  }, [catalogServices]);

  const quotaById = React.useMemo(() => {
    const map = new Map<number, PackageServiceEntitlement>();
    for (const q of packageQuotas) {
      map.set(q.service_id, q);
    }
    return map;
  }, [packageQuotas]);

  const canUseAsPackage = React.useCallback(
    (serviceId: number): boolean => {
      const q = quotaById.get(serviceId);
      return Boolean(q && q.quota > 0 && q.usedByOthers < q.quota);
    },
    [quotaById]
  );

  const availableServices = catalogServices.filter(
    (s) => s.id !== undefined && !items.some((it) => it.service_id === s.id)
  );

  // Atalhos rápidos apenas para serviços do pacote que ainda têm direito disponível no ciclo
  const quickPackageServices = React.useMemo(
    () =>
      availableServices.filter(
        (s) => s.id !== undefined && canUseAsPackage(s.id)
      ),
    [availableServices, canUseAsPackage]
  );

  const addService = (svc: IService, asPackage: boolean) => {
    if (svc.id === undefined) return;
    const allowedAsPackage = asPackage && canUseAsPackage(svc.id);
    const price = allowedAsPackage ? 0 : svc.base_price;
    const nextItem: EditableSchedulingService = {
      service_id: svc.id,
      name: svc.name,
      icon: svc.icon,
      price,
      priceText: formatDecimalInput(svc.base_price),
      basePrice: svc.base_price,
      source: allowedAsPackage ? 'package' : 'extra',
      charged: !allowedAsPackage && svc.base_price > 0,
    };
    onChange([...items, nextItem]);
    if (!allowedAsPackage) {
      setEditingServiceId(svc.id);
    }
  };

  const setItemBillingMode = (serviceId: number, mode: ServiceBillingMode) => {
    if (mode === 'package' && !canUseAsPackage(serviceId)) return;

    onChange(
      items.map((it) => {
        if (it.service_id !== serviceId) return it;
        const catalogPrice =
          it.basePrice ?? catalogById.get(serviceId)?.base_price ?? it.price ?? 0;

        if (mode === 'package') {
          return { ...it, source: 'package', charged: false, price: 0 };
        }
        if (mode === 'courtesy') {
          return { ...it, source: 'extra', charged: false, price: 0 };
        }
        const restoredPrice = it.price > 0 ? it.price : catalogPrice;
        return {
          ...it,
          source: 'extra',
          charged: true,
          price: restoredPrice,
          priceText: formatDecimalInput(restoredPrice),
        };
      })
    );
  };

  const totalCharged = items.reduce(
    (sum, it) => (it.charged ? sum + (Number.isFinite(it.price) ? it.price : 0) : sum),
    0
  );

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-sm font-semibold">Serviços ({items.length})</span>
        {!disabled && availableServices.length > 0 && (
          <MenuButton
            label={
              <Button variant="text" type="button">
                <Icon className="[--md-icon-size:18px]">Add</Icon>
                <span>Adicionar</span>
              </Button>
            }
          >
            {availableServices.map((svc) => {
              const sid = svc.id!;
              const q = quotaById.get(sid);
              const eligible = canUseAsPackage(sid);
              const exhausted = Boolean(q && q.quota > 0 && q.usedByOthers >= q.quota);

              return (
                <MenuItem
                  key={sid}
                  id={String(sid)}
                  onAction={() => addService(svc, eligible)}
                >
                  <div className="flex items-center justify-between gap-4 w-full">
                    <span className="inline-flex items-center gap-2">
                      <Icon className="[--md-icon-size:18px]">
                        {svc.icon || DEFAULT_SERVICE_ICON}
                      </Icon>
                      <span>{svc.name}</span>
                    </span>
                    <span className="text-xs opacity-75">
                      {eligible
                        ? `Do pacote (${q!.usedByOthers}/${q!.quota})`
                        : exhausted
                          ? `Cota usada (${q!.usedByOthers}/${q!.quota}) · ${formatBRL(svc.base_price)}`
                          : formatBRL(svc.base_price)}
                    </span>
                  </div>
                </MenuItem>
              );
            })}
          </MenuButton>
        )}
      </div>

      {/* Atalhos rápidos para serviços do pacote com saldo no ciclo */}
      {!disabled && quickPackageServices.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-outline">Do pacote:</span>
          {quickPackageServices.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => addService(svc, true)}
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border cursor-pointer transition-colors hover:opacity-80"
              style={{
                backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
                borderColor: 'var(--md-sys-color-outline-variant)',
                color: 'var(--md-sys-color-primary)',
              }}
            >
              <Icon className="[--md-icon-size:14px]">Add</Icon>
              <span>{svc.name}</span>
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-outline py-1">Nenhum serviço vinculado.</p>
      ) : (
        <div
          className="rounded-xl border divide-y overflow-hidden"
          style={{
            backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
            borderColor: 'var(--md-sys-color-outline-variant)',
          }}
        >
          {items.map((item) => {
            const mode = getBillingMode(item);
            const isEditing = !disabled && editingServiceId === item.service_id;
            const q = quotaById.get(item.service_id);
            const eligibleForPackage = canUseAsPackage(item.service_id);
            const quotaExhausted = Boolean(
              q && q.quota > 0 && q.usedByOthers >= q.quota
            );

            const statusLabel =
              mode === 'package'
                ? 'Incluso no pacote'
                : mode === 'courtesy'
                  ? 'Cortesia'
                  : formatBRL(item.price);

            return (
              <div
                key={item.service_id}
                className="px-3 py-2.5 flex flex-col gap-2.5"
                style={{ borderColor: 'var(--md-sys-color-outline-variant)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setEditingServiceId((cur) =>
                        cur === item.service_id ? null : item.service_id
                      )
                    }
                    className={`flex items-center gap-2.5 min-w-0 text-left flex-1 ${
                      disabled ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <Icon className="[--md-icon-size:18px] shrink-0 opacity-80">
                      {item.icon || DEFAULT_SERVICE_ICON}
                    </Icon>
                    <span className="font-medium text-sm truncate">{item.name}</span>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="text-xs font-medium"
                      style={{
                        color:
                          mode === 'charged'
                            ? 'var(--md-sys-color-on-surface)'
                            : 'var(--md-sys-color-on-surface-variant)',
                      }}
                    >
                      {statusLabel}
                    </span>

                    {!disabled && (
                      <>
                        <IconButton
                          aria-label={`Editar ${item.name}`}
                          onPress={() =>
                            setEditingServiceId((cur) =>
                              cur === item.service_id ? null : item.service_id
                            )
                          }
                          style={{ width: '28px', height: '28px' }}
                        >
                          <Icon className="[--md-icon-size:16px]">
                            {isEditing ? 'Expand_Less' : 'Edit'}
                          </Icon>
                        </IconButton>
                        <IconButton
                          aria-label={`Remover ${item.name}`}
                          onPress={() => {
                            if (editingServiceId === item.service_id) {
                              setEditingServiceId(null);
                            }
                            onChange(
                              items.filter((it) => it.service_id !== item.service_id)
                            );
                          }}
                          style={{ width: '28px', height: '28px' }}
                        >
                          <Icon className="[--md-icon-size:16px]">Close</Icon>
                        </IconButton>
                      </>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="flex flex-col gap-2 pt-1">
                    <SegmentedButtonSet>
                      <div role="group" className="h-9 grid grid-flow-col auto-rows-auto">
                        {eligibleForPackage && (
                          <SegmentedButton
                            label="Incluso no pacote"
                            selected={mode === 'package'}
                            onPress={() => setItemBillingMode(item.service_id, 'package')}
                            className="rounded-l-full"
                          />
                        )}
                        <SegmentedButton
                          label="Avulso cobrado"
                          selected={mode === 'charged'}
                          onPress={() => setItemBillingMode(item.service_id, 'charged')}
                          className={!eligibleForPackage ? 'rounded-l-full' : undefined}
                        />
                        <SegmentedButton
                          label="Cortesia"
                          selected={mode === 'courtesy'}
                          onPress={() => setItemBillingMode(item.service_id, 'courtesy')}
                          className="rounded-r-full"
                        />
                      </div>
                    </SegmentedButtonSet>

                    {quotaExhausted && mode !== 'package' && q && (
                      <span className="text-[11px] text-outline">
                        Cota deste serviço no ciclo já utilizada ({q.usedByOthers}/{q.quota}).
                      </span>
                    )}

                    {mode === 'charged' && (
                      <div className="w-40">
                        <CurrencyField
                          label="Valor"
                          value={item.priceText}
                          onChange={(val) => {
                            const parsed = parseBRL(val);
                            onChange(
                              items.map((it) =>
                                it.service_id === item.service_id
                                  ? {
                                      ...it,
                                      priceText: val,
                                      price: Number.isNaN(parsed) ? 0 : parsed,
                                    }
                                  : it
                              )
                            );
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {totalCharged > 0 && (
        <div className="flex items-center justify-between text-sm pt-0.5">
          <span className="text-outline">Total cobrado no agendamento</span>
          <span className="font-bold" style={{ color: 'var(--md-sys-color-primary)' }}>
            {formatBRL(totalCharged)}
          </span>
        </div>
      )}
    </div>
  );
}

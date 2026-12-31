import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Checkbox, Icon, TextField } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import CurrencyField from '@/components/Catalog/CurrencyField';
import DateField from '@/components/DateField';
import {
  IPaymentItemInput,
  IPendingPaymentItem,
  PaymentType,
} from '@/common/interfaces/IPayment';
import { createPayment, listPendingPaymentsByOwner } from '@/common/services/paymentService';
import { formatBRL, parseBRL } from '@/utils/currency';
import { formatFullBrDate, todayIso } from '@/utils/date';
import { PAYMENT_TYPE_OPTIONS } from '@/utils/scheduling';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

interface PaymentDialogProps {
  open: boolean;
  onClose: () => void;
  ownerId?: string | null;
  ownerName?: string | null;
  dogId?: string | null;
  initialItems?: IPaymentItemInput[];
  onSuccess?: () => void;
}

function itemKey(item: {
  item_type: string;
  package_id?: number | null;
  scheduling_id?: number | null;
}): string {
  return item.item_type === 'package' ? `pkg:${item.package_id}` : `sch:${item.scheduling_id}`;
}

export default function PaymentDialog({
  open,
  onClose,
  ownerId,
  ownerName,
  dogId,
  initialItems = [],
  onSuccess,
}: PaymentDialogProps) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(new Set());
  const [discountText, setDiscountText] = React.useState('0,00');
  const [paymentType, setPaymentType] = React.useState<PaymentType>('pix');
  const [paymentDate, setPaymentDate] = React.useState(todayIso());
  const [notes, setNotes] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);

  const pendingQuery = useQuery({
    queryKey: ['pendingPayments', ownerId ?? null, dogId ?? null],
    queryFn: () =>
      listPendingPaymentsByOwner({
        ownerId: ownerId ?? null,
        dogId: dogId ?? null,
        today: todayIso(),
      }),
    enabled: open && Boolean(ownerId || dogId),
  });

  const pendingItems = pendingQuery.data ?? [];

  React.useEffect(() => {
    if (!open) return;
    setDiscountText('0,00');
    setPaymentType('pix');
    setPaymentDate(todayIso());
    setNotes('');
    setFormError(null);
  }, [open]);

  React.useEffect(() => {
    if (!open || !pendingQuery.data) return;
    if (initialItems.length > 0) {
      const initSet = new Set(initialItems.map(itemKey));
      const available = new Set(pendingQuery.data.map(itemKey));
      const filtered = new Set([...initSet].filter((k) => available.has(k)));
      setSelectedKeys(filtered.size > 0 ? filtered : new Set(pendingQuery.data.map(itemKey)));
    } else {
      setSelectedKeys(new Set(pendingQuery.data.map(itemKey)));
    }
  }, [open, pendingQuery.data, initialItems]);

  const toggleItem = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    if (formError) setFormError(null);
  };

  const selectedItems = React.useMemo(
    () => pendingItems.filter((it) => selectedKeys.has(itemKey(it))),
    [pendingItems, selectedKeys]
  );

  const subtotal = React.useMemo(
    () => selectedItems.reduce((sum, it) => sum + it.amount, 0),
    [selectedItems]
  );

  const parsedDiscount = React.useMemo(() => {
    if (!discountText.trim()) return 0;
    const val = parseBRL(discountText);
    return Number.isNaN(val) ? 0 : val;
  }, [discountText]);

  const netTotal = Math.max(0, subtotal - parsedDiscount);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (selectedItems.length === 0) {
        throw new Error('Selecione pelo menos um item para registrar o pagamento.');
      }
      if (parsedDiscount < 0 || parsedDiscount > subtotal + 0.001) {
        throw new Error('O desconto deve estar entre R$ 0,00 e o subtotal.');
      }
      if (!paymentDate) {
        throw new Error('Informe a data do pagamento.');
      }

      await createPayment({
        owner_id: ownerId ?? null,
        items: selectedItems.map((it) => ({
          item_type: it.item_type,
          package_id: it.package_id ?? null,
          scheduling_id: it.scheduling_id ?? null,
        })),
        discount: parsedDiscount,
        type: paymentType,
        date: paymentDate,
        notes: notes.trim() || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schedulings'] });
      queryClient.invalidateQueries({ queryKey: ['scheduling'] });
      queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
      queryClient.invalidateQueries({ queryKey: ['petPackages'] });
      queryClient.invalidateQueries({ queryKey: ['pendingPayments'] });
      openSnackbar('Pagamento registrado com sucesso!', 'success');
      onSuccess?.();
      onClose();
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const renderItemRow = (item: IPendingPaymentItem) => {
    const key = itemKey(item);
    const checked = selectedKeys.has(key);
    return (
      <label
        key={key}
        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors"
        style={{
          backgroundColor: checked
            ? 'var(--md-sys-color-surface-container-high)'
            : 'var(--md-sys-color-surface-container-lowest)',
          borderColor: checked
            ? 'var(--md-sys-color-primary)'
            : 'var(--md-sys-color-outline-variant)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Checkbox
            isSelected={checked}
            onChange={() => toggleItem(key)}
            aria-label={`Selecionar ${item.title} de ${item.dog_name}`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-medium text-sm truncate">
                {item.dog_name} · {item.title}
              </span>
              {item.is_overdue && (
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--md-sys-color-error-container)',
                    color: 'var(--md-sys-color-on-error-container)',
                  }}
                >
                  Em atraso
                </span>
              )}
            </div>
            <span
              className="text-xs block truncate"
              style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
            >
              {item.subtitle}
              {item.date ? ` · ${formatFullBrDate(item.date)}` : ''}
            </span>
          </div>
        </div>
        <span className="font-semibold text-sm shrink-0">{formatBRL(item.amount)}</span>
      </label>
    );
  };

  return (
    <StylishDialog
      open={open}
      onClose={onClose}
      className="max-w-[94%] w-full sm:max-w-[540px] p-5 h-[85%]"
    >
      <div className="flex flex-col h-full gap-4">
        <div className="shrink-0">
          <h5 className="text-lg font-bold">Registrar pagamento</h5>
          {ownerName && (
            <p className="text-xs text-outline mt-0.5">
              Dono: <strong>{ownerName}</strong> — marque pacotes e serviços pagos juntos.
            </p>
          )}
        </div>

        <div className="flex flex-col flex-1 min-h-0 gap-4 overflow-y-auto pr-1">
          {pendingQuery.isPending ? (
            <div className="py-6 text-center text-sm text-outline">
              Carregando pendências...
            </div>
          ) : pendingItems.length === 0 ? (
            <div
              className="p-4 rounded-xl text-sm text-center"
              style={{
                backgroundColor: 'var(--md-sys-color-surface-container)',
                color: 'var(--md-sys-color-on-surface-variant)',
              }}
            >
              Não há pacotes ou serviços pendentes de pagamento.
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1 shrink-0">
                {pendingItems.map(renderItemRow)}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CurrencyField
                  label="Desconto (opcional)"
                  value={discountText}
                  onChange={(val) => {
                    setDiscountText(val);
                    if (formError) setFormError(null);
                  }}
                />
                <DateField
                  label="Data do pagamento"
                  value={paymentDate}
                  onChange={setPaymentDate}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-outline">Meio de pagamento</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PAYMENT_TYPE_OPTIONS.map((opt) => {
                    const active = paymentType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPaymentType(opt.value)}
                        className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? 'var(--md-sys-color-primary-container)'
                            : 'var(--md-sys-color-surface-container-lowest)',
                          color: active
                            ? 'var(--md-sys-color-on-primary-container)'
                            : 'var(--md-sys-color-on-surface)',
                          borderColor: active
                            ? 'var(--md-sys-color-primary)'
                            : 'var(--md-sys-color-outline-variant)',
                        }}
                      >
                        <Icon className="[--md-icon-size:16px]">{opt.icon}</Icon>
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <TextField
                label="Observação (opcional)"
                variant="outlined"
                value={notes}
                onChange={setNotes}
                placeholder="Ex.: Desconto combo 2 pets"
              />

              <div
                className="p-3 rounded-xl flex flex-col gap-1"
                style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
              >
                <div className="flex items-center justify-between text-xs text-outline">
                  <span>Subtotal ({selectedItems.length} item(ns))</span>
                  <span>{formatBRL(subtotal)}</span>
                </div>
                {parsedDiscount > 0 && (
                  <div
                    className="flex items-center justify-between text-xs font-medium"
                    style={{ color: 'var(--md-sys-color-primary)' }}
                  >
                    <span>Desconto</span>
                    <span>− {formatBRL(parsedDiscount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-base font-bold pt-1 border-t border-outline-variant/40">
                  <span>Total a receber</span>
                  <span style={{ color: 'var(--md-sys-color-primary)' }}>
                    {formatBRL(netTotal)}
                  </span>
                </div>
              </div>
            </>
          )}

          {formError && (
            <p
              className="text-xs font-medium px-3 py-2 rounded-lg"
              style={{
                backgroundColor: 'var(--md-sys-color-error-container)',
                color: 'var(--md-sys-color-on-error-container)',
              }}
            >
              {formError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1 shrink-0">
          <Button variant="text" onPress={onClose}>
            Cancelar
          </Button>
          {pendingItems.length > 0 && (
            <Button
              variant="filled"
              isDisabled={saveMutation.isPending || selectedItems.length === 0}
              onPress={() => saveMutation.mutate()}
            >
              <Icon className="[--md-icon-size:18px]">Check</Icon>
              <span>
                {saveMutation.isPending
                  ? 'Registrando...'
                  : `Confirmar (${formatBRL(netTotal)})`}
              </span>
            </Button>
          )}
        </div>
      </div>
    </StylishDialog>
  );
}

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Checkbox, Icon } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import DateField from '@/components/DateField';
import IPetPackage from '@/common/interfaces/IPetPackage';
import {
  previewRenewPetPackage,
  renewPetPackage,
} from '@/common/services/petPackageService';
import { formatBRL, formatCycleUnit } from '@/utils/currency';
import { formatFullBrDate, todayIso } from '@/utils/date';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

interface RenewPackageDialogProps {
  open: boolean;
  onClose: () => void;
  petName: string;
  pkg: IPetPackage;
  onRenewed?: (newPackageId: number, openPayment: boolean) => void;
}

export default function RenewPackageDialog({
  open,
  onClose,
  petName,
  pkg,
  onRenewed,
}: RenewPackageDialogProps) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [startDate, setStartDate] = React.useState('');
  const [keepRecurrence, setKeepRecurrence] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setStartDate('');
    setKeepRecurrence(Boolean(pkg.recurrence));
    setError(null);
  }, [open, pkg.recurrence]);

  const previewQuery = useQuery({
    queryKey: ['renewPreview', pkg.id, startDate, keepRecurrence],
    queryFn: () =>
      previewRenewPetPackage({
        id: pkg.id,
        start_date: startDate || null,
        keep_recurrence: keepRecurrence,
        today: todayIso(),
      }),
    enabled: open,
  });

  const renewMutation = useMutation({
    mutationFn: async (openPaymentAfter: boolean) => {
      const newId = await renewPetPackage({
        id: pkg.id,
        start_date: startDate || null,
        keep_recurrence: keepRecurrence,
        today: todayIso(),
      });
      return { newId, openPaymentAfter };
    },
    onSuccess: ({ newId, openPaymentAfter }) => {
      queryClient.invalidateQueries({ queryKey: ['petPackages', pkg.dog_id] });
      queryClient.invalidateQueries({ queryKey: ['schedulings'] });
      queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
      queryClient.invalidateQueries({ queryKey: ['pendingPayments'] });
      openSnackbar('Ciclo renovado com sucesso!', 'success');
      onClose();
      onRenewed?.(newId, openPaymentAfter);
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  const preview = previewQuery.data;

  return (
    <StylishDialog
      open={open}
      onClose={onClose}
      className="max-w-[94%] w-full sm:max-w-[500px] p-5"
    >
      <div className="flex flex-col gap-4">
        <div>
          <h5 className="text-lg font-bold">Renovar ciclo</h5>
          <p className="text-xs text-outline mt-0.5">
            <strong>{petName}</strong> · {pkg.model_name} (
            {formatBRL(pkg.price)}/{formatCycleUnit(pkg.cycle_type)})
          </p>
        </div>

        <DateField
          label="Data de início do novo ciclo"
          value={startDate}
          onChange={setStartDate}
          placeholder="Usar sugestão automática"
          clearable
        />

        {pkg.recurrence && (
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox isSelected={keepRecurrence} onChange={setKeepRecurrence} />
            <span>Manter agendamento automático e gerar vindas do novo ciclo</span>
          </label>
        )}

        {preview && (
          <div
            className="p-3 rounded-xl flex flex-col gap-2 text-xs"
            style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-outline">Novo ciclo</span>
              <span className="font-semibold">
                {formatFullBrDate(preview.start_date)}
                {preview.cycle_end_date
                  ? ` → ${formatFullBrDate(preview.cycle_end_date)}`
                  : ` · ${preview.visits_quota} vindas`}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-outline">Vindas no ciclo</span>
              <span className="font-semibold">{preview.visits_quota}</span>
            </div>

            {preview.next_dates.length > 0 && (
              <div className="flex flex-col gap-1 pt-1">
                <span className="text-outline">Datas que serão agendadas:</span>
                <div className="flex flex-wrap gap-1">
                  {preview.next_dates.map((d) => (
                    <span
                      key={d}
                      className="px-2 py-0.5 rounded-full font-medium"
                      style={{
                        backgroundColor: 'var(--md-sys-color-primary-container)',
                        color: 'var(--md-sys-color-on-primary-container)',
                      }}
                    >
                      {formatFullBrDate(d)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {preview.future_open_to_remove > 0 && (
              <p style={{ color: 'var(--md-sys-color-error)' }}>
                ⚠ {preview.future_open_to_remove} agendamento(s) futuro(s) em aberto do ciclo
                atual serão removidos ao concluir.
              </p>
            )}
          </div>
        )}

        {error && (
          <p
            className="text-xs font-medium px-3 py-2 rounded-lg"
            style={{
              backgroundColor: 'var(--md-sys-color-error-container)',
              color: 'var(--md-sys-color-on-error-container)',
            }}
          >
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 flex-wrap">
          <Button variant="text" onPress={onClose}>
            Cancelar
          </Button>
          <Button
            variant="tonal"
            isDisabled={renewMutation.isPending}
            onPress={() => renewMutation.mutate(false)}
          >
            Renovar
          </Button>
          <Button
            variant="filled"
            isDisabled={renewMutation.isPending}
            onPress={() => renewMutation.mutate(true)}
          >
            <Icon className="[--md-icon-size:18px]">Payments</Icon>
            <span>Renovar e pagar</span>
          </Button>
        </div>
      </div>
    </StylishDialog>
  );
}

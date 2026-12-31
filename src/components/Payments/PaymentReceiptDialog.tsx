import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Icon } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import { deletePayment, getPaymentDetail } from '@/common/services/paymentService';
import { formatBRL } from '@/utils/currency';
import { formatFullBrDate } from '@/utils/date';
import { getPaymentTypeLabel } from '@/utils/scheduling';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

interface PaymentReceiptDialogProps {
  open: boolean;
  paymentId: number | null;
  onClose: () => void;
}

export default function PaymentReceiptDialog({
  open,
  paymentId,
  onClose,
}: PaymentReceiptDialogProps) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();
  const [confirmUndo, setConfirmUndo] = React.useState(false);

  React.useEffect(() => {
    if (!open) setConfirmUndo(false);
  }, [open]);

  const detailQuery = useQuery({
    queryKey: ['paymentDetail', paymentId],
    queryFn: () => (paymentId !== null ? getPaymentDetail(paymentId) : null),
    enabled: open && paymentId !== null,
  });

  const undoMutation = useMutation({
    mutationFn: async () => {
      if (paymentId === null) return;
      await deletePayment(paymentId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schedulings'] });
      queryClient.invalidateQueries({ queryKey: ['scheduling'] });
      queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
      queryClient.invalidateQueries({ queryKey: ['petPackages'] });
      queryClient.invalidateQueries({ queryKey: ['pendingPayments'] });
      openSnackbar('Pagamento desfeito e itens reabertos.', 'neutral');
      onClose();
    },
    onError: (err: Error) => {
      openSnackbar(err.message || 'Erro ao desfazer pagamento.', 'error');
    },
  });

  const data = detailQuery.data;

  return (
    <StylishDialog
      open={open}
      onClose={onClose}
      className="max-w-[94%] w-full sm:max-w-[480px] p-5"
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h5 className="text-lg font-bold">Detalhes do pagamento</h5>
          {data && (
            <span
              className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: 'var(--md-sys-color-primary-container)',
                color: 'var(--md-sys-color-on-primary-container)',
              }}
            >
              {getPaymentTypeLabel(data.type)} · {formatFullBrDate(data.date)}
            </span>
          )}
        </div>

        {detailQuery.isPending ? (
          <p className="text-sm text-outline py-4 text-center">Carregando...</p>
        ) : !data ? (
          <p className="text-sm text-outline py-4 text-center">Pagamento não encontrado.</p>
        ) : (
          <>
            {data.owner_name && (
              <p className="text-xs text-outline">
                Dono: <strong>{data.owner_name}</strong>
              </p>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-outline uppercase tracking-wide">
                Itens quitados ({data.items.length})
              </span>
              {data.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl text-sm"
                  style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
                >
                  <div className="min-w-0">
                    <span className="font-medium block truncate">
                      {item.dog_name} · {item.description}
                    </span>
                    <span className="text-xs text-outline">
                      {item.item_type === 'package' ? 'Pacote' : 'Agendamento'}
                      {item.item_date ? ` · ${formatFullBrDate(item.item_date)}` : ''}
                    </span>
                  </div>
                  <span className="font-semibold shrink-0">{formatBRL(item.amount)}</span>
                </div>
              ))}
            </div>

            <div
              className="p-3 rounded-xl flex flex-col gap-1"
              style={{ backgroundColor: 'var(--md-sys-color-surface-container-high)' }}
            >
              <div className="flex justify-between text-xs text-outline">
                <span>Subtotal</span>
                <span>{formatBRL(data.subtotal)}</span>
              </div>
              {data.discount > 0 && (
                <div
                  className="flex justify-between text-xs font-medium"
                  style={{ color: 'var(--md-sys-color-primary)' }}
                >
                  <span>Desconto</span>
                  <span>− {formatBRL(data.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold pt-1 border-t border-outline-variant/40">
                <span>Total pago</span>
                <span style={{ color: 'var(--md-sys-color-primary)' }}>
                  {formatBRL(data.value)}
                </span>
              </div>
            </div>

            {data.notes && (
              <p className="text-xs text-outline">
                <strong>Observação:</strong> {data.notes}
              </p>
            )}

            {confirmUndo && (
              <div
                className="p-3 rounded-xl text-xs flex flex-col gap-1"
                style={{
                  backgroundColor: 'var(--md-sys-color-error-container)',
                  color: 'var(--md-sys-color-on-error-container)',
                }}
              >
                <strong>Desfazer este pagamento?</strong>
                <span>
                  {data.items.length > 1
                    ? `Todos os ${data.items.length} itens acima voltarão a ficar pendentes.`
                    : 'Este item voltará a ficar pendente.'}
                </span>
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          {data && !confirmUndo ? (
            <Button variant="text" color="error" onPress={() => setConfirmUndo(true)}>
              <Icon className="[--md-icon-size:18px]">Undo</Icon>
              <span>Desfazer pagamento</span>
            </Button>
          ) : data && confirmUndo ? (
            <Button
              variant="filled"
              color="error"
              isDisabled={undoMutation.isPending}
              onPress={() => undoMutation.mutate()}
            >
              {undoMutation.isPending ? 'Desfazendo...' : 'Confirmar desfazimento'}
            </Button>
          ) : (
            <span />
          )}
          <Button variant="text" onPress={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </StylishDialog>
  );
}

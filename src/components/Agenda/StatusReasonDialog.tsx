import React from 'react';
import { Button, TextField } from 'actify';
import StylishDialog from '@/components/StylishDialog';

interface StatusReasonDialogProps {
  open: boolean;
  mode: 'lost' | 'cancelled';
  petName: string;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export default function StatusReasonDialog({
  open,
  mode,
  petName,
  isSubmitting = false,
  onClose,
  onConfirm,
}: StatusReasonDialogProps) {
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  const isLost = mode === 'lost';

  const handleSubmit = () => {
    const trimmed = reason.trim();
    if (isLost && !trimmed) {
      setError('Informe uma justificativa para marcar como perdido/gasto.');
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <StylishDialog
      open={open}
      onClose={onClose}
      className="max-w-[94%] w-full sm:max-w-[440px] p-5"
    >
      <div className="flex flex-col gap-3">
        <h6 className="text-lg font-bold">
          {isLost ? 'Marcar como perdido / gasto?' : 'Cancelar agendamento?'}
        </h6>
        <p className="text-sm text-outline">
          {isLost
            ? `O agendamento de ${petName} contará como consumido no pacote. Informe o motivo para manter o histórico.`
            : `O agendamento de ${petName} será desmarcado e não contará como consumido no pacote.`}
        </p>

        <TextField
          label={isLost ? 'Justificativa (obrigatória)' : 'Justificativa (opcional)'}
          variant="outlined"
          type="textarea"
          isRequired={isLost}
          value={reason}
          onChange={(val) => {
            setReason(val);
            if (error) setError(null);
          }}
          placeholder={
            isLost
              ? 'Ex.: Cliente não compareceu e não avisou com antecedência'
              : 'Ex.: Pet indisposto, cliente pediu para pular esta semana'
          }
        />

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

        <div className="flex items-center justify-end gap-2 mt-1">
          <Button variant="text" onPress={onClose}>
            Voltar
          </Button>
          <Button
            variant="filled"
            color={isLost ? 'error' : 'primary'}
            isDisabled={isSubmitting}
            onPress={handleSubmit}
          >
            {isSubmitting
              ? 'Salvando...'
              : isLost
                ? 'Marcar como perdido'
                : 'Cancelar agendamento'}
          </Button>
        </div>
      </div>
    </StylishDialog>
  );
}

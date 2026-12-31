import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Icon } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import TimeField from '@/components/TimeField';
import MiniCalendar from './MiniCalendar';
import StatusChip from './StatusChip';
import IScheduling, { SchedulingStatus } from '@/common/interfaces/IScheduling';
import {
  getSchedulingsByPet,
  rescheduleScheduling,
} from '@/common/services/schedulingService';
import { addDays, formatFullBrDate } from '@/utils/date';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

interface RescheduleDialogProps {
  open: boolean;
  scheduling: IScheduling | null;
  onClose: () => void;
  onRescheduled?: (newDate: string) => void;
}

export default function RescheduleDialog({
  open,
  scheduling,
  onClose,
  onRescheduled,
}: RescheduleDialogProps) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [newDate, setNewDate] = React.useState('');
  const [newTime, setNewTime] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && scheduling) {
      setNewDate(scheduling.date);
      setNewTime(scheduling.time ?? '');
      setError(null);
    }
  }, [open, scheduling]);

  const dogId = scheduling?.dog_id ?? '';
  const rangeFrom = scheduling ? addDays(scheduling.date, -60) : undefined;
  const rangeTo = scheduling ? addDays(scheduling.date, 60) : undefined;

  const petSchedulingsQuery = useQuery({
    queryKey: ['petSchedulings', dogId, rangeFrom, rangeTo],
    queryFn: () => getSchedulingsByPet(dogId, rangeFrom, rangeTo),
    enabled: open && Boolean(dogId),
  });

  const otherSchedulings = React.useMemo(
    () =>
      (petSchedulingsQuery.data ?? [])
        .filter((s) => s.id !== scheduling?.id && s.status !== 'cancelled')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [petSchedulingsQuery.data, scheduling?.id]
  );

  const occupiedDates = React.useMemo(() => {
    const map: Record<string, SchedulingStatus> = {};
    for (const s of petSchedulingsQuery.data ?? []) {
      map[s.date] = s.status;
    }
    return map;
  }, [petSchedulingsQuery.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!scheduling) return;
      if (!newDate) throw new Error('Selecione uma data.');
      await rescheduleScheduling(scheduling.id, newDate, newTime.trim() || null);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schedulings'] });
      queryClient.invalidateQueries({ queryKey: ['scheduling'] });
      queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
      queryClient.invalidateQueries({ queryKey: ['petPackages'] });
      openSnackbar('Agendamento remarcado sem alterar os demais!', 'success');
      onRescheduled?.(newDate);
      onClose();
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  if (!scheduling) return null;

  return (
    <StylishDialog
      open={open}
      onClose={onClose}
      className="max-w-[94%] w-full sm:max-w-[640px] p-5"
    >
      <div className="flex flex-col gap-4">
        <div>
          <h5 className="text-lg font-bold">Remarcar agendamento</h5>
          <p className="text-xs text-outline mt-0.5">
            <strong>{scheduling.dog_name}</strong> · atual:{' '}
            {formatFullBrDate(scheduling.date)}
            {scheduling.time ? ` às ${scheduling.time}` : ''}. Apenas este agendamento será
            movido.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-3">
            <MiniCalendar
              selectedDate={newDate}
              onSelectDate={(d) => {
                setNewDate(d);
                if (error) setError(null);
              }}
              occupiedDates={occupiedDates}
              currentDate={scheduling.date}
            />

            <TimeField
              label="Horário (opcional)"
              value={newTime}
              onChange={setNewTime}
              clearable
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-outline uppercase tracking-wide">
              Outros agendamentos de {scheduling.dog_name} (±60 dias)
            </span>
            {petSchedulingsQuery.isPending ? (
              <p className="text-xs text-outline py-3">Carregando...</p>
            ) : otherSchedulings.length === 0 ? (
              <p className="text-xs text-outline py-3">
                Nenhum outro agendamento próximo para este pet.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1">
                {otherSchedulings.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg text-xs"
                    style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
                  >
                    <div>
                      <span className="font-semibold block">
                        {formatFullBrDate(item.date)}
                        {item.time ? ` · ${item.time}` : ''}
                      </span>
                      {item.package_name && (
                        <span className="text-[11px] text-outline">{item.package_name}</span>
                      )}
                    </div>
                    <StatusChip status={item.status} compact />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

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

        <div className="flex items-center justify-end gap-2">
          <Button variant="text" onPress={onClose}>
            Cancelar
          </Button>
          <Button
            variant="filled"
            isDisabled={mutation.isPending || !newDate}
            onPress={() => mutation.mutate()}
          >
            <Icon className="[--md-icon-size:18px]">Event</Icon>
            <span>{mutation.isPending ? 'Remarcando...' : 'Salvar nova data'}</span>
          </Button>
        </div>
      </div>
    </StylishDialog>
  );
}

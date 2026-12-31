import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Icon, SegmentedButton, SegmentedButtonSet } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import DateField from '@/components/DateField';
import TimeField from '@/components/TimeField';
import IPetPackage from '@/common/interfaces/IPetPackage';
import { LessFrequentPlacement } from '@/common/interfaces/IScheduling';
import {
  previewPackageRecurrence,
  savePackageRecurrence,
  stopPackageRecurrence,
} from '@/common/services/schedulingService';
import { formatFullBrDate, isoWeekday, todayIso, WEEKDAY_OPTIONS } from '@/utils/date';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

interface RecurrenceDialogProps {
  open: boolean;
  onClose: () => void;
  petName: string;
  pkg: IPetPackage;
}

export default function RecurrenceDialog({
  open,
  onClose,
  petName,
  pkg,
}: RecurrenceDialogProps) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const existing = pkg.recurrence ?? null;
  const today = todayIso();

  const [intervalWeeks, setIntervalWeeks] = React.useState(1);
  const [weekdays, setWeekdays] = React.useState<number[]>([isoWeekday(today)]);
  const [time, setTime] = React.useState('');
  const [startDate, setStartDate] = React.useState(today);
  const [effectiveFrom, setEffectiveFrom] = React.useState(today);
  const [placement, setPlacement] = React.useState<LessFrequentPlacement>('none');
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (existing) {
      setIntervalWeeks(existing.interval_weeks);
      setWeekdays(existing.weekdays.length > 0 ? existing.weekdays : [isoWeekday(today)]);
      setTime(existing.time ?? '');
      setStartDate(existing.start_date || today);
      setEffectiveFrom(today);
      setPlacement(existing.monthly_services_on ?? 'none');
    } else {
      setIntervalWeeks(1);
      setWeekdays([isoWeekday(today)]);
      setTime('');
      setStartDate(today);
      setEffectiveFrom(today);
      setPlacement('none');
    }
  }, [open, existing, today]);

  const hasLessFrequentServices = React.useMemo(
    () => pkg.service_quotas.some((q) => q.quota > 0 && q.quota < pkg.visits_quota),
    [pkg.service_quotas, pkg.visits_quota]
  );

  const previewQuery = useQuery({
    queryKey: [
      'recurrencePreview',
      pkg.id,
      intervalWeeks,
      weekdays.join(','),
      time,
      startDate,
      effectiveFrom,
      placement,
    ],
    queryFn: () =>
      previewPackageRecurrence({
        package_id: pkg.id,
        interval_weeks: intervalWeeks,
        weekdays,
        time: time.trim() || null,
        start_date: startDate,
        effective_from: effectiveFrom,
        monthly_services_on: placement,
      }),
    enabled: open && weekdays.length > 0 && Boolean(startDate) && Boolean(effectiveFrom),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['petPackages', pkg.dog_id] });
    queryClient.invalidateQueries({ queryKey: ['schedulings'] });
    queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (weekdays.length === 0) {
        throw new Error('Selecione pelo menos um dia da semana.');
      }
      await savePackageRecurrence({
        package_id: pkg.id,
        interval_weeks: intervalWeeks,
        weekdays,
        time: time.trim() || null,
        start_date: startDate,
        effective_from: effectiveFrom,
        monthly_services_on: placement,
      });
    },
    onSuccess: () => {
      invalidateAll();
      openSnackbar('Agendamento automático salvo e ocorrências geradas!', 'success');
      onClose();
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const stopMutation = useMutation({
    mutationFn: async () => {
      await stopPackageRecurrence(pkg.id, effectiveFrom || today);
    },
    onSuccess: () => {
      invalidateAll();
      openSnackbar('Agendamento automático pausado.', 'neutral');
      onClose();
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    );
    if (formError) setFormError(null);
  };

  const preview = previewQuery.data;

  return (
    <StylishDialog
      open={open}
      onClose={onClose}
      className="max-w-[94%] w-full sm:max-w-[560px] p-5"
    >
      <div className="flex flex-col gap-4 max-h-[82vh] overflow-y-auto pr-1">
        <div>
          <h5 className="text-lg font-bold">Agendamento automático</h5>
          <p className="text-xs text-outline mt-0.5">
            <strong>{petName}</strong> · {pkg.model_name} (
            {pkg.cycle_type === 'monthly'
              ? `Mensal · até ${formatFullBrDate(pkg.cycle_end_date)}`
              : `Regular · ${pkg.visits_quota} vindas/ciclo`}
            )
          </p>
        </div>

        {/* Frequência */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-outline">Frequência</span>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { n: 1, label: 'Semanal' },
              { n: 2, label: 'Quinzenal' },
              { n: 3, label: 'A cada 3 sem.' },
              { n: 4, label: 'A cada 4 sem.' },
            ].map((opt) => {
              const active = intervalWeeks === opt.n;
              return (
                <button
                  key={opt.n}
                  type="button"
                  onClick={() => setIntervalWeeks(opt.n)}
                  className="py-2 px-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors"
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
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dias da semana */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-outline">Dias da semana</span>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAY_OPTIONS.map((w) => {
              const active = weekdays.includes(w.value);
              return (
                <button
                  key={w.value}
                  type="button"
                  title={w.label}
                  onClick={() => toggleWeekday(w.value)}
                  className="py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? 'var(--md-sys-color-primary)'
                      : 'var(--md-sys-color-surface-container-lowest)',
                    color: active
                      ? 'var(--md-sys-color-on-primary)'
                      : 'var(--md-sys-color-on-surface)',
                    borderColor: active
                      ? 'var(--md-sys-color-primary)'
                      : 'var(--md-sys-color-outline-variant)',
                  }}
                >
                  {w.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Datas e horário */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
          <DateField
            label="Começar em"
            value={startDate}
            onChange={(iso) => {
              setStartDate(iso);
              if (!existing) setEffectiveFrom(iso);
            }}
          />

          {existing && (
            <DateField
              label="Ajustar a partir de"
              value={effectiveFrom}
              onChange={setEffectiveFrom}
            />
          )}

          <TimeField
            label="Horário (opcional)"
            value={time}
            onChange={setTime}
            clearable
          />
        </div>

        {/* Opção opcional de serviços menos frequentes (ex.: tosa mensal) */}
        {hasLessFrequentServices && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-outline">
              Serviços menos frequentes (ex.: tosa mensal) — opcional
            </span>
            <SegmentedButtonSet>
              <div role="group" className="h-9 grid grid-flow-col auto-rows-auto">
                <SegmentedButton
                  label="Manual (não incluir)"
                  selected={placement === 'none'}
                  onPress={() => setPlacement('none')}
                  className="rounded-l-full"
                />
                <SegmentedButton
                  label="Na 1ª vinda"
                  selected={placement === 'first'}
                  onPress={() => setPlacement('first')}
                />
                <SegmentedButton
                  label="Na última vinda"
                  selected={placement === 'last'}
                  onPress={() => setPlacement('last')}
                  className="rounded-r-full"
                />
              </div>
            </SegmentedButtonSet>
            <span className="text-[11px] text-outline">
              No modo manual, você adiciona o serviço do pacote no dia em que o cliente preferir.
            </span>
          </div>
        )}

        {/* Prévia */}
        <div
          className="p-3 rounded-xl flex flex-col gap-2"
          style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
        >
          <span className="text-xs font-semibold">Prévia do ciclo</span>
          {previewQuery.isPending ? (
            <span className="text-xs text-outline">Calculando datas...</span>
          ) : !preview ? (
            <span className="text-xs text-outline">
              Selecione ao menos um dia da semana para ver as datas.
            </span>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {preview.dates_to_create.length === 0 ? (
                  <span className="text-xs text-outline">
                    Nenhuma nova data a criar com estas configurações.
                  </span>
                ) : (
                  preview.dates_to_create.map((d) => (
                    <span
                      key={d}
                      className="text-xs font-medium px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--md-sys-color-primary-container)',
                        color: 'var(--md-sys-color-on-primary-container)',
                      }}
                    >
                      {formatFullBrDate(d)}
                    </span>
                  ))
                )}
              </div>

              {preview.cycle_type === 'monthly' && (
                <span className="text-xs text-outline">
                  Total neste ciclo mensal:{' '}
                  <strong>{preview.resulting_visits_quota} vindas</strong> (ajustado
                  automaticamente conforme o calendário).
                </span>
              )}

              {preview.conflict_dates.length > 0 && (
                <span className="text-xs" style={{ color: 'var(--md-sys-color-error)' }}>
                  ⚠ Dias já ocupados (serão pulados):{' '}
                  {preview.conflict_dates.map(formatFullBrDate).join(', ')}
                </span>
              )}

              {preview.removed_dates.length > 0 && (
                <span className="text-xs text-outline">
                  Agendamentos futuros em aberto que serão substituídos (
                  {preview.removed_dates.length}):{' '}
                  {preview.removed_dates.map(formatFullBrDate).join(', ')}
                </span>
              )}
            </>
          )}
        </div>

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

        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
          {existing ? (
            <Button
              variant="text"
              color="error"
              isDisabled={stopMutation.isPending}
              onPress={() => stopMutation.mutate()}
            >
              {stopMutation.isPending ? 'Pausando...' : 'Pausar automático'}
            </Button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button variant="text" onPress={onClose}>
              Cancelar
            </Button>
            <Button
              variant="filled"
              isDisabled={saveMutation.isPending || weekdays.length === 0}
              onPress={() => saveMutation.mutate()}
            >
              <Icon className="[--md-icon-size:18px]">Event_Repeat</Icon>
              <span>{saveMutation.isPending ? 'Salvando...' : 'Salvar e gerar'}</span>
            </Button>
          </div>
        </div>
      </div>
    </StylishDialog>
  );
}

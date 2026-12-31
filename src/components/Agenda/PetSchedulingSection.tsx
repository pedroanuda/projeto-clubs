import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Button, Icon } from 'actify';
import IPet from '@/common/interfaces/IPet';
import { getSchedulingsByPet } from '@/common/services/schedulingService';
import StatusChip from './StatusChip';
import PaymentChip from './PaymentChip';
import NewSchedulingDialog from './NewSchedulingDialog';
import { addDays, formatFullBrDate, todayIso } from '@/utils/date';

const boxesStyle: React.CSSProperties = {
  backgroundColor: 'var(--md-sys-color-surface-container)',
  color: 'var(--md-sys-color-on-surface-container)',
};

interface PetSchedulingSectionProps {
  pet: IPet;
}

export default function PetSchedulingSection({ pet }: PetSchedulingSectionProps) {
  const navigate = useNavigate();
  const dogId = pet.id ?? '';
  const today = todayIso();
  const ninetyDaysAgo = addDays(today, -90);

  const [newOpen, setNewOpen] = React.useState(false);
  const [showAllHistory, setShowAllHistory] = React.useState(false);

  const schedulingsQuery = useQuery({
    queryKey: ['petSchedulings', dogId, 'pet-page'],
    queryFn: () => getSchedulingsByPet(dogId),
    enabled: Boolean(dogId),
  });

  const all = schedulingsQuery.data ?? [];

  const upcoming = React.useMemo(
    () =>
      all
        .filter((s) => s.date >= today && s.status === 'todate')
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5),
    [all, today]
  );

  const history = React.useMemo(
    () =>
      all
        .filter((s) => s.date < today || s.status !== 'todate')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [all, today]
  );

  const visibleHistory = showAllHistory ? history : history.slice(0, 8);

  const stats90d = React.useMemo(() => {
    let fulfilled = 0;
    let lost = 0;
    let cancelled = 0;
    for (const s of all) {
      if (s.date < ninetyDaysAgo) continue;
      if (s.status === 'fulfilled') fulfilled += 1;
      else if (s.status === 'lost') lost += 1;
      else if (s.status === 'cancelled') cancelled += 1;
    }
    return { fulfilled, lost, cancelled };
  }, [all, ninetyDaysAgo]);

  return (
    <div className="rounded-lg p-4 flex flex-col gap-4" style={boxesStyle}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h6 className="font-semibold text-lg">Agendamentos & Histórico</h6>
          <span className="text-xs text-outline">
            Últimos 90 dias: <strong>{stats90d.fulfilled}</strong> presenças ·{' '}
            <strong>{stats90d.lost}</strong> perdidos · <strong>{stats90d.cancelled}</strong>{' '}
            cancelados
          </span>
        </div>

        <Button variant="tonal" onPress={() => setNewOpen(true)}>
          <Icon className="[--md-icon-size:18px]">Add</Icon>
          <span>Agendar</span>
        </Button>
      </div>

      {schedulingsQuery.isPending ? (
        <p className="text-sm text-outline">Carregando agendamentos...</p>
      ) : all.length === 0 ? (
        <p className="text-sm text-outline">
          Nenhum agendamento registrado para {pet.name} ainda.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Próximos */}
          {upcoming.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-outline">
                Próximos ({upcoming.length})
              </span>
              <div className="flex flex-col gap-1.5">
                {upcoming.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      navigate({ pathname: `/agenda/view/${s.id}`, search: `?date=${s.date}` })
                    }
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl text-left cursor-pointer hover:opacity-85 transition-opacity flex-wrap"
                    style={{ backgroundColor: 'var(--md-sys-color-surface-container-lowest)' }}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-sm block">
                        {formatFullBrDate(s.date)}
                        {s.time ? ` às ${s.time}` : ''}
                      </span>
                      <span className="text-xs text-outline block truncate">
                        {s.services.length > 0
                          ? s.services.map((sv) => sv.name).join(', ')
                          : 'Sem serviços vinculados'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <PaymentChip scheduling={s} minimal />
                      <StatusChip status={s.status} compact />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Histórico */}
          {history.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-outline">
                Histórico ({history.length})
              </span>
              <div className="flex flex-col gap-1.5">
                {visibleHistory.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      navigate({ pathname: `/agenda/view/${s.id}`, search: `?date=${s.date}` })
                    }
                    className="flex items-start justify-between gap-2 p-2.5 rounded-xl text-left cursor-pointer hover:opacity-85 transition-opacity flex-wrap"
                    style={{ backgroundColor: 'var(--md-sys-color-surface-container-lowest)' }}
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-sm block">
                        {formatFullBrDate(s.date)}
                        {s.time ? ` · ${s.time}` : ''}
                      </span>
                      {s.status_reason && (
                        <span className="text-xs text-outline block mt-0.5">
                          Motivo: {s.status_reason}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <PaymentChip scheduling={s} minimal />
                      <StatusChip status={s.status} compact />
                    </div>
                  </button>
                ))}
              </div>
              {history.length > 8 && (
                <Button variant="text" onPress={() => setShowAllHistory((v) => !v)}>
                  {showAllHistory ? 'Mostrar menos' : `Ver todos (${history.length})`}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <NewSchedulingDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        initialDogId={dogId}
      />
    </div>
  );
}

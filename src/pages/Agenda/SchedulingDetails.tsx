import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Button, Icon, IconButton, MenuButton, MenuItem, TextField } from 'actify';
import {
  deleteScheduling,
  getScheduling,
  getSchedulingsByPet,
  setSchedulingStatus,
  updateSchedulingObservations,
  updateSchedulingServices,
} from '@/common/services/schedulingService';
import { getPetPackages } from '@/common/services/petPackageService';
import StatusChip from '@/components/Agenda/StatusChip';
import PaymentChip from '@/components/Agenda/PaymentChip';
import StatusReasonDialog from '@/components/Agenda/StatusReasonDialog';
import RescheduleDialog from '@/components/Agenda/RescheduleDialog';
import SchedulingServicesEditor, {
  EditableSchedulingService,
} from '@/components/Agenda/SchedulingServicesEditor';
import PaymentDialog from '@/components/Payments/PaymentDialog';
import PaymentReceiptDialog from '@/components/Payments/PaymentReceiptDialog';
import StylishDialog from '@/components/StylishDialog';
import { IPaymentItemInput } from '@/common/interfaces/IPayment';
import { formatDecimalInput } from '@/utils/currency';
import { addDays, formatFullBrDate, todayIso } from '@/utils/date';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

export default function SchedulingDetails() {
  const { id } = useParams();
  const numericId = id ? Number(id) : undefined;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [reasonDialogMode, setReasonDialogMode] = React.useState<'lost' | 'cancelled' | null>(
    null
  );
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = React.useState(false);
  const [paymentInitialItems, setPaymentInitialItems] = React.useState<IPaymentItemInput[]>([]);
  const [receiptPaymentId, setReceiptPaymentId] = React.useState<number | null>(null);

  const [editableServices, setEditableServices] = React.useState<EditableSchedulingService[]>([]);
  const [servicesDirty, setServicesDirty] = React.useState(false);
  const [observations, setObservations] = React.useState('');
  const [obsDirty, setObsDirty] = React.useState(false);

  const query = useQuery({
    queryKey: ['scheduling', numericId],
    queryFn: () => (numericId !== undefined ? getScheduling(numericId) : null),
    enabled: numericId !== undefined && Number.isFinite(numericId),
  });

  const data = query.data;

  const petPackagesQuery = useQuery({
    queryKey: ['petPackages', data?.dog_id],
    queryFn: () => (data?.dog_id ? getPetPackages(data.dog_id) : []),
    enabled: Boolean(data?.dog_id),
  });

  const upcomingQuery = useQuery({
    queryKey: ['petSchedulings', data?.dog_id, 'upcoming-panel'],
    queryFn: () =>
      data?.dog_id
        ? getSchedulingsByPet(data.dog_id, todayIso(), addDays(todayIso(), 90))
        : [],
    enabled: Boolean(data?.dog_id),
  });

  React.useEffect(() => {
    if (!data) return;
    setEditableServices(
      data.services.map((s) => ({
        service_id: s.service_id,
        name: s.name,
        icon: s.icon,
        price: s.price,
        priceText: formatDecimalInput(s.price),
        source: s.source,
        charged: s.charged,
      }))
    );
    setServicesDirty(false);
    setObservations(data.observations ?? '');
    setObsDirty(false);
  }, [data]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['schedulings'] });
    queryClient.invalidateQueries({ queryKey: ['scheduling'] });
    queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
    queryClient.invalidateQueries({ queryKey: ['petPackages'] });
    queryClient.invalidateQueries({ queryKey: ['pendingPayments'] });
  };

  const statusMutation = useMutation({
    mutationFn: async (params: {
      status: 'todate' | 'fulfilled' | 'lost' | 'cancelled';
      reason?: string;
    }) => {
      if (!numericId) return;
      await setSchedulingStatus(numericId, params.status, params.reason ?? null);
    },
    onSuccess: () => {
      invalidateAll();
      setReasonDialogMode(null);
      openSnackbar('Status atualizado!', 'success');
    },
    onError: (err: Error) => {
      openSnackbar(err.message || 'Erro ao alterar status.', 'error');
    },
  });

  const saveServicesMutation = useMutation({
    mutationFn: async () => {
      if (!numericId) return;
      await updateSchedulingServices(
        numericId,
        editableServices.map((s) => ({
          service_id: s.service_id,
          price: s.charged ? s.price : 0,
          source: s.source,
          charged: s.charged,
        }))
      );
    },
    onSuccess: () => {
      invalidateAll();
      setServicesDirty(false);
      openSnackbar('Serviços salvos!', 'success');
    },
    onError: (err: Error) => {
      openSnackbar(err.message || 'Erro ao salvar serviços.', 'error');
    },
  });

  const saveObsMutation = useMutation({
    mutationFn: async () => {
      if (!numericId) return;
      await updateSchedulingObservations(numericId, observations.trim() || null);
    },
    onSuccess: () => {
      invalidateAll();
      setObsDirty(false);
      openSnackbar('Observações salvas!', 'success');
    },
    onError: (err: Error) => {
      openSnackbar(err.message || 'Erro ao salvar observações.', 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!numericId) return;
      await deleteScheduling(numericId);
    },
    onSuccess: () => {
      invalidateAll();
      setDeleteDialogOpen(false);
      openSnackbar('Agendamento excluído.', 'success');
      navigate({ pathname: '/agenda', search: searchParams.toString() ? `?${searchParams}` : '' });
    },
    onError: (err: Error) => {
      setDeleteDialogOpen(false);
      openSnackbar(err.message || 'Erro ao excluir agendamento.', 'error');
    },
  });

  const activePackage = React.useMemo(
    () => (petPackagesQuery.data ?? []).find((p) => p.id === data?.package_id) ?? null,
    [petPackagesQuery.data, data?.package_id]
  );

  const packageQuotas = React.useMemo(() => {
    if (!activePackage || !data?.package_id) return [];
    const originallyPackageIds = new Set(
      data.status !== 'cancelled'
        ? data.services
            .filter((s) => s.source === 'package')
            .map((s) => s.service_id)
        : []
    );

    const map = new Map<number, { service_id: number; quota: number; usedByOthers: number }>();
    for (const q of activePackage.service_quotas ?? []) {
      const used = Number.isFinite(q.used) ? q.used : 0;
      map.set(q.service_id, {
        service_id: q.service_id,
        quota: q.quota,
        usedByOthers: Math.max(0, used - (originallyPackageIds.has(q.service_id) ? 1 : 0)),
      });
    }
    for (const s of activePackage.services ?? []) {
      if (!map.has(s.service_id)) {
        map.set(s.service_id, {
          service_id: s.service_id,
          quota: s.frequency === 'weekly' ? s.amount * 4 : s.amount,
          usedByOthers: 0,
        });
      }
    }
    return Array.from(map.values());
  }, [activePackage, data]);

  const otherUpcoming = React.useMemo(
    () =>
      (upcomingQuery.data ?? [])
        .filter((s) => s.id !== data?.id && s.status !== 'cancelled')
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5),
    [upcomingQuery.data, data?.id]
  );

  if (query.isPending) {
    return (
      <div className="p-6 text-sm text-outline text-center">Carregando agendamento...</div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-sm text-outline text-center">Agendamento não encontrado.</div>
    );
  }

  const isPaid = Boolean(data.payment);
  const canDelete =
    !isPaid && (data.status === 'todate' || data.status === 'cancelled');

  const openPaymentFor = (items: IPaymentItemInput[]) => {
    setPaymentInitialItems(items);
    setPaymentDialogOpen(true);
  };

  return (
    <div className="p-4 flex flex-col gap-4 max-w-2xl">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <IconButton
            aria-label="Voltar"
            onPress={() =>
              navigate({
                pathname: '/agenda',
                search: searchParams.toString() ? `?${searchParams}` : '',
              })
            }
          >
            <Icon>Arrow_Back</Icon>
          </IconButton>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => navigate(`/dogdetails/${data.dog_id}`)}
              className="text-xl font-bold truncate hover:underline cursor-pointer text-left block"
            >
              {data.dog_name}
            </button>
            <span className="text-xs text-outline block">
              {data.breed_name}
              {data.owner_name ? ` · Dono: ${data.owner_name}` : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center shrink-0">
          <MenuButton
            label={
              <IconButton aria-label="Mais opções do agendamento">
                <Icon>More_Vert</Icon>
              </IconButton>
            }
          >
            <MenuItem id="reschedule" onAction={() => setRescheduleOpen(true)}>
              <span className="inline-flex items-center gap-2">
                <Icon className="[--md-icon-size:18px]">Edit_Calendar</Icon>
                <span>Remarcar</span>
              </span>
            </MenuItem>
            {data.status === 'todate' && Boolean(data.package_id) && (
              <MenuItem id="lost" onAction={() => setReasonDialogMode('lost')}>
                <span className="inline-flex items-center gap-2">
                  <Icon className="[--md-icon-size:18px]">Event_Busy</Icon>
                  <span>Marcar como perdido / gasto</span>
                </span>
              </MenuItem>
            )}
            {data.status === 'todate' && (
              <MenuItem id="cancel" onAction={() => setReasonDialogMode('cancelled')}>
                <span className="inline-flex items-center gap-2">
                  <Icon className="[--md-icon-size:18px]">Cancel</Icon>
                  <span>Cancelar agendamento</span>
                </span>
              </MenuItem>
            )}
            {data.status === 'fulfilled' && (
              <MenuItem
                id="undo-present"
                onAction={() => statusMutation.mutate({ status: 'todate' })}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="[--md-icon-size:18px]">Undo</Icon>
                  <span>Desfazer presença</span>
                </span>
              </MenuItem>
            )}
            {(data.status === 'lost' || data.status === 'cancelled') && (
              <MenuItem
                id="reopen"
                onAction={() => statusMutation.mutate({ status: 'todate' })}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="[--md-icon-size:18px]">Restore</Icon>
                  <span>Reabrir agendamento</span>
                </span>
              </MenuItem>
            )}
            {canDelete && (
              <MenuItem id="delete" onAction={() => setDeleteDialogOpen(true)}>
                <span
                  className="inline-flex items-center gap-2"
                  style={{ color: 'var(--md-sys-color-error)' }}
                >
                  <Icon className="[--md-icon-size:18px]">Delete</Icon>
                  <span>Excluir agendamento</span>
                </span>
              </MenuItem>
            )}
          </MenuButton>
        </div>
      </div>

      {/* Resumo data / pacote / status */}
      <div
        className="p-4 rounded-xl flex flex-col gap-3"
        style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Icon className="[--md-icon-size:20px] text-primary">Event</Icon>
            <span className="font-semibold text-base">
              {formatFullBrDate(data.date)}
              {data.time ? ` às ${data.time}` : ''}
            </span>
          </div>
          <StatusChip status={data.status} />
        </div>

        {data.package_name && (
          <div className="flex items-center gap-2 text-xs text-outline flex-wrap">
            <Icon className="[--md-icon-size:16px]">inventory_2</Icon>
            <span>
              Vinculado ao pacote <strong>{data.package_name}</strong>
              {data.visit_index && data.visits_quota
                ? ` · Vinda ${data.visit_index} de ${data.visits_quota}`
                : ''}
            </span>
          </div>
        )}

        {data.status_reason && (
          <div
            className="p-2.5 rounded-lg text-xs"
            style={{
              backgroundColor: 'var(--md-sys-color-surface-container-high)',
              color: 'var(--md-sys-color-on-surface)',
            }}
          >
            <strong>Justificativa:</strong> {data.status_reason}
          </div>
        )}

        {/* Ação primária única */}
        {data.status === 'todate' && (
          <div className="flex items-center pt-1">
            <Button
              variant="filled"
              isDisabled={statusMutation.isPending}
              onPress={() => statusMutation.mutate({ status: 'fulfilled' })}
            >
              <Icon className="[--md-icon-size:18px]">Check_Circle</Icon>
              <span>Marcar presente</span>
            </Button>
          </div>
        )}
      </div>

      {/* Pagamento */}
      <div
        className="p-4 rounded-xl flex items-center justify-between gap-2 flex-wrap"
        style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-sm">Pagamento</span>
          <PaymentChip
            scheduling={data}
            onClick={
              data.payment?.id ? () => setReceiptPaymentId(data.payment!.id) : undefined
            }
          />
        </div>

        {data.payment?.id ? (
          <Button
            variant="text"
            onPress={() => setReceiptPaymentId(data.payment!.id)}
          >
            <Icon className="[--md-icon-size:18px]">Receipt_Long</Icon>
            <span>Ver recibo</span>
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            {data.payment_status === 'pending' && data.status !== 'cancelled' ? (
              <Button
                variant="tonal"
                onPress={() =>
                  openPaymentFor([{ item_type: 'scheduling', scheduling_id: data.id }])
                }
              >
                <Icon className="[--md-icon-size:18px]">Payments</Icon>
                <span>Registrar pagamento</span>
              </Button>
            ) : (
              data.package_id &&
              data.package_payment_status === 'pending' && (
                <Button
                  variant="text"
                  onPress={() =>
                    openPaymentFor([{ item_type: 'package', package_id: data.package_id! }])
                  }
                >
                  Pagar pacote
                </Button>
              )
            )}
          </div>
        )}
      </div>

      {/* Serviços */}
      <div
        className="p-4 rounded-xl flex flex-col gap-3"
        style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
      >
        {isPaid && (
          <p className="text-xs text-outline">
            Serviços bloqueados pois este agendamento já está pago. Desfaça o pagamento para
            editar.
          </p>
        )}

        <SchedulingServicesEditor
          items={editableServices}
          onChange={(next) => {
            setEditableServices(next);
            setServicesDirty(true);
          }}
          packageQuotas={packageQuotas}
          disabled={isPaid}
        />

        {servicesDirty && !isPaid && (
          <div className="flex justify-end">
            <Button
              variant="filled"
              isDisabled={saveServicesMutation.isPending}
              onPress={() => saveServicesMutation.mutate()}
            >
              <Icon className="[--md-icon-size:18px]">Save</Icon>
              <span>
                {saveServicesMutation.isPending ? 'Salvando...' : 'Salvar serviços'}
              </span>
            </Button>
          </div>
        )}
      </div>

      {/* Observações */}
      <div
        className="p-4 rounded-xl flex flex-col gap-2.5"
        style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
      >
        <TextField
          label="Observações do atendimento"
          variant="outlined"
          type="textarea"
          value={observations}
          onChange={(val) => {
            setObservations(val);
            setObsDirty(true);
          }}
          placeholder="Anotações sobre este dia..."
        />
        {obsDirty && (
          <div className="flex justify-end">
            <Button
              variant="tonal"
              isDisabled={saveObsMutation.isPending}
              onPress={() => saveObsMutation.mutate()}
            >
              {saveObsMutation.isPending ? 'Salvando...' : 'Salvar observação'}
            </Button>
          </div>
        )}
      </div>

      {/* Próximos agendamentos deste pet */}
      {otherUpcoming.length > 0 && (
        <div
          className="p-4 rounded-xl flex flex-col gap-2"
          style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
        >
          <span className="font-semibold text-sm">
            Outros agendamentos futuros de {data.dog_name}
          </span>
          <div className="flex flex-col gap-1.5">
            {otherUpcoming.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  navigate({
                    pathname: `/agenda/view/${item.id}`,
                    search: `?date=${item.date}`,
                  })
                }
                className="flex items-center justify-between gap-2 p-2 rounded-lg text-xs cursor-pointer hover:opacity-85 transition-opacity text-left"
                style={{ backgroundColor: 'var(--md-sys-color-surface-container-lowest)' }}
              >
                <span className="font-medium">
                  {formatFullBrDate(item.date)}
                  {item.time ? ` às ${item.time}` : ''}
                </span>
                <StatusChip status={item.status} compact />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Diálogos */}
      <StatusReasonDialog
        open={reasonDialogMode !== null}
        mode={reasonDialogMode ?? 'lost'}
        petName={data.dog_name}
        isSubmitting={statusMutation.isPending}
        onClose={() => setReasonDialogMode(null)}
        onConfirm={(reason) => {
          if (!reasonDialogMode) return;
          statusMutation.mutate({ status: reasonDialogMode, reason });
        }}
      />

      <RescheduleDialog
        open={rescheduleOpen}
        scheduling={data}
        onClose={() => setRescheduleOpen(false)}
        onRescheduled={(newDate) => {
          navigate(
            { pathname: `/agenda/view/${data.id}`, search: `?date=${newDate}` },
            { replace: true }
          );
        }}
      />

      <PaymentDialog
        open={paymentDialogOpen}
        onClose={() => setPaymentDialogOpen(false)}
        ownerId={data.owner_id ?? null}
        ownerName={data.owner_name ?? null}
        dogId={data.owner_id ? null : data.dog_id}
        initialItems={paymentInitialItems}
      />

      <PaymentReceiptDialog
        open={receiptPaymentId !== null}
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />

      <StylishDialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <h6 className="text-lg font-bold text-error">Excluir agendamento?</h6>
        <p className="mt-2 text-sm">
          O agendamento de <strong>{data.dog_name}</strong> em{' '}
          <strong>{formatFullBrDate(data.date)}</strong> será removido permanentemente.
        </p>
        <div className="flex items-center justify-end gap-2 mt-4">
          <Button variant="text" onPress={() => setDeleteDialogOpen(false)}>
            Cancelar
          </Button>
          <Button
            variant="filled"
            color="error"
            isDisabled={deleteMutation.isPending}
            onPress={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? 'Excluindo...' : 'Excluir'}
          </Button>
        </div>
      </StylishDialog>
    </div>
  );
}

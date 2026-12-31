import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Button, Icon, IconButton, MenuButton, MenuItem } from 'actify';
import IPet from '@/common/interfaces/IPet';
import { IPaymentItemInput } from '@/common/interfaces/IPayment';
import {
  completePetPackage,
  countPackageFutureOpen,
  deletePetPackage,
  getPetPackages,
} from '@/common/services/petPackageService';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { formatBRL, formatCycleUnit, formatFrequencyUnit } from '@/utils/currency';
import {
  addDays,
  formatFullBrDate,
  formatWeekdaysSummary,
  todayIso,
} from '@/utils/date';
import { getPaymentTypeLabel } from '@/utils/scheduling';
import { useSnackbar } from '@/common/contexts/SnackbarContext';
import StylishDialog from '@/components/StylishDialog';
import PetPackageDialog, { PetPackageDialogMode } from './PetPackageDialog';
import RecurrenceDialog from '@/components/Agenda/RecurrenceDialog';
import RenewPackageDialog from '@/components/Agenda/RenewPackageDialog';
import NewSchedulingDialog from '@/components/Agenda/NewSchedulingDialog';
import PaymentDialog from '@/components/Payments/PaymentDialog';
import PaymentReceiptDialog from '@/components/Payments/PaymentReceiptDialog';

const boxesStyle: React.CSSProperties = {
  backgroundColor: 'var(--md-sys-color-surface-container)',
  color: 'var(--md-sys-color-on-surface-container)',
};

interface PetPackageSectionProps {
  pet: IPet;
}

export default function PetPackageSection({ pet }: PetPackageSectionProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogMode, setDialogMode] = React.useState<PetPackageDialogMode>('assign');
  const [useLegacyPrice, setUseLegacyPrice] = React.useState(false);
  const [openCompleteDialog, setOpenCompleteDialog] = React.useState(false);
  const [openDeleteDialog, setOpenDeleteDialog] = React.useState(false);
  const [recurrenceDialogOpen, setRecurrenceDialogOpen] = React.useState(false);
  const [renewDialogOpen, setRenewDialogOpen] = React.useState(false);
  const [quickScheduleOpen, setQuickScheduleOpen] = React.useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = React.useState(false);
  const [paymentInitialItems, setPaymentInitialItems] = React.useState<IPaymentItemInput[]>([]);
  const [receiptPaymentId, setReceiptPaymentId] = React.useState<number | null>(null);

  const openPackageDialog = (mode: PetPackageDialogMode, legacyPrice = false) => {
    setUseLegacyPrice(legacyPrice);
    setDialogMode(mode);
    setDialogOpen(true);
  };

  const dogId = pet.id ?? '';
  const primaryOwner = pet.owners?.[0] ?? null;
  const today = todayIso();

  const packagesQuery = useQuery({
    queryKey: ['petPackages', dogId],
    queryFn: () => getPetPackages(dogId),
    enabled: Boolean(dogId),
  });

  const packages = packagesQuery.data ?? [];
  const activePackage = React.useMemo(
    () => packages.find((p) => p.status === 'in-progress') ?? null,
    [packages]
  );
  const completedPackages = React.useMemo(
    () => packages.filter((p) => p.status === 'completed'),
    [packages]
  );

  const futureOpenQuery = useQuery({
    queryKey: ['packageFutureOpen', activePackage?.id, today],
    queryFn: () =>
      activePackage ? countPackageFutureOpen(activePackage.id, today) : 0,
    enabled: openCompleteDialog && Boolean(activePackage),
  });

  const invalidatePackageQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['petPackages', dogId] });
    queryClient.invalidateQueries({ queryKey: ['packageModelPets'] });
    queryClient.invalidateQueries({ queryKey: ['packageModels'] });
    queryClient.invalidateQueries({ queryKey: ['schedulings'] });
    queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
    queryClient.invalidateQueries({ queryKey: ['pendingPayments'] });
  };

  const completeMutation = useMutation({
    mutationFn: async () => {
      if (!activePackage) return;
      await completePetPackage(activePackage.id, today);
    },
    onSuccess: () => {
      invalidatePackageQueries();
      setOpenCompleteDialog(false);
      openSnackbar('Ciclo do pacote concluído e salvo no histórico.', 'success');
    },
    onError: (err: Error) => {
      setOpenCompleteDialog(false);
      openSnackbar(err.message || 'Não foi possível concluir o pacote.', 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!activePackage) return;
      await deletePetPackage(activePackage.id);
    },
    onSuccess: () => {
      invalidatePackageQueries();
      setOpenDeleteDialog(false);
      openSnackbar('Vínculo de pacote removido.', 'success');
    },
    onError: (err: Error) => {
      setOpenDeleteDialog(false);
      const message = err.message.replace(/^Error deleting entity by id:\s*/i, '');
      openSnackbar(message || 'Não foi possível remover o vínculo.', 'error');
    },
  });

  const hasLegacyPrice =
    !activePackage &&
    completedPackages.length === 0 &&
    pet.default_pack_price != null &&
    pet.default_pack_price > 0;

  const isCustomPrice =
    activePackage !== null &&
    Math.abs(activePackage.price - activePackage.model_base_price) >= 0.01;

  const shouldHighlightRenew = React.useMemo(() => {
    if (!activePackage) return false;
    if (activePackage.cycle_type === 'visits') {
      return activePackage.usage.consumed >= activePackage.usage.visits_quota;
    }
    if (activePackage.cycle_end_date) {
      return activePackage.cycle_end_date <= addDays(today, 7);
    }
    return false;
  }, [activePackage, today]);

  const isPackagePaymentOverdue = React.useMemo(() => {
    if (!activePackage || activePackage.payment) return false;
    if (activePackage.usage.consumed > 0) return true;
    if (activePackage.cycle_end_date && activePackage.cycle_end_date < today) return true;
    return false;
  }, [activePackage, today]);

  const openPaymentForPackage = (packageId: number) => {
    setPaymentInitialItems([{ item_type: 'package', package_id: packageId }]);
    setPaymentDialogOpen(true);
  };

  return (
    <div className="rounded-lg p-4 flex flex-col gap-4" style={boxesStyle}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h6 className="font-semibold text-lg">Pacote & Ciclo</h6>

        {!activePackage && !packagesQuery.isPending && (
          <Button variant="tonal" onPress={() => openPackageDialog('assign')}>
            <Icon className="[--md-icon-size:18px]">Add</Icon>
            <span>Vincular pacote</span>
          </Button>
        )}
      </div>

      {packagesQuery.isPending ? (
        <p className="text-sm text-outline">Carregando informações do pacote...</p>
      ) : packagesQuery.isError ? (
        <div className="flex items-center justify-between gap-2 text-sm text-error">
          <span>Não foi possível carregar os pacotes deste pet.</span>
          <Button variant="text" onPress={() => packagesQuery.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : activePackage ? (
        <div
          className="p-4 rounded-xl flex flex-col gap-3.5"
          style={{ backgroundColor: 'var(--md-sys-color-surface-container-lowest)' }}
        >
          {/* Cabeçalho do pacote ativo */}
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => navigate(`/catalog/packages/view/${activePackage.model_id}`)}
                  className="inline-flex items-center gap-1 text-base font-bold hover:underline cursor-pointer text-left"
                  title="Ver modelo de pacote no catálogo"
                >
                  <span>{activePackage.model_name}</span>
                  <Icon className="[--md-icon-size:16px] opacity-70">Open_In_New</Icon>
                </button>
                {activePackage.model_status === 'archived' && (
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--md-sys-color-surface-variant)',
                      color: 'var(--md-sys-color-on-surface-variant)',
                    }}
                  >
                    Modelo arquivado
                  </span>
                )}
              </div>

              <span className="text-xs text-outline block mt-0.5">
                {activePackage.cycle_type === 'visits'
                  ? `Regular · ${activePackage.visits_quota} vindas`
                  : 'Mensal'}
                {activePackage.start_date
                  ? ` · Início ${activePackage.start_date.toLocaleDateString()}`
                  : ''}
                {activePackage.cycle_end_date
                  ? ` · Fim ${formatFullBrDate(activePackage.cycle_end_date)}`
                  : ''}
              </span>
            </div>

            <div className="flex items-start gap-2">
              <div className="text-left sm:text-right">
                <p
                  className="text-xl font-bold leading-tight"
                  style={{ color: 'var(--md-sys-color-primary)' }}
                >
                  {formatBRL(activePackage.price)}
                  <span className="text-xs font-normal opacity-80">
                    /{formatCycleUnit(activePackage.cycle_type)}
                  </span>
                </p>
                {isCustomPrice && (
                  <span className="text-[11px] text-outline block">
                    Padrão: {formatBRL(activePackage.model_base_price)}
                  </span>
                )}
              </div>

              <MenuButton
                label={
                  <IconButton aria-label="Opções do pacote">
                    <Icon>More_Vert</Icon>
                  </IconButton>
                }
              >
                <MenuItem id="recurrence" onAction={() => setRecurrenceDialogOpen(true)}>
                  <span className="inline-flex items-center gap-2">
                    <Icon className="[--md-icon-size:18px]">Event_Repeat</Icon>
                    <span>
                      {activePackage.recurrence
                        ? 'Ajustar agendamento automático'
                        : 'Configurar agendamento automático'}
                    </span>
                  </span>
                </MenuItem>
                <MenuItem id="renew" onAction={() => setRenewDialogOpen(true)}>
                  <span className="inline-flex items-center gap-2">
                    <Icon className="[--md-icon-size:18px]">Autorenew</Icon>
                    <span>Renovar ciclo</span>
                  </span>
                </MenuItem>
                <MenuItem id="edit-price" onAction={() => openPackageDialog('edit-price')}>
                  <span className="inline-flex items-center gap-2">
                    <Icon className="[--md-icon-size:18px]">Edit</Icon>
                    <span>Editar valor</span>
                  </span>
                </MenuItem>
                <MenuItem id="switch" onAction={() => openPackageDialog('switch')}>
                  <span className="inline-flex items-center gap-2">
                    <Icon className="[--md-icon-size:18px]">Swap_Horiz</Icon>
                    <span>Trocar pacote</span>
                  </span>
                </MenuItem>
                <MenuItem id="complete" onAction={() => setOpenCompleteDialog(true)}>
                  <span className="inline-flex items-center gap-2">
                    <Icon className="[--md-icon-size:18px]">Task_Alt</Icon>
                    <span>Concluir ciclo</span>
                  </span>
                </MenuItem>
                <MenuItem id="remove" onAction={() => setOpenDeleteDialog(true)}>
                  <span
                    className="inline-flex items-center gap-2"
                    style={{ color: 'var(--md-sys-color-error)' }}
                  >
                    <Icon className="[--md-icon-size:18px]">Link_Off</Icon>
                    <span>Remover vínculo</span>
                  </span>
                </MenuItem>
              </MenuButton>
            </div>
          </div>

          {/* Serviços do modelo */}
          {activePackage.services.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activePackage.services.map((item) => (
                <span
                  key={item.service_id}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium"
                  style={{
                    backgroundColor: 'var(--md-sys-color-surface-container)',
                    color: 'var(--md-sys-color-on-surface-variant)',
                  }}
                >
                  <Icon className="[--md-icon-size:14px]">
                    {item.icon || DEFAULT_SERVICE_ICON}
                  </Icon>
                  <span>
                    {item.amount}× {item.name ?? `#${item.service_id}`}/
                    {formatFrequencyUnit(item.frequency)}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Resumo do ciclo + espaço preparado para consumo */}
          <div
            className="p-3 rounded-xl flex flex-col gap-2"
            style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-sm">
                  Ciclo: {activePackage.usage.booked}/{activePackage.usage.visits_quota} vindas
                  agendadas
                </span>
                <span className="text-outline">
                  · {activePackage.usage.consumed} realizada(s)
                </span>
              </div>

              {activePackage.usage.to_schedule > 0 && (
                <Button variant="text" onPress={() => setQuickScheduleOpen(true)}>
                  <Icon className="[--md-icon-size:16px]">Add</Icon>
                  <span>{activePackage.usage.to_schedule} a agendar</span>
                </Button>
              )}
            </div>

            {/* Pagamento do ciclo */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-outline-variant/40">
              {activePackage.payment ? (
                <>
                  <div className="flex items-center gap-2 text-xs min-w-0">
                    <Icon
                      className="[--md-icon-size:18px] shrink-0"
                      style={{ color: 'var(--md-sys-color-primary)' }}
                    >
                      Check_Circle
                    </Icon>
                    <span className="truncate">
                      <strong>Pago</strong> em {formatFullBrDate(activePackage.payment.date)} (
                      {getPaymentTypeLabel(activePackage.payment.type)})
                      {activePackage.payment.items_count > 1
                        ? ` · ${activePackage.payment.items_count} itens`
                        : ''}
                    </span>
                  </div>
                  <Button
                    variant="text"
                    onPress={() => setReceiptPaymentId(activePackage.payment!.id)}
                  >
                    Ver recibo
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs min-w-0">
                    <Icon
                      className="[--md-icon-size:18px] shrink-0"
                      style={{
                        color: isPackagePaymentOverdue
                          ? 'var(--md-sys-color-error)'
                          : 'var(--md-sys-color-on-surface-variant)',
                      }}
                    >
                      {isPackagePaymentOverdue ? 'Warning' : 'Payments'}
                    </Icon>
                    <span
                      className="font-medium"
                      style={{
                        color: isPackagePaymentOverdue
                          ? 'var(--md-sys-color-error)'
                          : 'var(--md-sys-color-on-surface)',
                      }}
                    >
                      {isPackagePaymentOverdue
                        ? 'Pagamento do ciclo em atraso'
                        : 'Pagamento do ciclo pendente'}
                    </span>
                  </div>
                  <Button
                    variant="text"
                    onPress={() => openPaymentForPackage(activePackage.id)}
                  >
                    Registrar pagamento
                  </Button>
                </>
              )}
            </div>

            {/* Agendamento automático (só exibe linha dedicada quando configurado) */}
            {activePackage.recurrence && (
              <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-outline-variant/40">
                <button
                  type="button"
                  onClick={() => setRecurrenceDialogOpen(true)}
                  className="flex items-center gap-2 text-xs min-w-0 cursor-pointer hover:underline text-left"
                >
                  <Icon className="[--md-icon-size:18px] shrink-0 text-primary">
                    Event_Repeat
                  </Icon>
                  <span className="truncate">
                    <strong>Automático:</strong>{' '}
                    {activePackage.recurrence.interval_weeks === 1
                      ? 'Semanal'
                      : activePackage.recurrence.interval_weeks === 2
                        ? 'Quinzenal'
                        : `A cada ${activePackage.recurrence.interval_weeks} sem.`}{' '}
                    · {formatWeekdaysSummary(activePackage.recurrence.weekdays)}
                    {activePackage.recurrence.time
                      ? ` · ${activePackage.recurrence.time}`
                      : ''}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Ação primária contextual: só aparece quando o ciclo está pronto para renovar */}
          {shouldHighlightRenew && (
            <div className="flex items-center justify-end">
              <Button variant="filled" onPress={() => setRenewDialogOpen(true)}>
                <Icon className="[--md-icon-size:18px]">Autorenew</Icon>
                <span>Renovar ciclo</span>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {hasLegacyPrice ? (
            <div
              className="p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--md-sys-color-secondary-container)',
                color: 'var(--md-sys-color-on-secondary-container)',
              }}
            >
              <div className="flex items-start gap-2.5">
                <Icon className="[--md-icon-size:1.2rem] shrink-0 mt-0.5">Info</Icon>
                <div className="text-sm">
                  <p className="font-medium">
                    Valor de pacote anterior registrado:{' '}
                    <strong>{formatBRL(pet.default_pack_price!)}/ciclo</strong>
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    Vincule este pet a um modelo de pacote do catálogo para acompanhar os
                    serviços incluídos e o histórico de ciclos.
                  </p>
                </div>
              </div>
              <Button variant="filled" onPress={() => openPackageDialog('assign', true)}>
                Vincular a um modelo
              </Button>
            </div>
          ) : (
            <p className="text-sm text-outline">Nenhum pacote ativo vinculado a este pet.</p>
          )}
        </div>
      )}

      {completedPackages.length > 0 && (
        <div className="flex flex-col gap-2 pt-2 border-t border-outline-variant/50">
          <span className="text-xs font-semibold uppercase tracking-wide text-outline">
            Histórico de pacotes ({completedPackages.length})
          </span>
          <div className="flex flex-col gap-2">
            {completedPackages.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl flex-wrap"
                style={{ backgroundColor: 'var(--md-sys-color-surface-container-lowest)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => navigate(`/catalog/packages/view/${item.model_id}`)}
                      className="text-sm font-semibold hover:underline cursor-pointer"
                    >
                      {item.model_name}
                    </button>
                    {item.payment ? (
                      <button
                        type="button"
                        onClick={() => setReceiptPaymentId(item.payment!.id)}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--md-sys-color-primary)' }}
                      >
                        Pago
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openPaymentForPackage(item.id)}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--md-sys-color-error)' }}
                      >
                        Pagamento pendente
                      </button>
                    )}
                  </div>
                  <span className="text-xs text-outline block mt-0.5">
                    {item.start_date ? item.start_date.toLocaleDateString() : '—'}
                    {' → '}
                    {item.end_date ? item.end_date.toLocaleDateString() : '—'}
                    {` · ${item.usage.consumed}/${item.usage.visits_quota} vindas`}
                  </span>
                </div>

                <span className="text-sm font-semibold shrink-0">
                  {formatBRL(item.price)}
                  <span className="text-xs font-normal opacity-75">
                    /{formatCycleUnit(item.cycle_type)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <PetPackageDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        mode={dialogMode}
        dogId={dogId}
        dogName={pet.name}
        activePackage={activePackage}
        initialLegacyPrice={useLegacyPrice ? pet.default_pack_price : null}
      />

      {activePackage && (
        <>
          <RecurrenceDialog
            open={recurrenceDialogOpen}
            onClose={() => setRecurrenceDialogOpen(false)}
            petName={pet.name}
            pkg={activePackage}
          />
          <RenewPackageDialog
            open={renewDialogOpen}
            onClose={() => setRenewDialogOpen(false)}
            petName={pet.name}
            pkg={activePackage}
            onRenewed={(newPackageId, openPayment) => {
              if (openPayment) {
                openPaymentForPackage(newPackageId);
              }
            }}
          />
        </>
      )}

      <NewSchedulingDialog
        open={quickScheduleOpen}
        onClose={() => setQuickScheduleOpen(false)}
        initialDogId={dogId}
      />

      <PaymentDialog
        open={paymentDialogOpen}
        onClose={() => setPaymentDialogOpen(false)}
        ownerId={primaryOwner?.id ?? null}
        ownerName={primaryOwner?.name ?? null}
        dogId={primaryOwner ? null : dogId}
        initialItems={paymentInitialItems}
      />

      <PaymentReceiptDialog
        open={receiptPaymentId !== null}
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />

      {/* Confirm Complete Cycle */}
      <StylishDialog open={openCompleteDialog} onClose={() => setOpenCompleteDialog(false)}>
        <h6 className="text-lg font-bold">Concluir ciclo atual?</h6>
        <p className="mt-2 text-sm">
          O pacote <strong>{activePackage?.model_name}</strong> de {pet.name} será marcado como
          concluído e ficará registrado no histórico do pet.
        </p>
        {(futureOpenQuery.data ?? 0) > 0 && (
          <p
            className="mt-2 text-xs font-medium px-3 py-2 rounded-lg"
            style={{
              backgroundColor: 'var(--md-sys-color-error-container)',
              color: 'var(--md-sys-color-on-error-container)',
            }}
          >
            ⚠ {futureOpenQuery.data} agendamento(s) futuro(s) em aberto deste ciclo serão
            removidos. Agendamentos passados, realizados, perdidos ou pagos serão preservados.
          </p>
        )}
        <div className="flex items-center justify-end mt-4 gap-2">
          <Button variant="text" onPress={() => setOpenCompleteDialog(false)}>
            Cancelar
          </Button>
          <Button
            variant="filled"
            isDisabled={completeMutation.isPending}
            onPress={() => completeMutation.mutate()}
          >
            {completeMutation.isPending ? 'Concluindo...' : 'Concluir'}
          </Button>
        </div>
      </StylishDialog>

      {/* Confirm Remove Link */}
      <StylishDialog open={openDeleteDialog} onClose={() => setOpenDeleteDialog(false)}>
        <h6 className="text-lg font-bold text-error">Remover vínculo do pacote?</h6>
        <p className="mt-2 text-sm">
          O vínculo com <strong>{activePackage?.model_name}</strong> será removido sem ficar no
          histórico. Use esta opção caso tenha vinculado por engano.
        </p>
        <div className="flex items-center justify-end mt-4 gap-2">
          <Button variant="text" onPress={() => setOpenDeleteDialog(false)}>
            Cancelar
          </Button>
          <Button
            variant="filled"
            color="error"
            isDisabled={deleteMutation.isPending}
            onPress={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? 'Removendo...' : 'Remover'}
          </Button>
        </div>
      </StylishDialog>
    </div>
  );
}

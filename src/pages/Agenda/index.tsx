import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, ChipGroup, ChipItem, Divider, Icon } from 'actify';
import { Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import IScheduling from '@/common/interfaces/IScheduling';
import { IPaymentItemInput } from '@/common/interfaces/IPayment';
import {
  getSchedulingsByDate,
  getSchedulingsSummaryByRange,
  setSchedulingStatus,
  setSchedulingStatusBulk,
} from '@/common/services/schedulingService';
import DateNavigator from '@/components/Agenda/DateNavigator';
import OwnerGroup from '@/components/Agenda/OwnerGroup';
import NewSchedulingDialog from '@/components/Agenda/NewSchedulingDialog';
import PaymentDialog from '@/components/Payments/PaymentDialog';
import PaymentReceiptDialog from '@/components/Payments/PaymentReceiptDialog';
import EmptyState from '@/components/EmptyState';
import { addDays, startOfWeekIso, todayIso } from '@/utils/date';
import { groupSchedulingsByOwner, OwnerSchedulingGroup } from '@/utils/scheduling';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

type AgendaFilter = 'all' | 'waiting' | 'fulfilled' | 'missed' | 'pending_payment';

export default function Agenda() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { id: selectedId } = useParams();
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const selectedDate = searchParams.get('date') || todayIso();
  const filter = (searchParams.get('filter') as AgendaFilter) || 'all';
  const isDetailOpen = location.pathname.includes('/agenda/view/');

  const [newDialogOpen, setNewDialogOpen] = React.useState(false);
  const [paymentDialogState, setPaymentDialogState] = React.useState<{
    open: boolean;
    ownerId?: string | null;
    ownerName?: string | null;
    dogId?: string | null;
    initialItems: IPaymentItemInput[];
  }>({ open: false, initialItems: [] });
  const [receiptPaymentId, setReceiptPaymentId] = React.useState<number | null>(null);

  const weekStart = startOfWeekIso(selectedDate);
  const weekEnd = addDays(weekStart, 6);

  const schedulingsQuery = useQuery({
    queryKey: ['schedulings', selectedDate],
    queryFn: () => getSchedulingsByDate(selectedDate),
  });

  const summaryQuery = useQuery({
    queryKey: ['schedulingSummary', weekStart, weekEnd],
    queryFn: () => getSchedulingsSummaryByRange(weekStart, weekEnd),
  });

  const allItems = schedulingsQuery.data ?? [];

  const counts = React.useMemo(() => {
    let waiting = 0;
    let fulfilled = 0;
    let missed = 0;
    let pendingPayment = 0;

    for (const s of allItems) {
      if (s.status === 'todate') waiting += 1;
      else if (s.status === 'fulfilled') fulfilled += 1;
      else missed += 1;

      if (
        s.status !== 'cancelled' &&
        (s.payment_status === 'pending' || s.package_payment_status === 'pending')
      ) {
        pendingPayment += 1;
      }
    }

    return { total: allItems.length, waiting, fulfilled, missed, pendingPayment };
  }, [allItems]);

  const filteredItems = React.useMemo(() => {
    switch (filter) {
      case 'waiting':
        return allItems.filter((s) => s.status === 'todate');
      case 'fulfilled':
        return allItems.filter((s) => s.status === 'fulfilled');
      case 'missed':
        return allItems.filter((s) => s.status === 'lost' || s.status === 'cancelled');
      case 'pending_payment':
        return allItems.filter(
          (s) =>
            s.status !== 'cancelled' &&
            (s.payment_status === 'pending' || s.package_payment_status === 'pending')
        );
      default:
        return allItems;
    }
  }, [allItems, filter]);

  const filterChips = React.useMemo(() => {
    const chips: { key: AgendaFilter; label: string }[] = [
      { key: 'all', label: `Todos (${counts.total})` },
      { key: 'waiting', label: `Aguardando (${counts.waiting})` },
      { key: 'fulfilled', label: `Presentes (${counts.fulfilled})` },
    ];
    if (counts.missed > 0 || filter === 'missed') {
      chips.push({ key: 'missed', label: `Perdidos/Cancel. (${counts.missed})` });
    }
    if (counts.pendingPayment > 0 || filter === 'pending_payment') {
      chips.push({
        key: 'pending_payment',
        label: `Pag. pendente (${counts.pendingPayment})`,
      });
    }
    return chips;
  }, [counts, filter]);

  const ownerGroups = React.useMemo(
    () => groupSchedulingsByOwner(filteredItems),
    [filteredItems]
  );

  const handleDateChange = (nextDate: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('date', nextDate);
    if (isDetailOpen) {
      navigate({ pathname: '/agenda', search: `?${next.toString()}` });
    } else {
      setSearchParams(next);
    }
  };

  const handleFilterChange = (keys: 'all' | Set<React.Key>) => {
    if (keys === 'all') return;
    const selected = Array.from(keys)[0] as AgendaFilter | undefined;
    const next = new URLSearchParams(searchParams);
    if (!selected || selected === 'all') next.delete('filter');
    else next.set('filter', selected);
    setSearchParams(next);
  };

  const invalidateAgenda = () => {
    queryClient.invalidateQueries({ queryKey: ['schedulings'] });
    queryClient.invalidateQueries({ queryKey: ['scheduling'] });
    queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
    queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
    queryClient.invalidateQueries({ queryKey: ['petPackages'] });
  };

  const togglePresentMutation = useMutation({
    mutationFn: async (s: IScheduling) => {
      const nextStatus = s.status === 'fulfilled' ? 'todate' : 'fulfilled';
      await setSchedulingStatus(s.id, nextStatus);
      return nextStatus;
    },
    onSuccess: (nextStatus) => {
      invalidateAgenda();
      openSnackbar(
        nextStatus === 'fulfilled' ? 'Presença confirmada!' : 'Presença desfeita.',
        'success'
      );
    },
    onError: (err: Error) => {
      openSnackbar(err.message || 'Erro ao atualizar presença.', 'error');
    },
  });

  const bulkPresentMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      await setSchedulingStatusBulk(ids, 'fulfilled');
    },
    onSuccess: () => {
      invalidateAgenda();
      openSnackbar('Todos os pets do grupo marcados como presentes!', 'success');
    },
    onError: (err: Error) => {
      openSnackbar(err.message || 'Erro ao marcar presença em lote.', 'error');
    },
  });

  const openPaymentForGroup = (group: OwnerSchedulingGroup) => {
    const initialItems: IPaymentItemInput[] = [];
    const seenPkg = new Set<number>();
    for (const s of group.items) {
      if (s.status === 'cancelled') continue;
      if (s.payment_status === 'pending') {
        initialItems.push({ item_type: 'scheduling', scheduling_id: s.id });
      }
      if (
        s.package_id &&
        s.package_payment_status === 'pending' &&
        !seenPkg.has(s.package_id)
      ) {
        seenPkg.add(s.package_id);
        initialItems.push({ item_type: 'package', package_id: s.package_id });
      }
    }
    setPaymentDialogState({
      open: true,
      ownerId: group.ownerId,
      ownerName: group.ownerName,
      dogId: group.ownerId ? null : (group.items[0]?.dog_id ?? null),
      initialItems,
    });
  };

  const handlePaymentChipClick = (s: IScheduling) => {
    if (s.payment?.id) {
      setReceiptPaymentId(s.payment.id);
      return;
    }
    const initialItems: IPaymentItemInput[] = [];
    if (s.payment_status === 'pending') {
      initialItems.push({ item_type: 'scheduling', scheduling_id: s.id });
    } else if (s.package_id && s.package_payment_status === 'pending') {
      initialItems.push({ item_type: 'package', package_id: s.package_id });
    }
    if (initialItems.length === 0) return;

    setPaymentDialogState({
      open: true,
      ownerId: s.owner_id ?? null,
      ownerName: s.owner_name ?? null,
      dogId: s.owner_id ? null : s.dog_id,
      initialItems,
    });
  };

  return (
    <div className="flex h-full text-on-surface">
      <div className={`grow flex-col min-w-0 ${isDetailOpen ? 'hidden md:flex' : 'flex'}`}>
        <div className="flex items-center justify-between gap-2 mx-4 mt-4 shrink-0">
          <h2 className="text-2xl font-bold">Agenda</h2>
          <Button variant="filled" onPress={() => setNewDialogOpen(true)}>
            <Icon className="[--md-icon-size:1.2rem]">Add</Icon>
            <span>Novo agendamento</span>
          </Button>
        </div>

        <div className="mx-4 mt-3 shrink-0">
          <DateNavigator
            selectedDate={selectedDate}
            onChangeDate={handleDateChange}
            weekSummary={summaryQuery.data ?? []}
          />
        </div>

        <div className="px-4 mt-3 pb-3 shrink-0 overflow-x-auto overflow-y-hidden [&_[role=grid]]:flex-nowrap! [&_[role=grid]]:w-max [&_[role=row]]:shrink-0 [&_[role=gridcell]]:whitespace-nowrap">
          <ChipGroup
            aria-label="Filtrar agendamentos do dia"
            selectionMode="single"
            selectedKeys={[filter]}
            onSelectionChange={handleFilterChange}
          >
            {filterChips.map((c) => (
              <ChipItem key={c.key}>{c.label}</ChipItem>
            ))}
          </ChipGroup>
        </div>

        {schedulingsQuery.isPending ? (
          <div className="grow flex items-center justify-center text-sm text-outline">
            Carregando agenda...
          </div>
        ) : schedulingsQuery.isError ? (
          <EmptyState
            icon="Error_Outline"
            title="Não foi possível carregar a agenda"
            description="Ocorreu um problema ao buscar os agendamentos deste dia."
            action={{
              label: 'Tentar novamente',
              icon: 'Refresh',
              onPress: () => schedulingsQuery.refetch(),
            }}
          />
        ) : ownerGroups.length === 0 ? (
          filter !== 'all' && allItems.length > 0 ? (
            <EmptyState
              icon="Filter_List_Off"
              title="Nenhum agendamento neste filtro"
              description="Limpe o filtro para ver todos os agendamentos marcados para este dia."
              action={{
                label: 'Ver todos',
                icon: 'Close',
                onPress: () => {
                  const next = new URLSearchParams(searchParams);
                  next.delete('filter');
                  setSearchParams(next);
                },
              }}
            />
          ) : (
            <EmptyState
              icon="event_available"
              title="Nenhum agendamento para este dia"
              description="Adicione um agendamento avulso ou configure o agendamento automático no pacote do pet."
              action={{
                label: 'Novo agendamento',
                icon: 'Add',
                onPress: () => setNewDialogOpen(true),
              }}
            />
          )
        ) : (
          <div className="flex flex-col gap-3 px-4 pb-4 overflow-y-auto grow">
            {ownerGroups.map((group) => (
              <OwnerGroup
                key={group.key}
                group={group}
                selectedId={selectedId}
                onSelectScheduling={(id) =>
                  navigate({
                    pathname: `/agenda/view/${id}`,
                    search: location.search || `?date=${selectedDate}`,
                  })
                }
                onTogglePresent={(s) => togglePresentMutation.mutate(s)}
                onMarkAllPresent={(ids) => bulkPresentMutation.mutate(ids)}
                onOpenOwnerPayment={openPaymentForGroup}
                onPaymentChipClick={handlePaymentChipClick}
              />
            ))}
          </div>
        )}
      </div>

      <div className={`h-full hidden ${isDetailOpen ? 'md:block' : ''}`}>
        <Divider orientation="vertical" />
      </div>

      <section
        className={`w-full h-full overflow-y-auto box-border md:w-[52%] md:shrink-0 outline-0 ${
          isDetailOpen ? 'block' : 'hidden'
        }`}
      >
        <Outlet />
      </section>

      <NewSchedulingDialog
        open={newDialogOpen}
        onClose={() => setNewDialogOpen(false)}
        initialDate={selectedDate}
        onCreated={(id, createdDate) => {
          const next = new URLSearchParams(searchParams);
          next.set('date', createdDate);
          navigate({ pathname: `/agenda/view/${id}`, search: `?${next.toString()}` });
        }}
      />

      <PaymentDialog
        open={paymentDialogState.open}
        onClose={() => setPaymentDialogState((prev) => ({ ...prev, open: false }))}
        ownerId={paymentDialogState.ownerId}
        ownerName={paymentDialogState.ownerName}
        dogId={paymentDialogState.dogId}
        initialItems={paymentDialogState.initialItems}
      />

      <PaymentReceiptDialog
        open={receiptPaymentId !== null}
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />
    </div>
  );
}

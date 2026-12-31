import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Fuse from 'fuse.js';
import { Button, Checkbox, Icon, TextField } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import TimeField from '@/components/TimeField';
import MiniCalendar from './MiniCalendar';
import SchedulingServicesEditor, {
  EditableSchedulingService,
} from './SchedulingServicesEditor';
import IPet from '@/common/interfaces/IPet';
import { SchedulingStatus } from '@/common/interfaces/IScheduling';
import { getAllDogs } from '@/common/services/dogService';
import { getPetPackages } from '@/common/services/petPackageService';
import { createScheduling, getSchedulingsByPet } from '@/common/services/schedulingService';
import { addDays, formatFullBrDate, todayIso } from '@/utils/date';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

interface NewSchedulingDialogProps {
  open: boolean;
  onClose: () => void;
  initialDate?: string;
  initialDogId?: string | null;
  onCreated?: (id: number, date: string) => void;
}

export default function NewSchedulingDialog({
  open,
  onClose,
  initialDate,
  initialDogId = null,
  onCreated,
}: NewSchedulingDialogProps) {
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [petSearch, setPetSearch] = React.useState('');
  const [selectedDogId, setSelectedDogId] = React.useState<string>(initialDogId ?? '');
  const [date, setDate] = React.useState(initialDate ?? todayIso());
  const [time, setTime] = React.useState('');
  const [observations, setObservations] = React.useState('');
  const [linkActivePackage, setLinkActivePackage] = React.useState(true);
  const [services, setServices] = React.useState<EditableSchedulingService[]>([]);
  const [servicesInitializedForKey, setServicesInitializedForKey] = React.useState('');
  const [quotaConfirmMessage, setQuotaConfirmMessage] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setPetSearch('');
    setSelectedDogId(initialDogId ?? '');
    setDate(initialDate ?? todayIso());
    setTime('');
    setObservations('');
    setLinkActivePackage(true);
    setServices([]);
    setServicesInitializedForKey('');
    setQuotaConfirmMessage(null);
    setFormError(null);
  }, [open, initialDate, initialDogId]);

  const petsQuery = useQuery({
    queryKey: ['pets', 'active-for-scheduling'],
    queryFn: () => getAllDogs(false, 0),
    enabled: open,
  });

  const activePets = petsQuery.data ?? [];

  const filteredPets = React.useMemo(() => {
    if (!petSearch.trim()) return activePets.slice(0, 12);
    const fuse = new Fuse(activePets, {
      keys: ['name', 'breed_name', 'owners.name'],
      threshold: 0.35,
    });
    return fuse
      .search(petSearch.trim())
      .slice(0, 12)
      .map((r) => r.item);
  }, [activePets, petSearch]);

  const selectedPet: IPet | undefined = React.useMemo(
    () => activePets.find((p) => p.id === selectedDogId),
    [activePets, selectedDogId]
  );

  const packagesQuery = useQuery({
    queryKey: ['petPackages', selectedDogId],
    queryFn: () => getPetPackages(selectedDogId),
    enabled: open && Boolean(selectedDogId),
  });

  const activePackage = React.useMemo(
    () => (packagesQuery.data ?? []).find((p) => p.status === 'in-progress') ?? null,
    [packagesQuery.data]
  );

  const petSchedulingsQuery = useQuery({
    queryKey: ['petSchedulings', selectedDogId, addDays(date, -30), addDays(date, 60)],
    queryFn: () => getSchedulingsByPet(selectedDogId, addDays(date, -30), addDays(date, 60)),
    enabled: open && Boolean(selectedDogId),
  });

  const occupiedDates = React.useMemo(() => {
    const map: Record<string, SchedulingStatus> = {};
    for (const s of petSchedulingsQuery.data ?? []) {
      map[s.date] = s.status;
    }
    return map;
  }, [petSchedulingsQuery.data]);

  const upcomingPetSchedulings = React.useMemo(
    () =>
      (petSchedulingsQuery.data ?? [])
        .filter((s) => s.status !== 'cancelled' && s.date >= todayIso())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5),
    [petSchedulingsQuery.data]
  );

  // Pré-preenche serviços padrão do pacote ativo quando o pet ou o checkbox muda
  React.useEffect(() => {
    if (!open || !selectedDogId) return;
    if (packagesQuery.isPending) return;
    const key = `${selectedDogId}:${activePackage?.id ?? 'none'}:${linkActivePackage}`;
    if (key === servicesInitializedForKey) return;

    setServicesInitializedForKey(key);
    if (activePackage && linkActivePackage) {
      const quota = activePackage.visits_quota;
      const defaultItems: EditableSchedulingService[] = activePackage.service_quotas
        .filter((sq) => sq.quota >= quota && (sq.used ?? 0) < sq.quota)
        .map((sq) => ({
          service_id: sq.service_id,
          name: sq.name ?? `Serviço #${sq.service_id}`,
          icon: sq.icon,
          price: 0,
          priceText: '0,00',
          source: 'package',
          charged: false,
        }));
      setServices(defaultItems);
    } else {
      setServices([]);
    }
  }, [
    open,
    selectedDogId,
    activePackage,
    linkActivePackage,
    packagesQuery.isPending,
    servicesInitializedForKey,
  ]);

  const createMutation = useMutation({
    mutationFn: async (allowOverQuota: boolean) => {
      if (!selectedDogId) throw new Error('Selecione um pet.');
      if (!date) throw new Error('Selecione uma data.');

      return createScheduling({
        dog_id: selectedDogId,
        date,
        time: time.trim() || null,
        observations: observations.trim() || null,
        link_active_package: Boolean(activePackage && linkActivePackage),
        allow_over_quota: allowOverQuota,
        services: services.map((s) => ({
          service_id: s.service_id,
          price: s.charged ? s.price : 0,
          source: s.source,
          charged: s.charged,
        })),
      });
    },
    onSuccess: (createdId) => {
      queryClient.invalidateQueries({ queryKey: ['schedulings'] });
      queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
      queryClient.invalidateQueries({ queryKey: ['petPackages'] });
      openSnackbar('Agendamento criado com sucesso!', 'success');
      onCreated?.(createdId, date);
      onClose();
    },
    onError: (err: Error) => {
      if (err.message.includes('QUOTA_EXCEEDED:')) {
        const msg = err.message.split('QUOTA_EXCEEDED:')[1] ?? err.message;
        setQuotaConfirmMessage(msg);
        setFormError(null);
      } else {
        setQuotaConfirmMessage(null);
        setFormError(err.message);
      }
    },
  });

  const packageQuotas = React.useMemo(() => {
    if (!activePackage || !linkActivePackage) return [];
    const map = new Map<number, { service_id: number; quota: number; usedByOthers: number }>();
    for (const q of activePackage.service_quotas ?? []) {
      map.set(q.service_id, {
        service_id: q.service_id,
        quota: q.quota,
        usedByOthers: Number.isFinite(q.used) ? q.used : 0,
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
  }, [activePackage, linkActivePackage]);

  return (
    <StylishDialog
      open={open}
      onClose={onClose}
      className="max-w-[94%] w-full sm:max-w-[640px] p-5 h-[80%]"
    >
      <div className="flex flex-col h-full gap-4">
        <h5 className="text-lg font-bold shrink-0">Novo agendamento</h5>

        <div className="flex flex-col flex-1 min-h-0 gap-4 overflow-y-auto pr-1">
          {/* Seleção de Pet */}
          {!initialDogId && (
            <div
              className={
                !selectedPet
                  ? 'flex flex-col flex-1 min-h-0 gap-2'
                  : 'flex flex-col gap-2 shrink-0'
              }
            >
              {!selectedPet ? (
                <>
                  <TextField
                    label="Buscar pet ou dono"
                    variant="outlined"
                    value={petSearch}
                    onChange={setPetSearch}
                    placeholder="Digite o nome do pet, raça ou dono..."
                  />
                  <div className="flex flex-col flex-1 min-h-0 gap-1 overflow-y-auto">
                  {filteredPets.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedDogId(p.id ?? '');
                        setFormError(null);
                        setQuotaConfirmMessage(null);
                      }}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl border text-left cursor-pointer hover:opacity-85 transition-opacity"
                      style={{
                        backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
                        borderColor: 'var(--md-sys-color-outline-variant)',
                      }}
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-sm block truncate">{p.name}</span>
                        <span className="text-xs text-outline block truncate">
                          {p.breed_name}
                          {p.owners && p.owners.length > 0
                            ? ` · ${p.owners.map((o) => o.name).join(', ')}`
                            : ''}
                        </span>
                      </div>
                      <Icon className="[--md-icon-size:18px] opacity-60">Chevron_Right</Icon>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl"
                style={{ backgroundColor: 'var(--md-sys-color-primary-container)' }}
              >
                <div style={{ color: 'var(--md-sys-color-on-primary-container)' }}>
                  <span className="font-bold text-sm block">{selectedPet.name}</span>
                  <span className="text-xs opacity-85">
                    {selectedPet.breed_name}
                    {selectedPet.owners && selectedPet.owners.length > 0
                      ? ` · ${selectedPet.owners.map((o) => o.name).join(', ')}`
                      : ''}
                  </span>
                </div>
                <Button
                  variant="text"
                  onPress={() => {
                    setSelectedDogId('');
                    setServices([]);
                    setServicesInitializedForKey('');
                    setQuotaConfirmMessage(null);
                  }}
                >
                  Trocar pet
                </Button>
              </div>
            )}
          </div>
        )}

        {selectedDogId && (
          <>
            {/* Info do pacote ativo + próximos agendamentos */}
            {activePackage && (
              <div
                className="p-3 rounded-xl flex flex-col gap-2"
                style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold">
                    Pacote ativo: {activePackage.model_name} ({activePackage.usage.booked}/
                    {activePackage.usage.visits_quota} vindas)
                  </span>
                  {activePackage.usage.to_schedule > 0 && (
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--md-sys-color-tertiary-container)',
                        color: 'var(--md-sys-color-on-tertiary-container)',
                      }}
                    >
                      {activePackage.usage.to_schedule} vinda(s) a agendar
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    isSelected={linkActivePackage}
                    onChange={(checked) => {
                      setLinkActivePackage(checked);
                      setQuotaConfirmMessage(null);
                    }}
                  />
                  <span>Vincular ao pacote ativo</span>
                </label>
              </div>
            )}

            {/* Calendário + Horário */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <MiniCalendar
                selectedDate={date}
                onSelectDate={(d) => {
                  setDate(d);
                  setFormError(null);
                }}
                occupiedDates={occupiedDates}
              />

              <div className="flex flex-col gap-3">
                <TimeField
                  label="Horário (opcional)"
                  value={time}
                  onChange={setTime}
                  clearable
                />

                {upcomingPetSchedulings.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-outline">
                      Próximos agendamentos deste pet
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {upcomingPetSchedulings.map((s) => (
                        <span
                          key={s.id}
                          className="text-[11px] px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: 'var(--md-sys-color-surface-container-high)',
                            color: 'var(--md-sys-color-on-surface-variant)',
                          }}
                        >
                          {formatFullBrDate(s.date)}
                          {s.time ? ` ${s.time}` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <TextField
                  label="Observações (opcional)"
                  variant="outlined"
                  value={observations}
                  onChange={setObservations}
                  placeholder="Ex.: Trazer escova própria"
                />
              </div>
            </div>

            {/* Serviços */}
            <SchedulingServicesEditor
              items={services}
              onChange={setServices}
              packageQuotas={packageQuotas}
            />
          </>
        )}

        {quotaConfirmMessage && (
          <div
            className="p-3 rounded-xl text-xs flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--md-sys-color-tertiary-container)',
              color: 'var(--md-sys-color-on-tertiary-container)',
            }}
          >
            <strong>Cota do ciclo atingida</strong>
            <span>{quotaConfirmMessage} Deseja criar este agendamento mesmo assim?</span>
            <div className="flex gap-2 justify-end">
              <Button variant="text" onPress={() => setQuotaConfirmMessage(null)}>
                Voltar
              </Button>
              <Button
                variant="filled"
                isDisabled={createMutation.isPending}
                onPress={() => createMutation.mutate(true)}
              >
                Criar mesmo assim
              </Button>
            </div>
          </div>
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
          <Button
            variant="filled"
            isDisabled={!selectedDogId || !date || createMutation.isPending}
            onPress={() => createMutation.mutate(false)}
          >
            <Icon className="[--md-icon-size:18px]">Add</Icon>
            <span>{createMutation.isPending ? 'Agendando...' : 'Criar agendamento'}</span>
          </Button>
        </div>
      </div>
    </StylishDialog>
  );
}

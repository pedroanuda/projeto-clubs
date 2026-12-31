import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Button,
  Icon,
  IconButton,
  MenuButton,
  MenuItem,
  SegmentedButton,
  SegmentedButtonSet,
  TextField,
} from 'actify';
import {
  addPackageModel,
  deletePackageModel,
  getPackageModel,
  getServices,
  restorePackageModel,
  savePackageModel,
} from '@/common/services/catalogService';
import { getPetsByPackageModel } from '@/common/services/petPackageService';
import { IPackageModelItem, PackageCycleType } from '@/common/interfaces/IPackageModel';
import { ILinkedPetPackage } from '@/common/interfaces/IPetPackage';
import IService from '@/common/interfaces/IService';
import { usePetPhotoSrc } from '@/common/hooks/usePetPhotoSrc';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { useSnackbar } from '@/common/contexts/SnackbarContext';
import CurrencyField from '@/components/Catalog/CurrencyField';
import PackageItemRow from '@/components/Catalog/PackageItemRow';
import PriceSummary from '@/components/Catalog/PriceSummary';
import StylishDialog from '@/components/StylishDialog';
import {
  formatBRL,
  formatCycleUnit,
  formatDecimalInput,
  formatFrequencyLabel,
  parseBRL,
} from '@/utils/currency';
import clsx from 'clsx';

function LinkedPetRow({
  item,
  modelBasePrice,
  onOpenPet,
}: {
  item: ILinkedPetPackage;
  modelBasePrice: number;
  onOpenPet: () => void;
}) {
  const { src, handleError } = usePetPhotoSrc(item.dog_picture_path);
  const isCustomPrice = Math.abs(item.price - modelBasePrice) >= 0.01;

  return (
    <button
      type="button"
      onClick={onOpenPet}
      className="flex items-center justify-between gap-3 p-2.5 rounded-xl w-full text-left cursor-pointer transition-opacity hover:opacity-90"
      style={{ backgroundColor: 'var(--md-sys-color-surface-container-lowest)' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {src ? (
          <img
            src={src}
            alt={item.dog_name}
            onError={handleError}
            className="w-10 h-10 rounded-full object-cover shrink-0"
          />
        ) : (
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-semibold text-sm"
            style={{
              backgroundColor: 'var(--md-sys-color-primary-container)',
              color: 'var(--md-sys-color-on-primary-container)',
            }}
          >
            {item.dog_name[0]?.toUpperCase() ?? '?'}
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-medium text-sm truncate">{item.dog_name}</span>
            {item.dog_status === 'archived' && (
              <span
                className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--md-sys-color-surface-variant)',
                  color: 'var(--md-sys-color-on-surface-variant)',
                }}
              >
                Arquivado
              </span>
            )}
          </div>
          <span
            className="text-xs truncate block"
            style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
          >
            {item.breed_name}
            {item.owners_names.length > 0 ? ` • ${item.owners_names.join(', ')}` : ''}
          </span>
        </div>
      </div>

      <div className="text-right shrink-0">
        <span
          className="text-sm font-semibold block"
          style={{ color: 'var(--md-sys-color-primary)' }}
        >
          {formatBRL(item.price)}
          <span className="text-xs font-normal opacity-80">
            /{formatCycleUnit(item.cycle_type)}
          </span>
        </span>
        {isCustomPrice ? (
          <span
            className="text-[11px] block"
            style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
          >
            Personalizado
          </span>
        ) : (
          item.start_date && (
            <span
              className="text-[11px] block"
              style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
            >
              Desde {item.start_date.toLocaleDateString()}
            </span>
          )
        )}
      </div>
    </button>
  );
}

export default function PackageDetails({ createMode = false }: { createMode?: boolean }) {
  const { id } = useParams();
  const numericId = id ? Number(id) : undefined;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [editMode, setEditMode] = React.useState(false);
  const [openDeleteDialog, setOpenDeleteDialog] = React.useState(false);

  const preservedSearch = React.useMemo(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    const str = next.toString();
    return str ? `?${str}` : '';
  }, [searchParams]);

  const [name, setName] = React.useState('');
  const [priceText, setPriceText] = React.useState('');
  const [cycleType, setCycleType] = React.useState<PackageCycleType>('monthly');
  const [visitsQuota, setVisitsQuota] = React.useState<number>(4);
  const [items, setItems] = React.useState<IPackageModelItem[]>([]);
  const [formError, setFormError] = React.useState<string | null>(null);

  const packageQuery = useQuery({
    queryKey: ['packageModel', numericId],
    queryFn: () => (numericId !== undefined ? getPackageModel(numericId) : null),
    enabled: !createMode && numericId !== undefined && Number.isFinite(numericId),
  });

  const activeServicesQuery = useQuery({
    queryKey: ['services', { includeArchived: false, searchQuery: null }],
    queryFn: () => getServices({ includeArchived: false }),
  });

  const linkedPetsQuery = useQuery({
    queryKey: ['packageModelPets', numericId],
    queryFn: () => (numericId !== undefined ? getPetsByPackageModel(numericId) : []),
    enabled: !createMode && numericId !== undefined && Number.isFinite(numericId),
  });

  React.useEffect(() => {
    if (createMode) {
      setName('');
      setPriceText('');
      setCycleType('monthly');
      setVisitsQuota(4);
      setItems([]);
      setFormError(null);
      setEditMode(false);
    } else if (searchParams.has('edit')) {
      setEditMode(true);
    } else {
      setEditMode(false);
    }
  }, [createMode, searchParams, id]);

  React.useEffect(() => {
    if (!createMode && packageQuery.data) {
      setName(packageQuery.data.name);
      setPriceText(formatDecimalInput(packageQuery.data.base_price));
      setCycleType(packageQuery.data.cycle_type ?? 'monthly');
      setVisitsQuota(packageQuery.data.visits_quota ?? 4);
      setItems(packageQuery.data.services);
      setFormError(null);
    }
  }, [createMode, packageQuery.data, editMode]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['packageModels'] });
    queryClient.invalidateQueries({ queryKey: ['packageModel'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      const parsedPrice = parseBRL(priceText);

      if (!trimmedName) {
        throw new Error('Informe o nome do pacote.');
      }
      if (items.length === 0) {
        throw new Error('Inclua pelo menos um serviço no pacote.');
      }
      if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
        throw new Error('Informe um preço válido (maior ou igual a zero).');
      }

      if (createMode) {
        const createdId = await addPackageModel({
          name: trimmedName,
          base_price: parsedPrice,
          cycle_type: cycleType,
          visits_quota: cycleType === 'visits' ? visitsQuota : null,
          services: items.map((it) => ({
            ...it,
            frequency: cycleType === 'visits' ? 'cycle' : it.frequency === 'cycle' ? 'monthly' : it.frequency,
          })),
        });
        return { createdId };
      }

      await savePackageModel({
        id: numericId,
        name: trimmedName,
        base_price: parsedPrice,
        cycle_type: cycleType,
        visits_quota: cycleType === 'visits' ? visitsQuota : null,
        services: items.map((it) => ({
          ...it,
          frequency: cycleType === 'visits' ? 'cycle' : it.frequency === 'cycle' ? 'monthly' : it.frequency,
        })),
      });
      return { createdId: numericId };
    },
    onSuccess: ({ createdId }) => {
      invalidateAll();
      setFormError(null);
      openSnackbar(
        createMode ? 'Pacote cadastrado com sucesso!' : 'Pacote atualizado com sucesso!',
        'success'
      );
      if (createMode && createdId !== undefined) {
        navigate(
          { pathname: `/catalog/packages/view/${createdId}`, search: preservedSearch },
          { replace: true }
        );
      } else {
        setEditMode(false);
        navigate(
          { pathname: `/catalog/packages/view/${numericId}`, search: preservedSearch },
          { replace: true }
        );
      }
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (numericId === undefined) throw new Error('ID inválido');
      return deletePackageModel(numericId);
    },
    onSuccess: (outcome) => {
      invalidateAll();
      setOpenDeleteDialog(false);
      if (outcome.archived) {
        openSnackbar('Pacote arquivado pois já possui contratos vinculados.', 'neutral');
      } else {
        openSnackbar('Pacote excluído com sucesso.', 'success');
        navigate({ pathname: '/catalog/packages', search: preservedSearch });
      }
    },
    onError: () => {
      setOpenDeleteDialog(false);
      openSnackbar('Não foi possível excluir o pacote.', 'error');
    },
  });

  const restoreMutation = useMutation({
    mutationFn: async () => {
      if (numericId === undefined) throw new Error('ID inválido');
      await restorePackageModel(numericId);
    },
    onSuccess: () => {
      invalidateAll();
      openSnackbar('Pacote restaurado com sucesso!', 'success');
    },
    onError: () => {
      openSnackbar('Não foi possível restaurar o pacote.', 'error');
    },
  });

  const addServiceToPackage = (service: IService) => {
    if (service.id === undefined) return;
    setItems((prev) => [
      ...prev,
      {
        service_id: service.id!,
        amount: 1,
        frequency: cycleType === 'visits' ? 'cycle' : 'monthly',
        name: service.name,
        icon: service.icon,
        base_price: service.base_price,
        service_status: service.status,
      },
    ]);
    if (formError) setFormError(null);
  };

  const handleCycleTypeChange = (next: PackageCycleType) => {
    setCycleType(next);
    setItems((prev) =>
      prev.map((it) => ({
        ...it,
        frequency: next === 'visits' ? 'cycle' : it.frequency === 'cycle' ? 'monthly' : it.frequency,
      }))
    );
    if (next === 'visits' && items.length > 0) {
      const maxAmt = Math.max(...items.map((it) => it.amount), 1);
      setVisitsQuota((q) => Math.max(q, maxAmt));
    }
  };

  const isFormMode = createMode || editMode;
  const data = packageQuery.data;
  const isArchived = data?.status === 'archived';
  const shouldShowUpdateDate =
    data?.update_date && data.update_date.valueOf() !== data?.register_date?.valueOf();
  const activeServices = activeServicesQuery.data ?? [];
  const availableServices = activeServices.filter(
    (s) => !items.some((item) => item.service_id === s.id)
  );
  const parsedPrice = parseBRL(priceText);

  if (isFormMode) {
    return (
      <div className="p-4 flex flex-col gap-4 w-full max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <IconButton
              aria-label="Voltar"
              onPress={() => {
                if (createMode)
                  navigate({ pathname: '/catalog/packages', search: preservedSearch });
                else {
                  setEditMode(false);
                  navigate(
                    {
                      pathname: `/catalog/packages/view/${numericId}`,
                      search: preservedSearch,
                    },
                    { replace: true }
                  );
                }
              }}
            >
              <Icon>Arrow_Back</Icon>
            </IconButton>
            <h3 className="text-xl font-bold truncate">
              {createMode ? 'Novo modelo de pacote' : 'Editar modelo de pacote'}
            </h3>
          </div>
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-4 items-start">
            {/* Coluna esquerda: informações gerais e preço */}
            <div className="flex flex-col gap-4 min-w-0">
              <TextField
                label="Nome do pacote"
                variant="outlined"
                isRequired
                value={name}
                onChange={(val) => {
                  setName(val);
                  if (formError) setFormError(null);
                }}
                placeholder="Ex.: Pacote 1 Regular, Mensal Básico..."
              />

              <div className="flex flex-col gap-2">
                <span
                  className="text-sm font-medium"
                  style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                >
                  Perfil de ciclo
                </span>
                <SegmentedButtonSet>
                  <div role="group" className="h-10 grid grid-cols-2 w-full">
                    <SegmentedButton
                      label="Por vindas"
                      selected={cycleType === 'visits'}
                      onPress={() => handleCycleTypeChange('visits')}
                      className="rounded-l-full"
                    />
                    <SegmentedButton
                      label="Mensal"
                      selected={cycleType === 'monthly'}
                      onPress={() => handleCycleTypeChange('monthly')}
                      className="rounded-r-full"
                    />
                  </div>
                </SegmentedButtonSet>
                <span
                  className="text-xs"
                  style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                >
                  {cycleType === 'visits'
                    ? 'Regular: renova após o pet consumir a cota fixa de vindas do ciclo.'
                    : 'Mensal: renova todo mês (4–5 semanas); serviços semanais ajustam automaticamente.'}
                </span>
              </div>

              {cycleType === 'visits' && (
                <div
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
                    borderColor: 'var(--md-sys-color-outline-variant)',
                  }}
                >
                  <div className="min-w-0">
                    <span className="text-sm font-medium block">Vindas por ciclo</span>
                    <span
                      className="text-xs block"
                      style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                    >
                      Agendamentos incluídos antes de renovar.
                    </span>
                  </div>
                  <div
                    className="inline-flex items-center gap-1 rounded-full px-1 py-0.5 border shrink-0"
                    style={{
                      backgroundColor: 'var(--md-sys-color-surface-container)',
                      borderColor: 'var(--md-sys-color-outline-variant)',
                    }}
                  >
                    <IconButton
                      aria-label="Diminuir vindas"
                      isDisabled={visitsQuota <= 1}
                      onPress={() => setVisitsQuota((q) => Math.max(1, q - 1))}
                      style={{ width: '32px', height: '32px' }}
                    >
                      <Icon className="[--md-icon-size:18px]">Remove</Icon>
                    </IconButton>
                    <span className="w-8 text-center font-semibold text-sm select-none">
                      {visitsQuota}
                    </span>
                    <IconButton
                      aria-label="Aumentar vindas"
                      onPress={() => setVisitsQuota((q) => q + 1)}
                      style={{ width: '32px', height: '32px' }}
                    >
                      <Icon className="[--md-icon-size:18px]">Add</Icon>
                    </IconButton>
                  </div>
                </div>
              )}

              <CurrencyField
                label={
                  cycleType === 'visits'
                    ? 'Preço do pacote (por ciclo)'
                    : 'Preço do pacote (mensal)'
                }
                suffixText={`/${formatCycleUnit(cycleType)}`}
                value={priceText}
                onChange={(val) => {
                  setPriceText(val);
                  if (formError) setFormError(null);
                }}
                isRequired
              />

              <PriceSummary
                items={items}
                cycleType={cycleType}
                packagePrice={Number.isNaN(parsedPrice) ? NaN : parsedPrice}
              />
            </div>

            {/* Coluna direita: serviços incluídos */}
            <div className="flex flex-col gap-2.5 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span
                  className="text-sm font-medium"
                  style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                >
                  Serviços incluídos ({items.length})
                </span>

                {availableServices.length > 0 && (
                  <MenuButton
                    label={
                      <Button variant="tonal" type="button">
                        <Icon className="[--md-icon-size:18px]">Add</Icon>
                        <span>Incluir serviço</span>
                      </Button>
                    }
                  >
                    {availableServices.map((service) => (
                      <MenuItem
                        key={service.id}
                        id={String(service.id)}
                        onAction={() => addServiceToPackage(service)}
                      >
                        <div className="flex items-center justify-between gap-4 w-full">
                          <span className="inline-flex items-center gap-2">
                            <Icon className="[--md-icon-size:18px]">
                              {service.icon || DEFAULT_SERVICE_ICON}
                            </Icon>
                            <span>{service.name}</span>
                          </span>
                          <span className="text-xs opacity-75">
                            {formatBRL(service.base_price)}
                          </span>
                        </div>
                      </MenuItem>
                    ))}
                  </MenuButton>
                )}
              </div>

              {activeServices.length === 0 && !activeServicesQuery.isPending ? (
                <div
                  className="p-4 flex flex-col items-start gap-2 rounded-xl border"
                  style={{ borderColor: 'var(--md-sys-color-outline-variant)' }}
                >
                  <p className="text-sm font-medium">Nenhum serviço ativo cadastrado</p>
                  <p
                    className="text-xs"
                    style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                  >
                    Cadastre pelo menos um serviço primeiro para montar um pacote.
                  </p>
                  <Button
                    variant="tonal"
                    type="button"
                    onPress={() => navigate('/catalog/services/create')}
                  >
                    <Icon className="[--md-icon-size:18px]">Add</Icon>
                    <span>Cadastrar serviço</span>
                  </Button>
                </div>
              ) : items.length === 0 ? (
                <div
                  className="p-4 text-center text-sm rounded-xl border"
                  style={{
                    borderColor: 'var(--md-sys-color-outline-variant)',
                    color: 'var(--md-sys-color-on-surface-variant)',
                  }}
                >
                  Clique em <strong>Incluir serviço</strong> para adicionar os serviços
                  deste pacote.
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {items.map((item) => (
                    <PackageItemRow
                      key={item.service_id}
                      item={item}
                      cycleType={cycleType}
                      onAmountChange={(amount) =>
                        setItems((prev) =>
                          prev.map((it) =>
                            it.service_id === item.service_id ? { ...it, amount } : it
                          )
                        )
                      }
                      onFrequencyChange={(frequency) =>
                        setItems((prev) =>
                          prev.map((it) =>
                            it.service_id === item.service_id ? { ...it, frequency } : it
                          )
                        )
                      }
                      onRemove={() =>
                        setItems((prev) =>
                          prev.filter((it) => it.service_id !== item.service_id)
                        )
                      }
                    />
                  ))}
                </div>
              )}

              {activeServices.length > 0 && availableServices.length === 0 && (
                <span
                  className="text-xs"
                  style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                >
                  Todos os serviços ativos já foram incluídos neste pacote.
                </span>
              )}
            </div>
          </div>

          {formError && (
            <p
              className="text-sm font-medium px-3 py-2 rounded-lg"
              style={{
                backgroundColor: 'var(--md-sys-color-error-container)',
                color: 'var(--md-sys-color-on-error-container)',
              }}
            >
              {formError}
            </p>
          )}

          <div
            className="flex items-center justify-end gap-2 pt-3 border-t"
            style={{ borderColor: 'var(--md-sys-color-outline-variant)' }}
          >
            <Button
              variant="text"
              type="button"
              onPress={() => {
                if (createMode)
                  navigate({ pathname: '/catalog/packages', search: preservedSearch });
                else {
                  setEditMode(false);
                  navigate(
                    {
                      pathname: `/catalog/packages/view/${numericId}`,
                      search: preservedSearch,
                    },
                    { replace: true }
                  );
                }
              }}
            >
              Cancelar
            </Button>
            <Button variant="filled" type="submit" isDisabled={saveMutation.isPending}>
              <Icon className="[--md-icon-size:18px]">Save</Icon>
              <span>{saveMutation.isPending ? 'Salvando...' : 'Salvar'}</span>
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-4 max-w-2xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <IconButton
            aria-label="Voltar"
            onPress={() =>
              navigate({ pathname: '/catalog/packages', search: preservedSearch })
            }
          >
            <Icon>Arrow_Back</Icon>
          </IconButton>
          <h3 className="text-xl font-bold truncate">
            {packageQuery.isPending ? 'Carregando...' : data?.name}
          </h3>
        </div>

        {packageQuery.isSuccess && data && (
          <div className="flex items-center gap-1 shrink-0">
            {isArchived && (
              <Button
                variant="tonal"
                isDisabled={restoreMutation.isPending}
                onPress={() => restoreMutation.mutate()}
              >
                <Icon className="[--md-icon-size:18px]">Unarchive</Icon>
                <span>Restaurar</span>
              </Button>
            )}
            <IconButton
              aria-label="Editar pacote"
              onPress={() => {
                const next = new URLSearchParams(searchParams);
                next.set('edit', '');
                navigate(
                  {
                    pathname: `/catalog/packages/view/${numericId}`,
                    search: `?${next.toString()}`,
                  },
                  { replace: true }
                );
              }}
            >
              <Icon>Edit</Icon>
            </IconButton>
            <IconButton
              aria-label="Excluir pacote"
              onPress={() => setOpenDeleteDialog(true)}
            >
              <Icon>Delete</Icon>
            </IconButton>
          </div>
        )}
      </div>

      {data && (
        <>
          <div
            className="p-4 flex flex-col gap-3 rounded-xl"
            style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-lg font-bold">{data.name}</span>
                  <span
                    className="text-xs font-medium px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor:
                        data.cycle_type === 'visits'
                          ? 'var(--md-sys-color-secondary-container)'
                          : 'var(--md-sys-color-primary-container)',
                      color:
                        data.cycle_type === 'visits'
                          ? 'var(--md-sys-color-on-secondary-container)'
                          : 'var(--md-sys-color-on-primary-container)',
                    }}
                  >
                    {data.cycle_type === 'visits'
                      ? `Regular · ${data.visits_quota ?? 1} vindas/ciclo`
                      : 'Mensal'}
                  </span>
                  {isArchived && (
                    <span
                      className="text-xs font-medium px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--md-sys-color-surface-variant)',
                        color: 'var(--md-sys-color-on-surface-variant)',
                      }}
                    >
                      Arquivado
                    </span>
                  )}
                </div>
                <p
                  className="text-2xl font-bold mt-1"
                  style={{ color: 'var(--md-sys-color-primary)' }}
                >
                  {formatBRL(data.base_price)}
                  <span className="text-sm font-normal opacity-80">
                    /{formatCycleUnit(data.cycle_type)}
                  </span>
                </p>
              </div>
            </div>

            <PriceSummary
              items={data.services}
              cycleType={data.cycle_type ?? 'monthly'}
              packagePrice={data.base_price}
            />
          </div>

          <div
            className="p-4 flex flex-col gap-3 rounded-xl"
            style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
          >
            <h4 className="font-semibold text-base">
              Serviços incluídos ({data.services.length})
            </h4>

            <div className="flex flex-col gap-2">
              {data.services.map((item) => (
                <div
                  key={item.service_id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl"
                  style={{
                    backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--md-sys-color-secondary-container)',
                        color: 'var(--md-sys-color-on-secondary-container)',
                      }}
                    >
                      <Icon className="[--md-icon-size:20px]">
                        {item.icon || DEFAULT_SERVICE_ICON}
                      </Icon>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-sm truncate">
                          {item.name ?? `Serviço #${item.service_id}`}
                        </span>
                        {item.service_status === 'archived' && (
                          <span
                            className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor: 'var(--md-sys-color-surface-variant)',
                              color: 'var(--md-sys-color-on-surface-variant)',
                            }}
                          >
                            Arquivado
                          </span>
                        )}
                      </div>
                      <span
                        className="text-xs"
                        style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                      >
                        Avulso: {formatBRL(item.base_price ?? 0)}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full"
                      style={{
                        backgroundColor: 'var(--md-sys-color-secondary-container)',
                        color: 'var(--md-sys-color-on-secondary-container)',
                      }}
                    >
                      {item.amount}× · {formatFrequencyLabel(item.frequency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="p-4 flex flex-col gap-3 rounded-xl"
            style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
          >
            <h4 className="font-semibold text-base">
              Pets vinculados ({linkedPetsQuery.data?.length ?? 0})
            </h4>

            {linkedPetsQuery.isPending ? (
              <p className="text-sm text-outline">Carregando pets vinculados...</p>
            ) : linkedPetsQuery.isError ? (
              <p className="text-sm text-error">
                Não foi possível carregar os pets vinculados a este pacote.
              </p>
            ) : (linkedPetsQuery.data?.length ?? 0) === 0 ? (
              <p
                className="text-sm"
                style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
              >
                Nenhum pet está vinculado a este modelo de pacote no momento.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {linkedPetsQuery.data!.map((linkedPet) => (
                  <LinkedPetRow
                    key={linkedPet.package_id}
                    item={linkedPet}
                    modelBasePrice={data.base_price}
                    onOpenPet={() => navigate(`/dogdetails/${linkedPet.dog_id}`)}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {shouldShowUpdateDate && (
        <span className="block text-center text-sm pt-2 opacity-75">
          Última atualização em {data.update_date?.toLocaleDateString()} às{' '}
          {data.update_date?.toLocaleTimeString().slice(0, -3)}
        </span>
      )}
      {data?.register_date && (
        <span
          className={clsx(
            'block text-center text-sm opacity-75',
            shouldShowUpdateDate ? 'pb-4' : 'py-2'
          )}
        >
          Registrado em {data.register_date.toLocaleDateString()}
        </span>
      )}

      <StylishDialog open={openDeleteDialog} onClose={() => setOpenDeleteDialog(false)}>
        <h6 className="text-lg font-bold">Excluir "{data?.name}"?</h6>
        <p className="mt-2 text-sm">
          Se este modelo nunca foi contratado, ele será excluído permanentemente. Caso já
          possua pacotes vinculados, será apenas <strong>arquivado</strong> para preservar
          o histórico.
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
            Confirmar
          </Button>
        </div>
      </StylishDialog>
    </div>
  );
}

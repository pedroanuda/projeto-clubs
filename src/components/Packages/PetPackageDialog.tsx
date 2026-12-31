import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Button, Icon, Select, SelectOption } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import CurrencyField from '@/components/Catalog/CurrencyField';
import DateField from '@/components/DateField';
import { getPackageModels } from '@/common/services/catalogService';
import { assignPetPackage, updatePetPackagePrice } from '@/common/services/petPackageService';
import IPetPackage from '@/common/interfaces/IPetPackage';
import IPackageModel from '@/common/interfaces/IPackageModel';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { useSnackbar } from '@/common/contexts/SnackbarContext';
import {
  formatBRL,
  formatCycleUnit,
  formatDecimalInput,
  formatFrequencyUnit,
  parseBRL,
} from '@/utils/currency';
import { todayIso } from '@/utils/date';

export type PetPackageDialogMode = 'assign' | 'switch' | 'edit-price';

interface PetPackageDialogProps {
  open: boolean;
  onClose: () => void;
  mode: PetPackageDialogMode;
  dogId: string;
  dogName: string;
  activePackage?: IPetPackage | null;
  initialLegacyPrice?: number | null;
}

export default function PetPackageDialog({
  open,
  onClose,
  mode,
  dogId,
  dogName,
  activePackage,
  initialLegacyPrice,
}: PetPackageDialogProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { openSnackbar } = useSnackbar();

  const [selectedModelId, setSelectedModelId] = React.useState('');
  const [priceText, setPriceText] = React.useState('');
  const [startDate, setStartDate] = React.useState(todayIso());
  const [priceManuallyEdited, setPriceManuallyEdited] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const isEditPriceMode = mode === 'edit-price';

  const modelsQuery = useQuery({
    queryKey: ['packageModels', { includeArchived: false, searchQuery: null }],
    queryFn: () => getPackageModels({ includeArchived: false }),
    enabled: open && !isEditPriceMode,
  });

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    setStartDate(todayIso());

    if (mode === 'edit-price' && activePackage) {
      setSelectedModelId(String(activePackage.model_id));
      setPriceText(formatDecimalInput(activePackage.price));
      setPriceManuallyEdited(true);
    } else if (mode === 'assign' && initialLegacyPrice != null && initialLegacyPrice >= 0) {
      setSelectedModelId('');
      setPriceText(formatDecimalInput(initialLegacyPrice));
      setPriceManuallyEdited(true);
    } else {
      setSelectedModelId('');
      setPriceText('');
      setPriceManuallyEdited(false);
    }
  }, [open, mode, activePackage, initialLegacyPrice]);

  const activeModels = modelsQuery.data ?? [];
  const selectedModel: IPackageModel | undefined = React.useMemo(
    () => activeModels.find((m) => String(m.id) === selectedModelId),
    [activeModels, selectedModelId]
  );

  const referenceBasePrice = isEditPriceMode
    ? (activePackage?.model_base_price ?? 0)
    : selectedModel?.base_price;

  const parsedPrice = parseBRL(priceText);
  const priceDiff =
    referenceBasePrice !== undefined && !Number.isNaN(parsedPrice)
      ? parsedPrice - referenceBasePrice
      : 0;

  const mutation = useMutation({
    mutationFn: async () => {
      if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
        throw new Error('Informe um valor válido (maior ou igual a zero).');
      }

      if (isEditPriceMode) {
        if (!activePackage) throw new Error('Nenhum pacote ativo encontrado.');
        await updatePetPackagePrice(activePackage.id, parsedPrice);
        return;
      }

      const modelIdNum = Number(selectedModelId);
      if (!selectedModelId || !Number.isFinite(modelIdNum)) {
        throw new Error('Selecione um modelo de pacote.');
      }

      await assignPetPackage({
        dog_id: dogId,
        model_id: modelIdNum,
        price: parsedPrice,
        replace_active: mode === 'switch',
        start_date: startDate || todayIso(),
        today: todayIso(),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['petPackages', dogId] });
      queryClient.invalidateQueries({ queryKey: ['packageModelPets'] });
      queryClient.invalidateQueries({ queryKey: ['packageModels'] });
      queryClient.invalidateQueries({ queryKey: ['schedulings'] });
      queryClient.invalidateQueries({ queryKey: ['schedulingSummary'] });
      queryClient.invalidateQueries({ queryKey: ['petSchedulings'] });
      queryClient.invalidateQueries({ queryKey: ['pendingPayments'] });
      openSnackbar(
        mode === 'edit-price'
          ? 'Valor do pacote atualizado com sucesso!'
          : mode === 'switch'
            ? `Pacote de ${dogName} trocado com sucesso!`
            : `Pacote vinculado a ${dogName} com sucesso!`,
        'success'
      );
      onClose();
    },
    onError: (err: Error) => {
      const message = err.message.replace(/^Error (creating|updating) entity:\s*/i, '');
      setFormError(message || 'Não foi possível salvar o pacote.');
    },
  });

  const handleModelChange = (key: React.Key | null) => {
    const nextId = key?.toString() ?? '';
    setSelectedModelId(nextId);
    if (formError) setFormError(null);

    const model = activeModels.find((m) => String(m.id) === nextId);
    if (model && (!priceManuallyEdited || !priceText.trim())) {
      setPriceText(formatDecimalInput(model.base_price));
    }
  };

  const title =
    mode === 'edit-price'
      ? 'Editar valor do pacote'
      : mode === 'switch'
        ? `Trocar pacote de ${dogName}`
        : `Vincular pacote a ${dogName}`;

  const submitLabel =
    mode === 'edit-price'
      ? 'Salvar valor'
      : mode === 'switch'
        ? 'Confirmar troca'
        : 'Vincular pacote';

  return (
    <StylishDialog
      open={open}
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      className="max-w-[92%] w-full sm:max-w-[520px] p-5"
    >
      <div className="flex items-center gap-2 mb-3">
        <Icon
          className="[--md-icon-size:1.35rem]"
          style={{ color: 'var(--md-sys-color-primary)' }}
        >
          inventory_2
        </Icon>
        <h3 className="text-lg font-bold">{title}</h3>
      </div>

      {!isEditPriceMode && modelsQuery.isPending ? (
        <div className="py-8 text-center text-sm text-outline">
          Carregando modelos de pacote...
        </div>
      ) : !isEditPriceMode && modelsQuery.isError ? (
        <div className="py-6 flex flex-col items-center gap-3 text-center">
          <p className="text-sm text-error">Não foi possível carregar os modelos de pacote.</p>
          <div className="flex gap-2">
            <Button variant="text" onPress={onClose}>
              Fechar
            </Button>
            <Button variant="tonal" onPress={() => modelsQuery.refetch()}>
              Tentar novamente
            </Button>
          </div>
        </div>
      ) : !isEditPriceMode && activeModels.length === 0 ? (
        <div className="py-4 flex flex-col gap-3">
          <div
            className="p-3.5 rounded-xl text-sm flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--md-sys-color-secondary-container)',
              color: 'var(--md-sys-color-on-secondary-container)',
            }}
          >
            <Icon className="[--md-icon-size:1.2rem] shrink-0 mt-0.5">Info</Icon>
            <div>
              <p className="font-medium">Nenhum modelo de pacote ativo cadastrado.</p>
              <p className="text-xs mt-1 opacity-90">
                Cadastre primeiro um modelo de pacote no catálogo para poder vinculá-lo a{' '}
                {dogName}.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 mt-2">
            <Button variant="text" onPress={onClose}>
              Fechar
            </Button>
            <Button
              variant="filled"
              onPress={() => {
                onClose();
                navigate('/catalog/packages/create');
              }}
            >
              <Icon className="[--md-icon-size:18px]">Add</Icon>
              <span>Criar modelo de pacote</span>
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            mutation.mutate();
          }}
          noValidate
        >
          {mode === 'switch' && activePackage && (
            <div
              className="p-3 rounded-xl text-xs flex items-start gap-2"
              style={{
                backgroundColor: 'var(--md-sys-color-secondary-container)',
                color: 'var(--md-sys-color-on-secondary-container)',
              }}
            >
              <Icon className="[--md-icon-size:1.1rem] shrink-0 mt-0.5">Swap_Horiz</Icon>
              <span>
                Ao confirmar, o pacote atual (<strong>{activePackage.model_name}</strong>) será
                marcado como <strong>concluído</strong> e salvo no histórico do pet.
              </span>
            </div>
          )}

          {isEditPriceMode && activePackage ? (
            <div
              className="p-3 rounded-xl flex items-center justify-between gap-2"
              style={{ backgroundColor: 'var(--md-sys-color-surface-container-high)' }}
            >
              <div className="min-w-0">
                <span className="text-xs text-outline block">Modelo vinculado</span>
                <span className="font-semibold text-sm truncate block">
                  {activePackage.model_name}
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs text-outline block">Preço padrão</span>
                <span className="text-sm font-medium">
                  {formatBRL(activePackage.model_base_price)}/
                  {formatCycleUnit(activePackage.cycle_type)}
                </span>
              </div>
            </div>
          ) : (
            <Select
              label="Modelo de pacote"
              variant="outlined"
              selectedKey={selectedModelId}
              onSelectionChange={handleModelChange}
              isRequired
            >
              {activeModels.map((model) => (
                <SelectOption key={String(model.id)} textValue={model.name}>
                  <div className="flex items-center justify-between gap-4 w-full">
                    <span className="font-medium">{model.name}</span>
                    <span className="text-xs opacity-75">
                      {formatBRL(model.base_price)}/{formatCycleUnit(model.cycle_type)}
                    </span>
                  </div>
                </SelectOption>
              ))}
            </Select>
          )}

          {!isEditPriceMode && selectedModel && selectedModel.services.length > 0 && (
            <div
              className="p-3 rounded-xl flex flex-col gap-2"
              style={{ backgroundColor: 'var(--md-sys-color-surface-container-high)' }}
            >
              <span className="text-xs font-medium text-outline">
                Serviços incluídos neste modelo
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedModel.services.map((item) => (
                  <span
                    key={item.service_id}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium"
                    style={{
                      backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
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
            </div>
          )}

          {!isEditPriceMode && selectedModel && (
            <DateField
              label="Data de início do ciclo"
              value={startDate}
              onChange={setStartDate}
              helperText={
                selectedModel.cycle_type === 'visits'
                  ? `Ciclo regular com ${selectedModel.visits_quota ?? 1} vindas incluídas.`
                  : 'Ciclo mensal de 1 mês (4 a 5 vindas semanais conforme o calendário).'
              }
            />
          )}

          <div className="flex flex-col gap-1.5">
            <CurrencyField
              label={
                (isEditPriceMode ? activePackage?.cycle_type : selectedModel?.cycle_type) ===
                'visits'
                  ? 'Valor por ciclo para este pet'
                  : 'Valor mensal para este pet'
              }
              suffixText={`/${formatCycleUnit(
                isEditPriceMode ? activePackage?.cycle_type : selectedModel?.cycle_type
              )}`}
              value={priceText}
              onChange={(val) => {
                setPriceText(val);
                setPriceManuallyEdited(true);
                if (formError) setFormError(null);
              }}
              isRequired
            />

            {referenceBasePrice !== undefined && Math.abs(priceDiff) >= 0.01 && (
              <div className="flex items-center justify-between gap-2 text-xs px-1 flex-wrap">
                <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  Padrão: {formatBRL(referenceBasePrice)} (
                  {priceDiff < 0
                    ? `desconto de ${formatBRL(Math.abs(priceDiff))}`
                    : `acréscimo de ${formatBRL(priceDiff)}`}
                  )
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPriceText(formatDecimalInput(referenceBasePrice));
                    setPriceManuallyEdited(false);
                  }}
                  className="font-medium underline cursor-pointer"
                  style={{ color: 'var(--md-sys-color-primary)' }}
                >
                  Usar padrão
                </button>
              </div>
            )}
          </div>

          {formError && (
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium"
              style={{
                backgroundColor: 'var(--md-sys-color-error-container)',
                color: 'var(--md-sys-color-on-error-container)',
              }}
              role="alert"
            >
              <Icon className="[--md-icon-size:1.05rem] shrink-0">Error</Icon>
              <span>{formError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="text"
              type="button"
              onPress={onClose}
              isDisabled={mutation.isPending}
            >
              Cancelar
            </Button>
            <Button variant="filled" type="submit" isDisabled={mutation.isPending}>
              <span>{mutation.isPending ? 'Salvando...' : submitLabel}</span>
            </Button>
          </div>
        </form>
      )}
    </StylishDialog>
  );
}

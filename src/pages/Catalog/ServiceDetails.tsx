import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Button, Icon, IconButton, TextField } from 'actify';
import {
  addService,
  deleteService,
  getService,
  restoreService,
  saveService,
} from '@/common/services/catalogService';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { useSnackbar } from '@/common/contexts/SnackbarContext';
import CurrencyField from '@/components/Catalog/CurrencyField';
import IconPicker from '@/components/Catalog/IconPicker';
import StylishDialog from '@/components/StylishDialog';
import { formatBRL, formatDecimalInput, parseBRL } from '@/utils/currency';
import clsx from 'clsx';

export default function ServiceDetails({ createMode = false }: { createMode?: boolean }) {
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
  const [icon, setIcon] = React.useState(DEFAULT_SERVICE_ICON);
  const [formError, setFormError] = React.useState<string | null>(null);

  const serviceQuery = useQuery({
    queryKey: ['service', numericId],
    queryFn: () => (numericId !== undefined ? getService(numericId) : null),
    enabled: !createMode && numericId !== undefined && Number.isFinite(numericId),
  });

  React.useEffect(() => {
    if (createMode) {
      setName('');
      setPriceText('');
      setIcon(DEFAULT_SERVICE_ICON);
      setFormError(null);
      setEditMode(false);
    } else if (searchParams.has('edit')) {
      setEditMode(true);
    } else {
      setEditMode(false);
    }
  }, [createMode, searchParams, id]);

  React.useEffect(() => {
    if (!createMode && serviceQuery.data) {
      setName(serviceQuery.data.name);
      setPriceText(formatDecimalInput(serviceQuery.data.base_price));
      setIcon(serviceQuery.data.icon || DEFAULT_SERVICE_ICON);
      setFormError(null);
    }
  }, [createMode, serviceQuery.data, editMode]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['services'] });
    queryClient.invalidateQueries({ queryKey: ['service'] });
    queryClient.invalidateQueries({ queryKey: ['packageModels'] });
    queryClient.invalidateQueries({ queryKey: ['packageModel'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      const parsedPrice = parseBRL(priceText);

      if (!trimmedName) {
        throw new Error('Informe o nome do serviço.');
      }
      if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
        throw new Error('Informe um preço válido (maior ou igual a zero).');
      }

      if (createMode) {
        const createdId = await addService({
          name: trimmedName,
          icon,
          base_price: parsedPrice,
        });
        return { createdId };
      }

      await saveService({
        id: numericId,
        name: trimmedName,
        icon,
        base_price: parsedPrice,
      });
      return { createdId: numericId };
    },
    onSuccess: ({ createdId }) => {
      invalidateAll();
      setFormError(null);
      openSnackbar(
        createMode ? 'Serviço cadastrado com sucesso!' : 'Serviço atualizado com sucesso!',
        'success'
      );
      if (createMode && createdId !== undefined) {
        navigate(
          { pathname: `/catalog/services/view/${createdId}`, search: preservedSearch },
          { replace: true }
        );
      } else {
        setEditMode(false);
        navigate(
          { pathname: `/catalog/services/view/${numericId}`, search: preservedSearch },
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
      return deleteService(numericId);
    },
    onSuccess: (outcome) => {
      invalidateAll();
      setOpenDeleteDialog(false);
      if (outcome.archived) {
        openSnackbar(
          'Serviço arquivado pois está em uso em pacotes ou agendamentos.',
          'neutral'
        );
      } else {
        openSnackbar('Serviço excluído com sucesso.', 'success');
        navigate({ pathname: '/catalog/services', search: preservedSearch });
      }
    },
    onError: () => {
      setOpenDeleteDialog(false);
      openSnackbar('Não foi possível excluir o serviço.', 'error');
    },
  });

  const restoreMutation = useMutation({
    mutationFn: async () => {
      if (numericId === undefined) throw new Error('ID inválido');
      await restoreService(numericId);
    },
    onSuccess: () => {
      invalidateAll();
      openSnackbar('Serviço restaurado com sucesso!', 'success');
    },
    onError: () => {
      openSnackbar('Não foi possível restaurar o serviço.', 'error');
    },
  });

  const isFormMode = createMode || editMode;
  const data = serviceQuery.data;
  const isArchived = data?.status === 'archived';
  const previewPrice = parseBRL(priceText);
  const shouldShowUpdateDate =
    data?.update_date && data.update_date.valueOf() !== data?.register_date?.valueOf();

  if (isFormMode) {
    return (
      <div className="p-4 flex flex-col gap-4 max-w-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IconButton
              aria-label="Voltar"
              onPress={() => {
                if (createMode)
                  navigate({ pathname: '/catalog/services', search: preservedSearch });
                else {
                  setEditMode(false);
                  navigate(
                    {
                      pathname: `/catalog/services/view/${numericId}`,
                      search: preservedSearch,
                    },
                    { replace: true }
                  );
                }
              }}
            >
              <Icon>Arrow_Back</Icon>
            </IconButton>
            <h3 className="text-xl font-bold">
              {createMode ? 'Novo serviço' : 'Editar serviço'}
            </h3>
          </div>
        </div>

        {/* Pré-visualização ao vivo em Card MD3 */}
        <div
          className="p-4 flex items-center gap-4 rounded-xl"
          style={{ backgroundColor: 'var(--md-sys-color-surface-container-high)' }}
        >
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--md-sys-color-secondary-container)',
              color: 'var(--md-sys-color-on-secondary-container)',
            }}
          >
            <Icon className="[--md-icon-size:28px]">{icon || DEFAULT_SERVICE_ICON}</Icon>
          </div>
          <div className="min-w-0">
            <span
              className="text-xs uppercase tracking-wider font-medium block"
              style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
            >
              Pré-visualização
            </span>
            <p className="text-lg font-semibold truncate">
              {name.trim() || 'Nome do serviço'}
            </p>
            <p className="text-sm font-bold" style={{ color: 'var(--md-sys-color-primary)' }}>
              {formatBRL(Number.isNaN(previewPrice) ? 0 : previewPrice)}
            </p>
          </div>
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
        >
          <TextField
            label="Nome do serviço"
            variant="outlined"
            isRequired
            value={name}
            onChange={(val) => {
              setName(val);
              if (formError) setFormError(null);
            }}
            placeholder="Ex.: Banho completo, Tosa higiênica..."
          />

          <CurrencyField
            label="Preço avulso"
            value={priceText}
            onChange={(val) => {
              setPriceText(val);
              if (formError) setFormError(null);
            }}
            isRequired
          />

          <IconPicker value={icon} onChange={setIcon} />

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

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="text"
              type="button"
              onPress={() => {
                if (createMode)
                  navigate({ pathname: '/catalog/services', search: preservedSearch });
                else {
                  setEditMode(false);
                  navigate(
                    {
                      pathname: `/catalog/services/view/${numericId}`,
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
              navigate({ pathname: '/catalog/services', search: preservedSearch })
            }
          >
            <Icon>Arrow_Back</Icon>
          </IconButton>
          <h3 className="text-xl font-bold truncate">
            {serviceQuery.isPending ? 'Carregando...' : data?.name}
          </h3>
        </div>

        {serviceQuery.isSuccess && data && (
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
            <IconButton aria-label="Editar serviço" onPress={() => setEditMode(true)}>
              <Icon>Edit</Icon>
            </IconButton>
            <IconButton aria-label="Excluir serviço" onPress={() => setOpenDeleteDialog(true)}>
              <Icon>Delete</Icon>
            </IconButton>
          </div>
        )}
      </div>

      {data && (
        <div
          className="p-5 flex items-center gap-4 rounded-xl"
          style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
        >
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--md-sys-color-secondary-container)',
              color: 'var(--md-sys-color-on-secondary-container)',
            }}
          >
            <Icon className="[--md-icon-size:32px]">{data.icon || DEFAULT_SERVICE_ICON}</Icon>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl font-bold">{data.name}</span>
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
              className="text-lg font-semibold mt-1"
              style={{ color: 'var(--md-sys-color-primary)' }}
            >
              {formatBRL(data.base_price)}
            </p>
            <p
              className="text-xs mt-1"
              style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
            >
              Valor base para atendimento avulso e estimativa de pacotes.
            </p>
          </div>
        </div>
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
          Se este serviço nunca foi usado em pacotes ou agendamentos, ele será excluído
          permanentemente. Caso já esteja em uso, será apenas <strong>arquivado</strong> para
          preservar o histórico.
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

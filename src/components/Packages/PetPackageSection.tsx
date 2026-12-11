import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Button, Icon } from 'actify';
import IPet from '@/common/interfaces/IPet';
import {
  completePetPackage,
  deletePetPackage,
  getPetPackages,
} from '@/common/services/petPackageService';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { formatBRL, formatFrequencyUnit } from '@/utils/currency';
import { useSnackbar } from '@/common/contexts/SnackbarContext';
import StylishDialog from '@/components/StylishDialog';
import PetPackageDialog, { PetPackageDialogMode } from './PetPackageDialog';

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

  const openPackageDialog = (mode: PetPackageDialogMode, legacyPrice = false) => {
    setUseLegacyPrice(legacyPrice);
    setDialogMode(mode);
    setDialogOpen(true);
  };

  const dogId = pet.id ?? '';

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

  const invalidatePackageQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['petPackages', dogId] });
    queryClient.invalidateQueries({ queryKey: ['packageModelPets'] });
    queryClient.invalidateQueries({ queryKey: ['packageModels'] });
  };

  const completeMutation = useMutation({
    mutationFn: async () => {
      if (!activePackage) return;
      await completePetPackage(activePackage.id);
    },
    onSuccess: () => {
      invalidatePackageQueries();
      setOpenCompleteDialog(false);
      openSnackbar('Ciclo do pacote concluído e salvo no histórico.', 'success');
    },
    onError: (err: Error) => {
      setOpenCompleteDialog(false);
      openSnackbar(err.message || 'Erro ao concluir pacote.', 'error');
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

  return (
    <div className="rounded-lg p-4 flex flex-col gap-4" style={boxesStyle}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <h6 className="font-semibold text-lg">Pacote & Mensalidade</h6>
          {activePackage && (
            <span
              className="px-2.5 py-0.5 text-xs font-semibold rounded-full select-none"
              style={{
                backgroundColor: 'var(--md-sys-color-primary-container)',
                color: 'var(--md-sys-color-on-primary-container)',
              }}
            >
              Ativo
            </span>
          )}
        </div>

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
          className="p-4 rounded-xl flex flex-col gap-3"
          style={{ backgroundColor: 'var(--md-sys-color-surface-container-lowest)' }}
        >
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

              {activePackage.start_date && (
                <span className="text-xs text-outline block mt-0.5">
                  Iniciado em {activePackage.start_date.toLocaleDateString()}
                </span>
              )}
            </div>

            <div className="text-left sm:text-right">
              <p
                className="text-xl font-bold leading-tight"
                style={{ color: 'var(--md-sys-color-primary)' }}
              >
                {formatBRL(activePackage.price)}
                <span className="text-xs font-normal opacity-80">/mês</span>
              </p>
              {isCustomPrice && (
                <span className="text-[11px] text-outline block">
                  Valor personalizado (padrão: {formatBRL(activePackage.model_base_price)})
                </span>
              )}
            </div>
          </div>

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

          <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-outline-variant/50">
            <Button variant="tonal" onPress={() => openPackageDialog('edit-price')}>
              <Icon className="[--md-icon-size:18px]">Edit</Icon>
              <span>Editar valor</span>
            </Button>
            <Button variant="outlined" onPress={() => openPackageDialog('switch')}>
              <Icon className="[--md-icon-size:18px]">Swap_Horiz</Icon>
              <span>Trocar pacote</span>
            </Button>
            <Button variant="text" onPress={() => setOpenCompleteDialog(true)}>
              <Icon className="[--md-icon-size:18px]">Task_Alt</Icon>
              <span>Concluir ciclo</span>
            </Button>
            <Button
              variant="text"
              onPress={() => setOpenDeleteDialog(true)}
              style={{ color: 'var(--md-sys-color-error)' }}
            >
              <Icon className="[--md-icon-size:18px]">Link_Off</Icon>
              <span>Remover vínculo</span>
            </Button>
          </div>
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
                    <strong>{formatBRL(pet.default_pack_price!)}/mês</strong>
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
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--md-sys-color-surface-variant)',
                        color: 'var(--md-sys-color-on-surface-variant)',
                      }}
                    >
                      Concluído
                    </span>
                  </div>
                  <span className="text-xs text-outline block mt-0.5">
                    {item.start_date ? item.start_date.toLocaleDateString() : '—'}
                    {' → '}
                    {item.end_date ? item.end_date.toLocaleDateString() : '—'}
                  </span>
                </div>

                <span className="text-sm font-semibold shrink-0">
                  {formatBRL(item.price)}
                  <span className="text-xs font-normal opacity-75">/mês</span>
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

      {/* Confirm Complete Cycle */}
      <StylishDialog open={openCompleteDialog} onClose={() => setOpenCompleteDialog(false)}>
        <h6 className="text-lg font-bold">Concluir pacote atual?</h6>
        <p className="mt-2 text-sm">
          O pacote <strong>{activePackage?.model_name}</strong> de {pet.name} será marcado como
          concluído e ficará registrado no histórico do pet.
        </p>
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

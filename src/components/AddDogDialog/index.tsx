import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDog, getBreeds } from '@/common/services/dogService';
import { getOwners } from '@/common/services/ownerService';
import { getPackageModels } from '@/common/services/catalogService';
import { assignPetPackage } from '@/common/services/petPackageService';
import React, { useState } from 'react';
import { v4 as uuid4 } from 'uuid';
import styles from './AddDogDialog.module.css';
import IOwner from '@/common/interfaces/IOwner';
import IPet from '@/common/interfaces/IPet';
import IPackageModel from '@/common/interfaces/IPackageModel';
import { useNavigate } from 'react-router';
import { Button, Icon, Radio, RadioGroup, Select, SelectOption, TextField } from 'actify';
import StylishDialog from '@/components/StylishDialog';
import PetPhotoPicker from '@/components/PetPhotoPicker';
import CurrencyField from '@/components/Catalog/CurrencyField';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import {
  formatBRL,
  formatDecimalInput,
  formatFrequencyUnit,
  parseBRL,
} from '@/utils/currency';
import { useSnackbar } from '@/common/contexts/SnackbarContext';

const ADD_OWNER_KEY = '__add_owner__';

interface AddDogDialogProps {
  open: boolean;
  onClose: () => void;
  initialOwnerId?: string;
  initialOwnerName?: string;
}

export default function AddDogDialog({
  open,
  onClose,
  initialOwnerId,
  initialOwnerName,
}: AddDogDialogProps) {
  const isOwnerLocked = Boolean(initialOwnerId);

  const [dogName, setDogName] = useState('');
  const [dogOwner, setDogOwner] = useState(initialOwnerId ?? '');
  const [dogBreed, setDogBreed] = useState('');
  const [dogGender, setDogGender] = useState('');
  const [picturePath, setPicturePath] = useState<string | null>(null);

  // Optional fields
  const [showMoreInfo, setShowMoreInfo] = useState(false);
  const [birthday, setBirthday] = useState('');
  const [isPackage, setIsPackage] = useState<'no' | 'yes'>('no');
  const [selectedPackageModelId, setSelectedPackageModelId] = useState('');
  const [packPrice, setPackPrice] = useState('');
  const [priceManuallyEdited, setPriceManuallyEdited] = useState(false);
  const [notes, setNotes] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const optionalSectionRef = React.useRef<HTMLDivElement>(null);

  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { openSnackbar } = useSnackbar();

  const breedsQuery = useQuery({
    queryKey: ['breeds'],
    queryFn: getBreeds,
  });

  const ownersQuery = useQuery({
    queryKey: ['owners'],
    queryFn: () => getOwners({ onlyIdAndName: true }),
  });

  const packageModelsQuery = useQuery({
    queryKey: ['packageModels', { includeArchived: false, searchQuery: null }],
    queryFn: () => getPackageModels({ includeArchived: false }),
    enabled: open,
  });

  const activePackageModels = packageModelsQuery.data ?? [];
  const selectedPackageModel: IPackageModel | undefined = React.useMemo(
    () => activePackageModels.find((m) => String(m.id) === selectedPackageModelId),
    [activePackageModels, selectedPackageModelId]
  );

  const resetForm = React.useCallback(() => {
    setDogName('');
    setDogOwner(initialOwnerId ?? '');
    setDogBreed('');
    setDogGender('');
    setPicturePath(null);
    setShowMoreInfo(false);
    setBirthday('');
    setIsPackage('no');
    setSelectedPackageModelId('');
    setPackPrice('');
    setPriceManuallyEdited(false);
    setNotes('');
    setFormError(null);
  }, [initialOwnerId]);

  React.useEffect(() => {
    if (open) {
      setDogOwner(initialOwnerId ?? '');
      setFormError(null);
    }
  }, [open, initialOwnerId]);

  React.useEffect(() => {
    if (showMoreInfo) {
      requestAnimationFrame(() => {
        optionalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }, [showMoreInfo]);

  const handleClose = () => {
    if (mutation.isPending) return;
    resetForm();
    onClose();
  };

  const mutation = useMutation({
    mutationFn: async (payload: {
      pet: IPet;
      packageLink?: { model_id: number; price: number };
    }) => {
      await addDog(payload.pet);
      if (payload.packageLink && payload.pet.id) {
        try {
          await assignPetPackage({
            dog_id: payload.pet.id,
            model_id: payload.packageLink.model_id,
            price: payload.packageLink.price,
          });
        } catch (err) {
          console.error('Error linking package to newly created pet:', err);
          return { packageLinkFailed: true };
        }
      }
      return { packageLinkFailed: false };
    },
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['dogos'] });
      const ownerId = variables.pet.owners?.[0]?.id;
      if (ownerId) {
        queryClient.invalidateQueries({ queryKey: ['ownerDogs', ownerId] });
      }
      if (variables.packageLink) {
        queryClient.invalidateQueries({ queryKey: ['petPackages', variables.pet.id] });
        queryClient.invalidateQueries({ queryKey: ['packageModelPets'] });
        queryClient.invalidateQueries({ queryKey: ['packageModels'] });
      }
      if (result.packageLinkFailed) {
        openSnackbar(
          `"${variables.pet.name}" foi cadastrado, mas não foi possível vincular o pacote. Tente vincular na tela do pet.`,
          'neutral'
        );
      } else {
        openSnackbar(`"${variables.pet.name}" cadastrado com sucesso!`, 'success');
      }
      resetForm();
      onClose();
    },
    onError: (err) => {
      console.error('Error creating pet:', err);
      openSnackbar('Erro ao cadastrar pet. Tente novamente.', 'error');
    },
  });

  const getBreedName = (breedId: number) => {
    if (!breedsQuery.data) return 'N/A';
    return breedsQuery.data.find((b: any) => b.id === breedId)?.name ?? 'N/A';
  };

  const resolvedOwner = React.useMemo(() => {
    const targetId = initialOwnerId ?? dogOwner;
    if (!targetId) return undefined;
    const found = ownersQuery.data?.find((o: IOwner) => o.id === targetId);
    if (found) return { id: found.id, name: found.name };
    if (initialOwnerId && initialOwnerName) {
      return { id: initialOwnerId, name: initialOwnerName };
    }
    return undefined;
  }, [initialOwnerId, initialOwnerName, dogOwner, ownersQuery.data]);

  const optionalFilledCount = React.useMemo(() => {
    let count = 0;
    if (birthday) count += 1;
    if (isPackage === 'yes') count += 1;
    if (notes.trim()) count += 1;
    return count;
  }, [birthday, isPackage, notes]);

  const todayIso = React.useMemo(() => new Date().toISOString().split('T')[0], []);

  const handleAdd = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = dogName.trim();
    const effectiveOwnerId = initialOwnerId ?? dogOwner;

    if (!trimmedName) {
      setFormError('Informe o nome do pet.');
      return;
    }
    if (!effectiveOwnerId) {
      setFormError('Selecione um tutor/dono para o pet.');
      return;
    }
    if (!dogBreed) {
      setFormError('Selecione a raça do pet.');
      return;
    }
    if (!dogGender) {
      setFormError('Selecione o sexo do pet.');
      return;
    }

    let packageLink: { model_id: number; price: number } | undefined;
    if (isPackage === 'yes') {
      const modelIdNum = Number(selectedPackageModelId);
      if (!selectedPackageModelId || !Number.isFinite(modelIdNum)) {
        setShowMoreInfo(true);
        setFormError('Selecione um modelo de pacote para o pet.');
        return;
      }

      const value = parseBRL(packPrice);
      if (Number.isNaN(value) || value < 0) {
        setShowMoreInfo(true);
        setFormError('Informe um valor válido para o pacote.');
        return;
      }

      packageLink = { model_id: modelIdNum, price: value };
    }

    const breedIdNum = parseInt(dogBreed, 10);
    const ownerInfo = resolvedOwner ?? { id: effectiveOwnerId, name: initialOwnerName ?? '' };

    const newDog: IPet = {
      id: uuid4(),
      name: trimmedName,
      gender: dogGender,
      breed_id: breedIdNum,
      breed_name: getBreedName(breedIdNum),
      owners: [ownerInfo],
      status: 'active',
      birthday: birthday || null,
      default_pack_price: null,
      notes: notes.trim() ? notes.trim() : null,
      picture_path: picturePath,
    };

    mutation.mutate({ pet: newDog, packageLink });
  };

  const hasOwners = (ownersQuery.data?.length ?? 0) > 0;
  const isLoadingData = ownersQuery.isPending || breedsQuery.isPending;
  const hasLoadError = ownersQuery.isError || breedsQuery.isError;

  return (
    <StylishDialog
      open={open}
      onClose={handleClose}
      className="max-w-[92%] w-full sm:max-w-[560px] lg:max-w-[620px] p-5"
    >
      {isLoadingData ? (
        <div className="py-10 text-center text-sm text-outline">Carregando dados...</div>
      ) : hasLoadError ? (
        <div className="py-8 flex flex-col items-center gap-3 text-center">
          <p className="text-sm text-error">Não foi possível carregar donos e raças.</p>
          <div className="flex gap-2">
            <Button variant="text" onPress={handleClose}>
              Fechar
            </Button>
            <Button
              variant="tonal"
              onPress={() => {
                ownersQuery.refetch();
                breedsQuery.refetch();
              }}
            >
              Tentar novamente
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleAdd} method="POST" className={styles.formContainer} noValidate>
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <Icon
                className="[--md-icon-size:1.35rem]"
                style={{ color: 'var(--md-sys-color-primary)' }}
              >
                Pets
              </Icon>
              <h2 className="text-xl font-semibold">Cadastrar pet</h2>
            </div>
          </div>

          <div className={styles.scrollArea}>
            {/* Empty owners hint when not locked */}
            {!isOwnerLocked && !hasOwners && (
              <div
                className="flex items-center justify-between gap-3 p-3 rounded-xl text-xs"
                style={{
                  backgroundColor: 'var(--md-sys-color-secondary-container)',
                  color: 'var(--md-sys-color-on-secondary-container)',
                }}
              >
                <div className="flex items-center gap-2">
                  <Icon className="[--md-icon-size:1.15rem] shrink-0">Info</Icon>
                  <span>
                    Nenhum dono cadastrado ainda. Cadastre um dono para vincular ao pet.
                  </span>
                </div>
                <Button
                  variant="text"
                  onPress={() => {
                    handleClose();
                    navigate('/owners/create');
                  }}
                >
                  Cadastrar
                </Button>
              </div>
            )}

            {/* Identification: Photo + Name + Owner */}
            <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
              <PetPhotoPicker
                value={picturePath}
                name={dogName}
                editable
                size="sm"
                onChange={setPicturePath}
              />

              <div className="flex flex-col gap-3 grow w-full">
                <TextField
                  value={dogName}
                  name="dog_name"
                  onChange={(value) => {
                    setDogName(value);
                    if (formError) setFormError(null);
                  }}
                  variant="outlined"
                  label="Nome do Pet"
                  isRequired
                />

                {isOwnerLocked ? (
                  <div
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-outline-variant select-none"
                    style={{
                      backgroundColor: 'var(--md-sys-color-surface-container)',
                    }}
                    title="Dono definido automaticamente"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className="[--md-icon-size:1.2rem] shrink-0"
                        style={{ color: 'var(--md-sys-color-primary)' }}
                      >
                        Person
                      </Icon>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[11px] text-outline leading-tight">
                          Tutor / Dono
                        </span>
                        <span className="text-sm font-medium truncate">
                          {resolvedOwner?.name || initialOwnerName || 'Dono selecionado'}
                        </span>
                      </div>
                    </div>
                    <Icon
                      className="[--md-icon-size:1.05rem] text-outline shrink-0"
                      aria-label="Campo bloqueado"
                    >
                      Lock
                    </Icon>
                  </div>
                ) : (
                  <Select
                    label="Tutor / Dono"
                    selectedKey={dogOwner}
                    onSelectionChange={(key) => {
                      if (key === ADD_OWNER_KEY) {
                        handleClose();
                        navigate('/owners/create');
                        return;
                      }
                      setDogOwner(key?.toString() ?? '');
                      if (formError) setFormError(null);
                    }}
                    variant="outlined"
                    name="dog_owner"
                    isRequired
                  >
                    <SelectOption key={ADD_OWNER_KEY} textValue="Adicionar novo dono">
                      <div
                        className="flex items-center gap-1.5 font-medium"
                        style={{ color: 'var(--md-sys-color-primary)' }}
                      >
                        <Icon className="[--md-icon-size:1.1rem]">Add</Icon>
                        <span>Adicionar novo dono</span>
                      </div>
                    </SelectOption>
                    <>
                      {ownersQuery.data?.map((owner: IOwner) => (
                        <SelectOption key={owner.id} textValue={owner.name}>
                          {owner.name}
                        </SelectOption>
                      ))}
                    </>
                  </Select>
                )}
              </div>
            </div>

            {/* Profile: Breed + Gender */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                variant="outlined"
                name="dog_breed"
                label="Raça"
                selectedKey={dogBreed}
                onSelectionChange={(key) => {
                  setDogBreed(key?.toString() ?? '');
                  if (formError) setFormError(null);
                }}
                isRequired
              >
                {breedsQuery.data?.map((b: { id: number; name: string }) => (
                  <SelectOption key={b.id.toString()} textValue={b.name}>
                    {b.name}
                  </SelectOption>
                ))}
              </Select>

              <Select
                label="Sexo"
                selectedKey={dogGender}
                onSelectionChange={(key) => {
                  setDogGender(key?.toString() ?? '');
                  if (formError) setFormError(null);
                }}
                variant="outlined"
                name="dog_gender"
                isRequired
              >
                <SelectOption key="male">Macho</SelectOption>
                <SelectOption key="female">Fêmea</SelectOption>
              </Select>
            </div>

            {/* Collapsible Optional Section */}
            <div
              ref={optionalSectionRef}
              className="rounded-xl border border-outline-variant overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setShowMoreInfo((prev) => !prev)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium cursor-pointer transition-colors hover:bg-surface-container/60 select-none"
                aria-expanded={showMoreInfo}
              >
                <div className="flex items-center gap-2">
                  <span>Mais informações (opcional)</span>
                  {optionalFilledCount > 0 && (
                    <span
                      className="px-2 py-0.5 text-[11px] font-semibold rounded-full"
                      style={{
                        backgroundColor: 'var(--md-sys-color-primary-container)',
                        color: 'var(--md-sys-color-on-primary-container)',
                      }}
                    >
                      {optionalFilledCount}
                    </span>
                  )}
                </div>
                <Icon className="[--md-icon-size:1.25rem] text-outline">
                  {showMoreInfo ? 'Expand_Less' : 'Expand_More'}
                </Icon>
              </button>

              {showMoreInfo && (
                <div
                  className="px-3.5 pb-3.5 pt-2 flex flex-col gap-3 border-t border-outline-variant"
                  style={{
                    backgroundColor: 'var(--md-sys-color-surface-container-low, transparent)',
                  }}
                >
                  {/* Birthday */}
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="add-dog-birthday"
                      className="text-xs font-medium text-outline select-none"
                    >
                      Data de Nascimento
                    </label>
                    <input
                      id="add-dog-birthday"
                      type="date"
                      max={todayIso}
                      value={birthday}
                      onChange={(e) => setBirthday(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-outline bg-transparent text-on-surface focus:outline-none focus:border-primary text-sm"
                    />
                  </div>

                  {/* Package & Billing */}
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-outline select-none">
                      Pacote & Mensalidade
                    </span>
                    <RadioGroup
                      name="isFromAPackage"
                      aria-label="Faz parte de um pacote?"
                      className={styles.radios}
                      orientation="horizontal"
                      value={isPackage}
                      onChange={(value) => {
                        setIsPackage(value as 'no' | 'yes');
                        if (value === 'no') {
                          setSelectedPackageModelId('');
                          setPackPrice('');
                          setPriceManuallyEdited(false);
                        }
                        if (formError) setFormError(null);
                      }}
                    >
                      <Radio value="no">Não</Radio>
                      <Radio value="yes">Sim</Radio>
                    </RadioGroup>

                    {isPackage === 'yes' && (
                      <div className="flex flex-col gap-2.5 mt-1">
                        {packageModelsQuery.isPending ? (
                          <span className="text-xs text-outline">
                            Carregando modelos de pacote...
                          </span>
                        ) : activePackageModels.length === 0 ? (
                          <div
                            className="flex items-center justify-between gap-3 p-3 rounded-xl text-xs"
                            style={{
                              backgroundColor: 'var(--md-sys-color-secondary-container)',
                              color: 'var(--md-sys-color-on-secondary-container)',
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <Icon className="[--md-icon-size:1.15rem] shrink-0">Info</Icon>
                              <span>
                                Nenhum modelo de pacote ativo cadastrado. Crie um modelo no
                                catálogo primeiro.
                              </span>
                            </div>
                            <Button
                              variant="text"
                              type="button"
                              onPress={() => {
                                handleClose();
                                navigate('/catalog/packages/create');
                              }}
                            >
                              Criar
                            </Button>
                          </div>
                        ) : (
                          <>
                            <Select
                              label="Modelo de pacote"
                              variant="outlined"
                              selectedKey={selectedPackageModelId}
                              onSelectionChange={(key) => {
                                const nextId = key?.toString() ?? '';
                                setSelectedPackageModelId(nextId);
                                if (formError) setFormError(null);
                                const model = activePackageModels.find(
                                  (m) => String(m.id) === nextId
                                );
                                if (model && (!priceManuallyEdited || !packPrice.trim())) {
                                  setPackPrice(formatDecimalInput(model.base_price));
                                }
                              }}
                              isRequired
                            >
                              {activePackageModels.map((model) => (
                                <SelectOption key={String(model.id)} textValue={model.name}>
                                  <div className="flex items-center justify-between gap-4 w-full">
                                    <span>{model.name}</span>
                                    <span className="text-xs opacity-75">
                                      {formatBRL(model.base_price)}/mês
                                    </span>
                                  </div>
                                </SelectOption>
                              ))}
                            </Select>

                            {selectedPackageModel &&
                              selectedPackageModel.services.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {selectedPackageModel.services.map((item) => (
                                    <span
                                      key={item.service_id}
                                      className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-medium"
                                      style={{
                                        backgroundColor:
                                          'var(--md-sys-color-surface-container)',
                                        color: 'var(--md-sys-color-on-surface-variant)',
                                      }}
                                    >
                                      <Icon className="[--md-icon-size:13px]">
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

                            <CurrencyField
                              label="Valor do pacote (mensal)"
                              suffixText="/mês"
                              value={packPrice}
                              onChange={(val) => {
                                setPackPrice(val);
                                setPriceManuallyEdited(true);
                                if (formError) setFormError(null);
                              }}
                              isRequired
                            />
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Notes */}
                  <TextField
                    label="Observações"
                    type="textarea"
                    value={notes}
                    onChange={(val) => setNotes(val)}
                    variant="outlined"
                  />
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
          </div>

          <div className="flex items-center justify-end gap-2 mt-4 pt-2 border-t border-outline-variant/50">
            <Button variant="text" onPress={handleClose} isDisabled={mutation.isPending}>
              Cancelar
            </Button>
            <Button variant="tonal" type="submit" isDisabled={mutation.isPending}>
              {mutation.isPending ? 'Cadastrando...' : 'Cadastrar'}
            </Button>
          </div>
        </form>
      )}
    </StylishDialog>
  );
}

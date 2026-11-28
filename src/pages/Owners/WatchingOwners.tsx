import { useQuery } from '@tanstack/react-query';
import { Button, Divider, Icon } from 'actify';
import { getOwners } from '@/common/services/ownerService';
import OwnersList from '@/components/OwnersList';
import EmptyState from '@/components/EmptyState';
import SearchBar from '@/components/Searchbar';
import { Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import React from 'react';

export default function WatchingOwners() {
  const [searchValue, setSearchValue] = React.useState('');
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = React.useState(false);
  const [createMode, setCreateMode] = React.useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const detailsRef = React.useRef(null);
  const searchQuery = searchParams.get('search');

  React.useEffect(() => {
    setSearchValue(searchQuery || '');
  }, [searchQuery]);

  const ownersQuery = useQuery({
    queryKey: ['owneros', searchQuery],
    queryFn: () => getOwners({ searchInput: searchQuery }),
  });

  const clearSearch = React.useCallback(() => {
    setSearchValue('');
    navigate({ search: undefined });
  }, [navigate]);

  React.useEffect(() => {
    if (location.pathname.includes('/view/')) setViewMode(true);
    else setViewMode(false);
    if (location.pathname.includes('/create')) setCreateMode(true);
    else setCreateMode(false);
  }, [location.pathname]);

  const handleSubmit = React.useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();

      const trimmedValue = searchValue.trim();
      navigate(
        trimmedValue !== '' ? { search: `?search=${trimmedValue}` } : { search: undefined }
      );
    },
    [searchValue]
  );

  return (
    <>
      <div className="flex h-full text-on-surface">
        <div
          className={`grow-1 flex-col ${viewMode || createMode ? 'hidden md:flex' : 'flex'}`}
        >
          <div className="flex items-center justify-between mx-4 mt-4">
            <h2 className="text-2xl font-bold">Donos</h2>
            <Button
              variant="outlined"
              style={{ paddingInlineStart: '1rem' }}
              isDisabled={createMode}
              onPress={() => navigate('create')}
            >
              <Icon className={'[--md-icon-size:1.2rem]'}>Add</Icon>
              <span className="text-md">Adicionar dono</span>
            </Button>
          </div>
          <SearchBar
            placeholder="Pesquise por donos"
            className="mx-4 mt-2"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onSubmit={handleSubmit}
          />
          {ownersQuery.isPending ? (
            <div className="grow flex items-center justify-center text-sm text-outline">
              Carregando donos...
            </div>
          ) : ownersQuery.isError ? (
            <EmptyState
              icon="Error_Outline"
              title="Não foi possível carregar os donos"
              description="Ocorreu um problema ao buscar a lista de tutores."
              action={{
                label: 'Tentar novamente',
                icon: 'Refresh',
                onPress: () => ownersQuery.refetch(),
              }}
            />
          ) : ownersQuery.data.length === 0 ? (
            searchQuery ? (
              <EmptyState
                icon="Search_Off"
                title={`Nenhum dono encontrado para "${searchQuery}"`}
                description="Verifique o termo pesquisado ou limpe a busca para ver todos os donos."
                action={{
                  label: 'Limpar busca',
                  icon: 'Close',
                  onPress: clearSearch,
                }}
              />
            ) : (
              <EmptyState
                icon="Group"
                title="Nenhum dono cadastrado"
                description="Cadastre o primeiro tutor para vincular seus pets e manter os contatos organizados."
                action={{
                  label: 'Adicionar dono',
                  icon: 'Add',
                  onPress: () => navigate('create'),
                }}
              />
            )
          ) : (
            <OwnersList
              owners={ownersQuery.data}
              nextFocusRef={detailsRef}
              search={searchQuery?.trim()}
            />
          )}
        </div>
        <div className={`h-full hidden ${(viewMode || createMode) && 'md:block'}`}>
          <Divider orientation="vertical" />
        </div>
        <section
          ref={detailsRef}
          className={`peer/secou w-full h-full overflow-y-auto box-border
            md:w-[60%] outline-0 ${viewMode || createMode ? 'block' : 'hidden'}`}
        >
          <Outlet />
        </section>
      </div>
    </>
  );
}

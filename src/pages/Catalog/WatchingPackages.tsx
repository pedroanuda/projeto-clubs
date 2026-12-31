import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, ChipGroup, ChipItem, Divider, Icon } from 'actify';
import { Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { getPackageModels } from '@/common/services/catalogService';
import SearchBar from '@/components/Searchbar';
import EmptyState from '@/components/EmptyState';
import PackageCard from '@/components/Catalog/PackageCard';

export default function WatchingPackages() {
  const [searchValue, setSearchValue] = React.useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { id: selectedId } = useParams();

  const searchQuery = searchParams.get('search');
  const filterMode = searchParams.get('filter') === 'all' ? 'all' : 'active';
  const includeArchived = filterMode === 'all';

  const isDetailOpen =
    location.pathname.includes('/view/') || location.pathname.includes('/create');
  const isCreateMode = location.pathname.includes('/create');
  const isFormMode = isCreateMode || searchParams.has('edit');

  React.useEffect(() => {
    setSearchValue(searchQuery || '');
  }, [searchQuery]);

  const packagesQuery = useQuery({
    queryKey: ['packageModels', { includeArchived, searchQuery }],
    queryFn: () => getPackageModels({ includeArchived, search: searchQuery }),
  });

  const handleSubmit = React.useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = searchValue.trim();
      const next = new URLSearchParams(searchParams);
      if (trimmed) next.set('search', trimmed);
      else next.delete('search');
      setSearchParams(next);
    },
    [searchValue, searchParams, setSearchParams]
  );

  const clearSearch = React.useCallback(() => {
    setSearchValue('');
    const next = new URLSearchParams(searchParams);
    next.delete('search');
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  const handleFilterChange = (keys: 'all' | Set<React.Key>) => {
    if (keys === 'all') return;
    const selected = Array.from(keys)[0];
    const next = new URLSearchParams(searchParams);
    if (selected === 'all') next.set('filter', 'all');
    else next.delete('filter');
    setSearchParams(next);
  };

  return (
    <div className="flex h-full text-on-surface">
      <div
        className={`grow flex-col min-w-0 ${
          isFormMode ? 'hidden xl:flex' : isDetailOpen ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mx-4 mt-4">
          <h3 className="text-lg font-semibold">Modelos de pacote</h3>
          <Button
            variant="filled"
            isDisabled={isCreateMode}
            onPress={() => navigate({ pathname: 'create', search: location.search })}
          >
            <Icon className="[--md-icon-size:1.2rem]">Add</Icon>
            <span>Adicionar pacote</span>
          </Button>
        </div>

        <SearchBar
          className="mt-3 mx-4"
          placeholder="Pesquisar pacote..."
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          onSubmit={handleSubmit}
        />

        <div className="mx-4 mt-2 pb-3">
          <ChipGroup
            aria-label="Filtrar pacotes"
            selectionMode="single"
            selectedKeys={[filterMode]}
            onSelectionChange={handleFilterChange}
          >
            <ChipItem key="active">Ativos</ChipItem>
            <ChipItem key="all">Incluir arquivados</ChipItem>
          </ChipGroup>
        </div>

        {packagesQuery.isPending ? (
          <div className="grow flex items-center justify-center text-sm text-outline">
            Carregando pacotes...
          </div>
        ) : packagesQuery.isError ? (
          <EmptyState
            icon="Error_Outline"
            title="Não foi possível carregar os pacotes"
            description="Ocorreu um problema ao buscar os modelos de pacote."
            action={{
              label: 'Tentar novamente',
              icon: 'Refresh',
              onPress: () => packagesQuery.refetch(),
            }}
          />
        ) : packagesQuery.data.length === 0 ? (
          searchQuery ? (
            <EmptyState
              icon="Search_Off"
              title={`Nenhum pacote encontrado para "${searchQuery}"`}
              description="Tente outro termo ou limpe a busca para ver todos os pacotes."
              action={{
                label: 'Limpar busca',
                icon: 'Close',
                onPress: clearSearch,
              }}
            />
          ) : (
            <EmptyState
              icon="inventory_2"
              title="Nenhum modelo de pacote cadastrado"
              description="Combine serviços com quantidade e frequência para criar planos mensais para seus clientes."
              action={{
                label: 'Adicionar pacote',
                icon: 'Add',
                onPress: () => navigate({ pathname: 'create', search: location.search }),
              }}
            />
          )
        ) : (
          <div className="flex flex-col gap-2.5 px-4 pb-4 overflow-y-auto grow">
            {packagesQuery.data.map((pkg) => (
              <PackageCard
                key={pkg.id}
                pkg={pkg}
                selected={String(pkg.id) === selectedId}
                onClick={() =>
                  navigate({ pathname: `view/${pkg.id}`, search: location.search })
                }
                onEditClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set('edit', '');
                  navigate({
                    pathname: `view/${pkg.id}`,
                    search: `?${next.toString()}`,
                  });
                }}
              />
            ))}
          </div>
        )}
      </div>

      <div
        className={`h-full hidden ${
          isFormMode ? 'xl:block' : isDetailOpen ? 'md:block' : ''
        }`}
      >
        <Divider orientation="vertical" />
      </div>

      <section
        className={`w-full h-full overflow-y-auto box-border outline-0 ${
          isFormMode
            ? 'xl:w-[65%] xl:shrink-0'
            : 'md:w-[58%] md:shrink-0'
        } ${isDetailOpen ? 'block' : 'hidden'}`}
      >
        <Outlet />
      </section>
    </div>
  );
}

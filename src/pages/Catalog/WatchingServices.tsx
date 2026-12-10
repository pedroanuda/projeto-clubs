import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, ChipGroup, ChipItem, Divider, Icon } from 'actify';
import { Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { getServices } from '@/common/services/catalogService';
import SearchBar from '@/components/Searchbar';
import EmptyState from '@/components/EmptyState';
import ServiceCard from '@/components/Catalog/ServiceCard';

export default function WatchingServices() {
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

  React.useEffect(() => {
    setSearchValue(searchQuery || '');
  }, [searchQuery]);

  const servicesQuery = useQuery({
    queryKey: ['services', { includeArchived, searchQuery }],
    queryFn: () => getServices({ includeArchived, search: searchQuery }),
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
      <div className={`grow flex-col min-w-0 ${isDetailOpen ? 'hidden md:flex' : 'flex'}`}>
        <div className="flex items-center justify-between gap-2 mx-4 mt-4">
          <h3 className="text-lg font-semibold">Serviços avulsos</h3>
          <Button
            variant="filled"
            isDisabled={isCreateMode}
            onPress={() => navigate({ pathname: 'create', search: location.search })}
          >
            <Icon className="[--md-icon-size:1.2rem]">Add</Icon>
            <span>Adicionar serviço</span>
          </Button>
        </div>

        <SearchBar
          className="mt-3 mx-4"
          placeholder="Pesquisar serviço..."
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          onSubmit={handleSubmit}
        />

        <div className="mx-4 mt-2">
          <ChipGroup
            aria-label="Filtrar serviços"
            selectionMode="single"
            selectedKeys={[filterMode]}
            onSelectionChange={handleFilterChange}
          >
            <ChipItem key="active">Ativos</ChipItem>
            <ChipItem key="all">Incluir arquivados</ChipItem>
          </ChipGroup>
        </div>

        {servicesQuery.isPending ? (
          <div className="grow flex items-center justify-center text-sm text-outline">
            Carregando serviços...
          </div>
        ) : servicesQuery.isError ? (
          <EmptyState
            icon="Error_Outline"
            title="Não foi possível carregar os serviços"
            description="Ocorreu um problema ao buscar os serviços cadastrados."
            action={{
              label: 'Tentar novamente',
              icon: 'Refresh',
              onPress: () => servicesQuery.refetch(),
            }}
          />
        ) : servicesQuery.data.length === 0 ? (
          searchQuery ? (
            <EmptyState
              icon="Search_Off"
              title={`Nenhum serviço encontrado para "${searchQuery}"`}
              description="Tente outro termo ou limpe a busca para ver todos os serviços."
              action={{
                label: 'Limpar busca',
                icon: 'Close',
                onPress: clearSearch,
              }}
            />
          ) : (
            <EmptyState
              icon="content_cut"
              title="Nenhum serviço cadastrado"
              description="Cadastre os serviços oferecidos pelo seu banho e tosa (como Banho, Tosa, Hidratação) para montar pacotes."
              action={{
                label: 'Adicionar serviço',
                icon: 'Add',
                onPress: () => navigate({ pathname: 'create', search: location.search }),
              }}
            />
          )
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] auto-rows-max gap-2 px-4 pb-4 pt-3 overflow-y-auto grow">
            {servicesQuery.data.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                selected={String(service.id) === selectedId}
                onClick={() =>
                  navigate({ pathname: `view/${service.id}`, search: location.search })
                }
                onEditClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set('edit', '');
                  navigate({
                    pathname: `view/${service.id}`,
                    search: `?${next.toString()}`,
                  });
                }}
              />
            ))}
          </div>
        )}
      </div>

      <div className={`h-full hidden ${isDetailOpen ? 'md:block' : ''}`}>
        <Divider orientation="vertical" />
      </div>

      <section
        className={`w-full h-full overflow-y-auto box-border md:w-[58%] outline-0 ${
          isDetailOpen ? 'block' : 'hidden'
        }`}
      >
        <Outlet />
      </section>
    </div>
  );
}

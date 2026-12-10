import { Divider, Icon, TabItem, Tabs } from 'actify';
import { Outlet, useLocation, useNavigate } from 'react-router';

export default function Catalog() {
  const location = useLocation();
  const navigate = useNavigate();

  const activeTab = location.pathname.includes('/catalog/packages')
    ? 'packages'
    : 'services';

  return (
    <div className="flex flex-col h-full text-on-surface">
      <div
        className="px-4 pt-3 shrink-0"
        style={{ backgroundColor: 'var(--md-sys-color-surface)' }}
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <h2 className="text-2xl font-bold">Serviços e Pacotes</h2>
        </div>

        <div className="mt-2">
          <Tabs
            aria-label="Seções do catálogo"
            selectedKey={activeTab}
            onSelectionChange={(key) => {
              const target = String(key);
              if (target !== activeTab) {
                navigate(`/catalog/${target}`);
              }
            }}
            contentClassName="hidden"
          >
            <TabItem
              key="services"
              title={
                <span className="inline-flex items-center gap-2">
                  <Icon className="[--md-icon-size:20px]">content_cut</Icon>
                  <span>Serviços</span>
                </span>
              }
            >
              {''}
            </TabItem>
            <TabItem
              key="packages"
              title={
                <span className="inline-flex items-center gap-2">
                  <Icon className="[--md-icon-size:20px]">inventory_2</Icon>
                  <span>Pacotes</span>
                </span>
              }
            >
              {''}
            </TabItem>
          </Tabs>
        </div>
      </div>

      <Divider />

      <div className="flex-1 min-h-0">
        <Outlet />
      </div>
    </div>
  );
}

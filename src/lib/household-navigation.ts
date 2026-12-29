export function householdDestination(householdId: string, current: { pathname: string; searchParams: Pick<URLSearchParams, 'get'> }) {
  const section = current.pathname.split('/')[3];
  const destination = section === 'comidas' ? 'calendario'
    : section === 'calendario' || section === 'compras' || section === 'inventario' ? section : '';
  const query = new URLSearchParams();
  const keys = destination === 'calendario' ? ['semana', 'vista'] : destination === 'compras' ? ['semana'] : [];
  for (const key of keys) {
    const value = current.searchParams.get(key);
    if (value) query.set(key, value);
  }
  const search = query.toString();
  return `/hogares/${householdId}${destination ? `/${destination}` : ''}${search ? `?${search}` : ''}`;
}

<script lang="ts">
  import { onMount } from 'svelte';
  import { onNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import Icon from '../lib/Icon.svelte';
  import brand from '../lib/assets/brand.png?no-inline';
  import appleIcon from '../lib/assets/apple-touch-icon.png?no-inline';
  import './app.css';
  let { children, data } = $props();
  let installEvent = $state<(Event & { prompt: () => Promise<void> }) | null>(null);
  let showInstallHelp = $state(false);
  onMount(() => {
    const onInstall = (event: Event) => { event.preventDefault(); installEvent = event as Event & { prompt: () => Promise<void> }; };
    const onInstalled = () => { installEvent = null; showInstallHelp = false; };
    window.addEventListener('beforeinstallprompt', onInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onInstall); window.removeEventListener('appinstalled', onInstalled); };
  });
  async function installApp() {
    if (installEvent) { await installEvent.prompt(); installEvent = null; }
    else showInstallHelp = !showInstallHelp;
  }
  const home = $derived(data.user && data.activeHousehold ? `/hogares/${data.activeHousehold.id}` : null);
  const week = $derived(page.url.searchParams.get('semana'));
  const weekQuery = $derived(week ? `?${new URLSearchParams({ semana: week })}` : '');
  const destinations = [
    { path: '', label: 'Resumen', glyph: 'home' },
    { path: '/calendario', label: 'Calendario', glyph: 'calendar' },
    { path: '/compras', label: 'Compras', glyph: 'shopping' },
    { path: '/inventario', label: 'Inventario', glyph: 'pantry' }
  ] as const;
  const links = $derived(destinations.map(({ path, label, glyph }) => {
    const url = `${home}${path}`;
    const query = path === '/calendario' || path === '/compras' ? weekQuery : '';
    return { label, glyph, href: `${url}${query}`, current: page.url.pathname === url || (path === '/calendario' && page.url.pathname.startsWith(`${home}/comidas/`)) };
  }));

  onNavigate(({ from, to, complete }) => {
    if (!document.startViewTransition || from?.url.pathname === to?.url.pathname || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    return new Promise<void>((ready) => {
      document.startViewTransition(async () => {
        ready();
        await complete;
      });
    });
  });
</script>

<svelte:head>
  <meta name="theme-color" content="#f7f5ef" media="(prefers-color-scheme: light)" />
  <meta name="theme-color" content="#15231e" media="(prefers-color-scheme: dark)" />
  <link rel="icon" type="image/png" sizes="64x64" href={brand} />
  <link rel="apple-touch-icon" sizes="180x180" href={appleIcon} />
</svelte:head>

<a class="skip-link" href="#contenido">Saltar al contenido</a>
<header class="site-header">
  <div class="header-inner">
    <a class="brand" href="/">
      <img src={brand} width="38" height="38" alt="" />
      <span>PlanMeal<span class="brand-ending">2Go</span><small>COMER BIEN, VIVIR MEJOR</small></span>
    </a>
    {#if data.activeHousehold}
      <a class="household-switch" href="/hogares?seleccionar" aria-label={`Cambiar de hogar. Actual: ${data.activeHousehold.name}`}>
        <span class="switch-icon"><Icon name="home" size={18} /></span>
        <span class="details"><small>Tu hogar</small><strong>{data.activeHousehold.name}</strong></span>
        <Icon name="down" size={16} />
      </a>
    {/if}
    <div class="header-actions">
      <button type="button" class="header-control" onclick={installApp} aria-label="Instalar aplicación" aria-expanded={showInstallHelp} aria-controls="install-help"><Icon name="download" size={18} /><span>Instalar</span></button>
      <a class="button secondary header-control" href="/menu" aria-label="Menú" aria-current={page.url.pathname === '/menu' ? 'page' : undefined}><Icon name="menu" size={18} /><span>Menú</span></a>
    </div>
    {#if home}
      <nav class="workspace-nav" aria-label="Secciones del hogar">
        {#each links as link (link.label)}
          <a href={link.href} aria-current={link.current ? 'page' : undefined}>
            <Icon name={link.glyph} size={19} />{link.label}
          </a>
        {/each}
      </nav>
    {/if}
  </div>
</header>
{#if showInstallHelp}
  <aside class="install-help" id="install-help" aria-label="Instalar aplicación">
    <button class="install-close" type="button" onclick={() => showInstallHelp = false} aria-label="Cerrar"><Icon name="close" /></button>
    <strong>PlanMeal2Go en tu pantalla de inicio</strong>
    <p>En iPhone o iPad, abre esta página en Safari y toca Compartir → «Añadir a pantalla de inicio». En Android, abre el menú del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio».</p>
  </aside>
{/if}

<main id="contenido" tabindex="-1" class={['shell', { 'has-workspace-nav': home !== null }]}>
  {@render children()}
</main>

<script lang="ts">
  import { onMount } from 'svelte';
  import { onNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import brand from '../lib/assets/brand.png?no-inline';
  import appleIcon from '../lib/assets/apple-touch-icon.png?no-inline';
  import './app.css';
  let { children } = $props();
  type Theme = 'auto' | 'light' | 'dark';
  let theme = $state<Theme>('auto');
  let installEvent = $state<(Event & { prompt: () => Promise<void> }) | null>(null);
  let showInstallHelp = $state(false);
  onMount(() => {
    try {
      const saved = localStorage.getItem('planmeal-theme');
      if (saved === 'light' || saved === 'dark') theme = saved;
    } catch { /* Use the device preference. */ }
    document.documentElement.dataset.theme = theme;
    const onInstall = (event: Event) => { event.preventDefault(); installEvent = event as Event & { prompt: () => Promise<void> }; };
    const onInstalled = () => { installEvent = null; showInstallHelp = false; };
    window.addEventListener('beforeinstallprompt', onInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onInstall); window.removeEventListener('appinstalled', onInstalled); };
  });
  function cycleTheme() {
    theme = theme === 'auto' ? 'light' : theme === 'light' ? 'dark' : 'auto';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('planmeal-theme', theme); } catch { /* Keep the choice for this visit. */ }
  }
  async function installApp() {
    if (installEvent) { await installEvent.prompt(); installEvent = null; }
    else showInstallHelp = !showInstallHelp;
  }
  const home = $derived(page.params.id ? `/hogares/${page.params.id}` : null);
  const week = $derived(page.url.searchParams.get('semana'));
  const weekQuery = $derived(week ? `?${new URLSearchParams({ semana: week })}` : '');
  const destinations = [
    { path: '', label: 'Resumen', glyph: '⌂' },
    { path: '/calendario', label: 'Calendario', glyph: '▦' },
    { path: '/compras', label: 'Compras', glyph: '☷' },
    { path: '/inventario', label: 'Inventario', glyph: '▣' }
  ];
  const links = $derived(destinations.map(({ path, label, glyph }) => {
    const url = `${home}${path}`;
    const query = path === '/calendario' || path === '/compras' ? weekQuery : '';
    return { label, glyph, href: `${url}${query}`, current: page.url.pathname === url };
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

<header class="site-header">
  <div class="header-inner">
    <a class="brand" href="/">
      <img src={brand} width="38" height="38" alt="" />
      PlanMeal2Go
    </a>
    <div class="header-actions">
      <button type="button" class="header-control" onclick={cycleTheme} aria-label={`Tema: ${theme === 'auto' ? 'automático' : theme === 'light' ? 'claro' : 'oscuro'}. Cambiar tema`} title="Cambiar tema">{theme === 'auto' ? '◐' : theme === 'light' ? '☀' : '☾'} <span>{theme === 'auto' ? 'Auto' : theme === 'light' ? 'Claro' : 'Oscuro'}</span></button>
      <button type="button" class="header-control" onclick={installApp} aria-expanded={showInstallHelp}>⇩ <span>Instalar</span></button>
    </div>
    {#if home}
      <nav class="workspace-nav" aria-label="Secciones del hogar">
        {#each links as link (link.label)}
          <a href={link.href} aria-current={link.current ? 'page' : undefined}>
            <span class="nav-symbol" aria-hidden="true">{link.glyph}</span>{link.label}
          </a>
        {/each}
      </nav>
    {/if}
  </div>
</header>
{#if showInstallHelp}
  <aside class="install-help" aria-label="Instalar aplicación">
    <button class="install-close" type="button" onclick={() => showInstallHelp = false} aria-label="Cerrar">×</button>
    <strong>PlanMeal2Go en tu pantalla de inicio</strong>
    <p>En iPhone o iPad, abre esta página en Safari y toca Compartir → «Añadir a pantalla de inicio». En Android, abre el menú del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio».</p>
  </aside>
{/if}

<main class={['shell', { 'has-workspace-nav': home !== null }]}>
  {@render children()}
</main>

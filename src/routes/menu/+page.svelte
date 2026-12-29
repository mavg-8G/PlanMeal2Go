<script lang="ts">
  import ThemePicker from '../../lib/ThemePicker.svelte';
  import Icon from '../../lib/Icon.svelte';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
</script>

<svelte:head><title>Menú · PlanMeal2Go</title></svelte:head>

<div class="section-hero">
  <div>
    <span class="eyebrow">A TU MANERA</span>
    <h1 class="title">Menú</h1>
    <p class="intro">{data.user ? `Hola, ${data.user.name}. Administra tus hogares y preferencias.` : 'Personaliza tu experiencia en PlanMeal2Go.'}</p>
  </div>
  {#if data.activeHousehold}
    <a class="button accent" href={`/hogares/${data.activeHousehold.id}`}>Volver al hogar</a>
  {/if}
</div>

<div class="settings-layout">
  <div class="stack">
  {#if data.user}
    <section class="card">
      <div class="icon-tile section-icon"><Icon name="home" /></div>
      <h2>Hogares</h2>
      {#if data.activeHousehold}
        <div class="active-home">
          <div class="details"><span class="section-kicker">HOGAR ACTUAL</span><strong>{data.activeHousehold.name}</strong><small>{data.activeHousehold.timezone}</small></div>
          <span class="pill">{data.activeHousehold.role === 'owner' ? 'Propietario' : 'Miembro'}</span>
        </div>
      {:else}
        <p class="intro">Todavía no perteneces a ningún hogar. Crea el primero para empezar.</p>
      {/if}
      <div class="hero-actions">
        {#if data.households.length}
          <a class="button secondary" href="/hogares?seleccionar"><Icon name="home" size={17} />Cambiar de hogar</a>
        {/if}
        <a class="button" href="/hogares?crear"><Icon name="plus" size={17} />Crear nuevo hogar</a>
      </div>
    </section>
  {/if}

  <section class="card"><ThemePicker /></section>
  </div>

  <div class="stack">
  <section class="card account-card">
    <div class="icon-tile section-icon"><Icon name="users" /></div>
    <h2>Cuenta</h2>
    {#if data.user}
      <div class="account-profile"><span class="profile-avatar" aria-hidden="true">{data.user.name.slice(0, 1).toLocaleUpperCase('es')}</span><div class="details"><strong>{data.user.name}</strong><small>@{data.user.username}</small></div></div>
      <p class="intro">Tu mesa, tus planes y tus hogares, en un solo lugar.</p>
      <form method="POST" action="/salir"><button class="secondary"><Icon name="logout" size={17} />Cerrar sesión</button></form>
    {:else}
      <a class="button" href="/acceso">Iniciar sesión</a>
    {/if}
  </section>
  <aside class="menu-note">
    <Icon name="leaf" size={26} />
    <strong>Un poco de orden.<br />Más tiempo para disfrutar.</strong>
    <p>Planea lo que vas a comer, compra lo que necesitas y aprovecha lo que ya tienes.</p>
  </aside>
  </div>
</div>

<style>
  .settings-layout { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 1.25rem; align-items: start; max-width: 70rem; margin-inline: auto; }
  .section-icon { margin-bottom: 1rem; }
  .active-home { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; padding: 1rem; margin-bottom: 1.25rem; border: 1px solid var(--line); border-radius: .75rem; background: var(--canvas); }
  .active-home strong { overflow-wrap: anywhere; font-size: 1.05rem; }
  .active-home .section-kicker { font-size: .6rem; margin-bottom: .35rem; }
  .account-profile { display: flex; align-items: center; gap: .85rem; margin-bottom: 1.2rem; }
  .profile-avatar { display: grid; place-items: center; width: 3rem; height: 3rem; flex-shrink: 0; border-radius: 50%; background: var(--peach); color: var(--ink); font-family: var(--display); font-size: 1.4rem; }
  .account-card form button { width: 100%; }
  .menu-note { padding: 1.5rem; border-radius: 1rem; background: var(--moss); color: var(--green); }
  .menu-note strong { display: block; font-family: var(--display); font-size: 1.5rem; font-weight: 400; line-height: 1.35; margin-top: .75rem; }
  .menu-note p { color: var(--muted); font-size: .85rem; line-height: 1.7; margin-bottom: 0; }
  @media (max-width: 43rem) { .settings-layout { grid-template-columns: minmax(0, 1fr); gap: 1rem; } }
</style>

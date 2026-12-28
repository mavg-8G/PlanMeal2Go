<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let timezone = $state('UTC');
  onMount(() => { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; });
</script>

<svelte:head><title>Mis hogares · PlanMeal2Go</title></svelte:head>

<div class="section-hero">
  <div>
    <span class="eyebrow">TU ESPACIO PARA COMER MEJOR</span>
    <h1 class="title">Mis hogares</h1>
    <p class="intro">Hola, {data.user.name}. Todo lo que necesitas para organizar tu mesa, en un solo lugar.</p>
  </div>
  <form method="POST" action="/salir"><button class="secondary">Cerrar sesión</button></form>
</div>

<div class="grid">
  <section class="card">
    <span class="section-kicker">TU DÍA A DÍA</span>
    <h2>Tus hogares</h2>
    {#if data.households.length}
      <ul class="list">
        {#each data.households as household (household.id)}
          <li class="home-item">
            <a class="home-link" href={`/hogares/${household.id}`}>
              <span class="home-symbol" aria-hidden="true">⌂</span>
              <span class="details"><strong>{household.name}</strong><small>{household.role === 'owner' ? 'Propietario' : 'Miembro'}</small></span>
              <span class="home-arrow" aria-hidden="true">→</span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="intro">Todavía no perteneces a ningún hogar. Crea uno y empieza a organizar tus comidas.</p>
    {/if}
  </section>
  <section class="card">
    <span class="section-kicker">EMPIEZA AQUÍ</span>
    <h2>Crear hogar</h2>
    <p class="intro">Un espacio compartido para planificar, comprar y cocinar.</p>
    <form method="POST" action="?/create" class="fields">
      <label>Nombre del hogar <input name="name" maxlength="80" placeholder="Por ejemplo, Casa García" required /></label>
      <label>Zona horaria <input name="timezone" bind:value={timezone} maxlength="80" required /><small>Por ejemplo, America/Lima o Europe/Madrid.</small></label>
      {#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
      <button>Crear hogar</button>
    </form>
  </section>
</div>

<style>
  .eyebrow, .section-kicker { display: block; margin-bottom: .65rem; font-size: .7rem; font-weight: 800; letter-spacing: .14em; }
  .eyebrow { color: #b7dfc4; }
  .section-kicker { color: var(--muted); }
  .home-item { padding: .5rem 0; }
  .home-link { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: .75rem; min-height: 3.75rem; padding: .4rem; border-radius: .7rem; text-decoration: none; transition: background-color .18s; }
  .home-link:hover { background: var(--moss); }
  .home-symbol { display: grid; place-items: center; width: 2.7rem; height: 2.7rem; border-radius: .68rem; background: var(--moss); font-size: 1.5rem; }
  .home-arrow { margin-right: .4rem; transition: transform .18s; }
  .home-link:hover .home-arrow { transform: translateX(3px); }
</style>

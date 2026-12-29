<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '../../lib/Icon.svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let timezone = $state('UTC');
  onMount(() => { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; });
</script>

<svelte:head><title>Mis hogares · PlanMeal2Go</title></svelte:head>

<div class="section-hero">
  <div>
    <span class="eyebrow">TU ESPACIO PARA COMER MEJOR</span>
    <h1 class="title">{data.showCreate && data.households.length ? 'Un nuevo comienzo' : 'Mis hogares'}</h1>
    <p class="intro">Hola, {data.user.name}. Todo lo que necesitas para organizar tu mesa, en un solo lugar.</p>
  </div>
  {#if data.activeHousehold}<a class="button secondary" href={`/hogares/${data.activeHousehold.id}`}>Volver al hogar</a>{/if}
</div>

<div class="grid">
  {#if !data.showCreate || !data.households.length}
  <section class="card">
    <span class="section-kicker">TU DÍA A DÍA</span>
    <h2>Tus hogares</h2>
    {#if data.households.length}
      <ul class="list">
        {#each data.households as household (household.id)}
          <li class="home-item">
            <a class="home-link" href={`/hogares/${household.id}`} data-sveltekit-preload-data="false" aria-current={data.activeHousehold?.id === household.id ? 'true' : undefined}>
              <span class="home-symbol"><Icon name="home" size={24} /></span>
              <span class="details"><strong>{household.name}</strong><small>{household.role === 'owner' ? 'Propietario' : 'Miembro'}{data.activeHousehold?.id === household.id ? ' · Hogar actual' : ''}</small></span>
              <span class="home-arrow"><Icon name={data.activeHousehold?.id === household.id ? 'check' : 'arrow'} size={18} /></span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="intro">Todavía no perteneces a ningún hogar. Crea uno y empieza a organizar tus comidas.</p>
    {/if}
  </section>
  {/if}
  {#if data.showCreate}
  <section class="card">
    <span class="section-kicker">UNA MESA, MUCHOS PLANES</span>
    <h2>Crear hogar</h2>
    <p class="intro">Un espacio compartido para planificar, comprar y cocinar.</p>
    <form method="POST" action="?/create&crear" class="fields">
      <label>Nombre del hogar <input name="name" maxlength="80" placeholder="Por ejemplo, Casa García" required /></label>
      <label>Zona horaria <input name="timezone" bind:value={timezone} maxlength="80" required /><small>Por ejemplo, America/Lima o Europe/Madrid.</small></label>
      {#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
      <button>Crear hogar</button>
    </form>
  </section>
  {#if data.households.length}
    <aside class="card welcome-note"><Icon name="leaf" size={32} /><h2>Cada hogar, su propia mesa.</h2><p class="intro">El calendario, las compras y el inventario se organizan por separado en cada hogar. Podrás cambiar entre ellos cuando quieras.</p><a href={`/hogares/${data.activeHousehold?.id}`}>Volver al hogar actual →</a></aside>
  {/if}
  {/if}
</div>

<style>
  .welcome-note { background: var(--moss); }
  .welcome-note h2 { font-family: var(--display); font-weight: 400; font-size: 1.65rem; margin-top: 1rem; }
  .home-item { padding: .5rem 0; }
  .home-link { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: .75rem; min-height: 3.75rem; padding: .4rem; border-radius: .7rem; text-decoration: none; transition: background-color .18s; }
  .home-link:hover { background: var(--moss); }
  .home-link[aria-current] { background: var(--moss); }
  .home-symbol { display: grid; place-items: center; width: 2.7rem; height: 2.7rem; border-radius: .68rem; background: var(--moss); font-size: 1.5rem; }
  .home-arrow { margin-right: .4rem; transition: transform .18s; }
  .home-link:hover .home-arrow { transform: translateX(3px); }
</style>

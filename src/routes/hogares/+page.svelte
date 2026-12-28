<script lang="ts">
  import { onMount } from 'svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let timezone = $state('UTC');
  onMount(() => { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; });
</script>

<svelte:head><title>Mis hogares · PlanMeal2Go</title></svelte:head>

<div class="bar">
  <div>
    <h1 class="title">Mis hogares</h1>
    <p class="intro">Sesión de {data.user.name}{data.user.name === data.user.username ? '' : ` (${data.user.username})`}</p>
  </div>
  <form method="POST" action="/salir"><button class="secondary">Cerrar sesión</button></form>
</div>

<div class="grid">
  <section class="card">
    <h2>Hogares</h2>
    {#if data.households.length}
      <ul class="list">
        {#each data.households as household (household.id)}
          <li class="row"><a href={`/hogares/${household.id}`}>{household.name}</a><span class="pill">{household.role === 'owner' ? 'Propietario' : 'Miembro'}</span></li>
        {/each}
      </ul>
    {:else}
      <p class="intro">Todavía no perteneces a ningún hogar.</p>
    {/if}
  </section>
  <section class="card">
    <h2>Crear hogar</h2>
    <form method="POST" action="?/create" class="fields">
      <label>Nombre del hogar <input name="name" maxlength="80" required /></label>
      <label>Zona horaria <input name="timezone" bind:value={timezone} maxlength="80" required /><small>Por ejemplo, America/Lima o Europe/Madrid.</small></label>
      {#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
      <button>Crear hogar</button>
    </form>
  </section>
</div>

<script lang="ts">
  import { untrack } from 'svelte';
  import { describeFree, describeQuantity, quantityText, stockLocations } from '$lib/inventory';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  let kind = $state(untrack(() => form?.draft?.kind === 'cooked' ? 'cooked' : 'raw'));
  const base = $derived(`/hogares/${data.household.id}/inventario`);
  const groups = $derived([
    { title: 'Crudos', batches: data.stock.filter((lot) => lot.kind === 'raw') },
    { title: 'Cocinados', batches: data.stock.filter((lot) => lot.kind === 'cooked') }
  ]);
  const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' });
  const displayDate = (date: string) => dateFormat.format(new Date(`${date}T00:00:00Z`));
</script>

<svelte:head><title>Inventario · {data.household.name} · PlanMeal2Go</title></svelte:head>

<div class="bar">
  <a href={`/hogares/${data.household.id}/calendario`}>← Calendario</a>
  <a href="#alta" class="button">Añadir tanda</a>
</div>
<h1 class="title">Inventario</h1>
<p class="intro">{data.household.name}</p>

<div class="grid">
  {#each groups as group (group.title)}
    <section class="card">
      <h2>{group.title}</h2>
      {#if group.batches.length}
        <ul class="list">
          {#each group.batches as lot (lot.id)}
            <li>
              <div class="row">
                <strong>{lot.name}</strong>
                <a href={`${base}?lote=${lot.id}#tanda`} aria-label={`Gestionar ${lot.name} del ${displayDate(lot.date)}`}>Gestionar</a>
              </div>
              <div class="details lot-info">
                <small class="location">{lot.location} · {displayDate(lot.date)}</small>
                <span>{describeQuantity(lot.balance, lot.unit)} en total · En reserva {describeQuantity(lot.reserved, lot.unit)}</span>
                <strong>{describeFree(lot.free, lot.unit)}</strong>
                {#if lot.target}
                  <small class={lot.urgent ? 'warning' : ''}>Fecha objetivo {displayDate(lot.target)}{lot.urgent ? ' · Usar pronto' : ''}</small>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="intro">No hay tandas con saldo.</p>
      {/if}
    </section>
  {/each}
</div>

<div class="grid actions">
  <section class="card" id="alta">
    <h2>Añadir tanda</h2>
    <form method="POST" action="?/add#alta" class="fields">
      <input type="hidden" name="receipt" value={form?.draft?.receipt || data.receipt} />
      <label>Tipo
        <select name="kind" bind:value={kind}><option value="raw">Crudo</option><option value="cooked">Cocinado</option></select>
      </label>
      <label>Alimento <input name="name" maxlength="120" defaultValue={form?.draft?.name ?? ''} required /></label>
      <div class="paired">
        <label>Cantidad <input name="quantity" inputmode="decimal" defaultValue={form?.draft?.quantity ?? ''} required /></label>
        {#if kind === 'raw'}<label>Unidad <input name="unit" maxlength="30" defaultValue={form?.draft?.unit ?? 'piezas'} required /></label>
        {:else}<span class="unit">Porciones enteras</span>{/if}
      </div>
      <div class="paired">
        <label>Fecha de entrada <input name="date" type="date" defaultValue={form?.draft?.date ?? data.today} required /></label>
        <label>Fecha objetivo <input name="target" type="date" defaultValue={form?.draft?.target ?? ''} /></label>
      </div>
      <label>Ubicación
        <select name="location" value={form?.draft?.location ?? 'refrigerador'}>
          {#each stockLocations as location (location)}<option value={location}>{location}</option>{/each}
        </select>
      </label>
      {#if form?.section === 'add'}<p class="error" role="alert">{form.message}</p>{/if}
      <button>Guardar tanda</button>
    </form>
  </section>

  {#if data.edit}
    {#key data.edit.id}
      <section class="card" id="tanda">
        <h2>Gestionar {data.edit.name}</h2>
        <form method="POST" action={`?/update&lote=${data.edit.id}#tanda`} class="fields">
          <input type="hidden" name="batchId" value={data.edit.id} />
          <label>Fecha objetivo <input name="target" type="date" defaultValue={data.edit.target ?? ''} /></label>
          <label>Ubicación
            <select name="location" value={data.edit.location}>
              {#each stockLocations as location (location)}<option value={location}>{location}</option>{/each}
            </select>
          </label>
          <button>Actualizar tanda</button>
        </form>
        {#if data.edit.balance > 0}
          <form method="POST" action={`?/discard&lote=${data.edit.id}#tanda`} class="fields discard">
            <input type="hidden" name="batchId" value={data.edit.id} />
            <label>Cantidad a descartar
              <input name="quantity" inputmode="decimal" placeholder={quantityText(data.edit.balance)} required />
            </label>
            {#if data.edit.reserved > 0}<p class="warning">El descarte puede dejar incompleta una reserva de esta tanda.</p>{/if}
            <button class="secondary">Registrar descarte</button>
          </form>
        {/if}
        {#if form?.section === 'edit'}<p class="error" role="alert">{form.message}</p>{/if}
      </section>
    {/key}
  {/if}
</div>

<style>
  .actions { margin-top: 1rem; }
  .lot-info { margin-top: .25rem; }
  .location, option { text-transform: capitalize; }
  .warning { color: #773a18; }
  .paired { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: .75rem; align-items: end; }
  .unit { padding-bottom: .65rem; }
  .discard { border-top: 1px solid var(--line); margin-top: 1rem; padding-top: 1rem; }
  select { width: 100%; padding: .65rem .75rem; border: 1px solid #aeb6a7; border-radius: .45rem; color: var(--ink); background: white; font: inherit; }
</style>

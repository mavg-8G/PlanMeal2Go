<script lang="ts">
  import { calendarWeek, mealSlots } from '#lib/calendar';
  import { describeFree, describeQuantity, parseQuantity, quantityText } from '#lib/inventory';
  import RecordForm from './RecordForm.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const base = $derived(`/hogares/${data.household.id}/comidas/${data.meal.id}`);
  const shopping = $derived(`/hogares/${data.household.id}/compras?semana=${calendarWeek(data.meal.date).start}&comida=${data.meal.id}`);
  const slot = $derived(mealSlots.find(({ value }) => value === data.meal.slot)?.label);
  const date = $derived(new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(`${data.meal.date}T00:00:00Z`)));
  const available = $derived(data.batches.filter((lot) => lot.free > 0));
  const forecasts = $derived(data.forecasts.filter((prep) => prep.free > 0));
  const recordError = $derived(form?.section === 'record' ? form : null);
  const recordedUses = $derived(data.draft.usage.map((usage) => ({
    ...usage, batch: data.batches.find(({ id }) => id === usage.batchId)
  })));
</script>

<svelte:head><title>{data.meal.name} · PlanMeal2Go</title></svelte:head>

<div class="section-hero">
  <div>
    <a class="trail" href={data.calendar}>← Volver a la semana</a>
    <h1 class="title">{data.meal.name}</h1>
    <p class="intro">{slot} · {date}{data.meal.status === 'completed' ? ' · Realizada' : ''}</p>
  </div>
  <div class="hero-actions">
    {#if data.meal.status === 'planned'}<a class="button secondary" href={`${shopping}#pendiente`}>Añadir a compras</a>{/if}
    {#if !data.showRecord && form?.section !== 'record'}
      <a class="button accent" href={`${base}?registrar=1#registro`}>{data.meal.status === 'completed' ? 'Corregir registro' : 'Registrar comida'}</a>
    {/if}
  </div>
</div>

{#if data.showRecord || form?.section === 'record'}
  {#key `${data.meal.id}:${data.meal.revision}`}
    <RecordForm draft={recordError?.draft ?? data.draft} members={data.members} batches={data.batches}
      affected={recordError?.affected ?? []} message={recordError?.message}
      completed={data.meal.status === 'completed'} />
  {/key}
{/if}

{#if data.meal.status === 'planned'}
  {#if form?.section === 'plan'}<p class="error" role="alert">{form.message}</p>{/if}
  <div class="grid">
    <section class="card">
      <h2>Reservas de esta comida</h2>
      {#if data.reservations.length}
        <ul class="list">
          {#each data.reservations as item (item.id)}
            <li class="details">
              <strong>{item.name}</strong>
              <small>{item.anticipated ? 'Previsión' : 'Reserva'} · {describeQuantity(item.filled, item.unit)} de {describeQuantity(item.quantity, item.unit)}</small>
              {#if item.filled < item.quantity}<p class="warning">Faltan {describeQuantity(item.quantity - item.filled, item.unit)}.</p>{/if}
              {#if item.beforePreparation}<p class="warning">La comida está programada antes de que se cocine esta preparación.</p>{/if}
              {#if item.afterTarget}<p class="warning">El uso previsto queda después de la fecha objetivo.</p>{/if}
              <form method="POST" action="?/reserve" class="fields">
                <input type="hidden" name="source" value={item.preparationId ? `prep:${item.preparationId}` : `batch:${item.batchId}`} />
                <label>Cantidad reservada <input name="quantity" inputmode="decimal" defaultValue={quantityText(item.quantity)} required /></label>
                <button class="secondary">Ajustar reserva</button>
              </form>
              <form method="POST" action="?/release">
                <input type="hidden" name="allocationId" value={item.id} />
                <button class="secondary">Liberar reserva</button>
              </form>
            </li>
          {/each}
        </ul>
      {/if}
      {#if available.length || forecasts.length}
        <form method="POST" action="?/reserve" class="fields separated">
          <label>Qué reservar
            <select name="source" required>
              <option value="">Elige una tanda o preparación</option>
              {#if available.length}
                <optgroup label="En inventario">
                  {#each available as lot (lot.id)}
                    <option value={`batch:${lot.id}`}>{lot.name} · {lot.date} · {lot.location} · {describeFree(lot.free, lot.unit)}{lot.target ? ` · objetivo ${lot.target}` : ''}</option>
                  {/each}
                </optgroup>
              {/if}
              {#if forecasts.length}
                <optgroup label="Por cocinar">
                  {#each forecasts as item (item.id)}
                    <option value={`prep:${item.id}`}>{item.name} · {item.mealName} · {describeQuantity(item.free, 'porciones')} previstas</option>
                  {/each}
                </optgroup>
              {/if}
            </select>
          </label>
          <label>Cantidad a reservar <input name="quantity" inputmode="decimal" value="1" required /></label>
          <button>Reservar</button>
        </form>
      {:else}
        <p class="intro">No hay cantidades libres para una nueva reserva.</p>
      {/if}
    </section>

    <section class="card">
      <h2>Qué se va a cocinar</h2>
      {#if data.preparations.length}
        <ul class="list">
          {#each data.preparations as item (item.id)}
            <li class="details">
              <form method="POST" action="?/prepare" class="fields">
                <input type="hidden" name="preparationId" value={item.id} />
                <label>Preparación <input name="name" maxlength="120" defaultValue={item.name} required /></label>
                <label>Porciones previstas <input name="expected" inputmode="numeric" defaultValue={item.expected ? quantityText(item.expected) : ''} /></label>
                <button class="secondary">Actualizar preparación</button>
              </form>
              <form method="POST" action="?/removePreparation">
                <input type="hidden" name="preparationId" value={item.id} />
                <button class="secondary">Quitar del plan</button>
              </form>
              <a href={`${shopping}&preparacion=${item.id}#pendiente`}>Añadir a compras para {item.name}</a>
            </li>
          {/each}
        </ul>
      {/if}
      <form method="POST" action="?/prepare" class="fields separated">
        <label>Nombre de la preparación <input name="name" maxlength="120" required /></label>
        <label>Porciones previstas <input name="expected" inputmode="numeric" />
          <small>Opcional. Permite asignar porciones a otras comidas antes de cocinar.</small>
        </label>
        <button>Añadir al plan</button>
      </form>
    </section>
  </div>
{:else}
  <section class="card">
    <h2>Registro</h2>
    <p>Comensales · {data.members.filter(({ id }) => data.draft.participants.includes(id)).map(({ name }) => name).join(', ') || 'Sin comensales actuales'}</p>
    {#if data.draft.outputs.length || data.draft.usage.length}
      <ul class="list">
        {#each data.draft.outputs as output (output.preparationId)}
          <li><strong>{output.name}</strong> · {output.mode === 'leftovers'
            ? `${output.total} porciones sobrantes registradas`
            : `${output.total} porciones obtenidas y ${output.served} servidas`}</li>
        {/each}
        {#each recordedUses as usage (usage.batchId)}
          <li>
            {usage.batch?.name} · Cantidad usada {describeQuantity(parseQuantity(usage.quantity) ?? 0, usage.batch?.unit ?? '')}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .separated { margin-top: 1rem; }
  .warning { color: var(--warning); margin: .2rem 0; }
  .details > form { margin-top: .45rem; }
</style>

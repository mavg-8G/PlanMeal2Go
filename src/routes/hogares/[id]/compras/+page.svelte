<script lang="ts">
  import { calendarWeek } from '#lib/calendar';
  import { describeQuantity, quantityText } from '#lib/inventory';
  import { remainingNeed, shoppingOrigin } from '#lib/shopping';
  import PurchaseForm from './PurchaseForm.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const base = $derived(`/hogares/${data.household.id}/compras`);
  const mealsBase = $derived(`/hogares/${data.household.id}/comidas`);
  const dateFormat = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const utcDate = (date: string) => new Date(`${date}T00:00:00Z`);
  const label = $derived(dateFormat.formatRange(utcDate(data.week.start), utcDate(data.week.end)));
  const needError = $derived(form?.section === 'add' || form?.section === 'edit' ? form : null);
  const purchaseError = $derived(form?.section === 'purchase' ? form : null);
  const fulfilled = $derived(data.needs.filter((need) => remainingNeed(need) === 0));

  function query(extra: Record<string, string> = {}) {
    return new URLSearchParams({ semana: data.week.start, ...extra }).toString();
  }

  const needAction = $derived(data.edit
    ? `?/edit&${query({ editar: data.edit.id })}#pendiente`
    : `?/add&${query(data.sourceMeal ? { comida: data.sourceMeal.id, preparacion: data.sourcePreparation?.id ?? '' } : {})}#pendiente`);
</script>

<svelte:head><title>Compras · {data.household.name} · PlanMeal2Go</title></svelte:head>

<div class="bar">
  <a href={`/hogares/${data.household.id}/calendario?semana=${data.week.start}`}>← Calendario</a>
  <a href={`/hogares/${data.household.id}/inventario`}>Inventario</a>
</div>
<h1 class="title">Compras de la semana</h1>
<div class="bar">
  <p class="intro">{label} · {data.household.name}</p>
  <a class="button" href={`${base}?${query()}#pendiente`}>Añadir pendiente</a>
</div>
<nav class="week-nav" aria-label="Navegación semanal">
  {#if data.week.previous}<a href={`${base}?semana=${data.week.previous}`}>← Semana anterior</a>{/if}
  <a href={`${base}?semana=${calendarWeek(data.today).start}`}>Esta semana</a>
  {#if data.week.next}<a href={`${base}?semana=${data.week.next}`}>Semana siguiente →</a>{/if}
</nav>

<div class="grid">
  <div class="stack">
    <section class="card">
      <h2>Pendientes de comprar</h2>
      {#if data.groups.length}
        <ul class="list">
          {#each data.groups as group (group.key)}
            <li>
              <article aria-label={`${group.product} · ${group.unit}`}>
                <div class="row">
                  <strong>{group.product} · {describeQuantity(group.pending, group.unit)}</strong>
                  <a class="button secondary" href={`${base}?${query({ producto: group.product, unidad: group.unit })}#compra`}
                    aria-label={`Comprar ${group.product} en ${group.unit}`}>Comprar</a>
                </div>
                <ul class="sources">
                  {#each group.needs as need (need.id)}
                    <li class="row">
                      <span>
                        {#if need.mealId}<a href={`${mealsBase}/${need.mealId}`}>{shoppingOrigin(need)}</a>
                        {:else}Artículo suelto{/if}
                        · {describeQuantity(remainingNeed(need), need.unit)}
                      </span>
                      <a href={`${base}?${query({ editar: need.id })}#pendiente`} aria-label={`Editar ${need.product} · ${shoppingOrigin(need) ?? 'Artículo suelto'}`}>Editar</a>
                    </li>
                  {/each}
                </ul>
              </article>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="intro">No hay pendientes de compra para esta semana.</p>
      {/if}
    </section>

    {#if fulfilled.length}
      <section class="card">
        <h2>Pendientes cubiertos</h2>
        <ul class="list">
          {#each fulfilled as need (need.id)}
            <li class="row">
              <div class="details"><strong>{need.product} · {describeQuantity(need.quantity, need.unit)}</strong><small>{shoppingOrigin(need) ?? 'Artículo suelto'}</small></div>
              <a href={`${base}?${query({ editar: need.id })}#pendiente`} aria-label={`Editar ${need.product} · ${shoppingOrigin(need) ?? 'Artículo suelto'}`}>Editar</a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if data.fromInventory.length}
      <section class="card">
        <h2>Cubierto con inventario</h2>
        <ul class="list">
          {#each data.fromInventory as entry (entry.id)}
            <li class="row"><strong>{entry.name} · {describeQuantity(entry.filled, entry.unit)}</strong><a href={`${mealsBase}/${entry.mealId}`}>{entry.mealName}</a></li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>

  <div class="stack">
    {#if data.selectedPurchase}
      {#key `${data.week.start}/${data.selectedPurchase.key}`}
        <PurchaseForm group={data.selectedPurchase} week={data.week.start} today={data.today} receipt={data.receipt}
          draft={purchaseError?.draft} message={purchaseError?.message} back={`${base}?${query()}`}
          action={`?/purchase&${query({ producto: data.selectedPurchase.product, unidad: data.selectedPurchase.unit })}#compra`} />
      {/key}
    {/if}

    {#key `${data.week.start}/${data.edit?.id}/${data.sourceMeal?.id}/${data.sourcePreparation?.id}`}
      <section class="card" id="pendiente">
        <h2>{data.edit ? 'Editar pendiente' : 'Añadir pendiente'}</h2>
        <form method="POST" action={needAction} class="fields">
          <input type="hidden" name="week" value={data.week.start} />
          {#if data.edit}<input type="hidden" name="needId" value={data.edit.id} />{/if}
          <label>Producto <input name="product" maxlength="120" defaultValue={needError?.draft.product ?? data.edit?.product ?? ''} required /></label>
          <div class="paired">
            <label>Cantidad necesaria <input name="quantity" inputmode="decimal" defaultValue={needError?.draft.quantity ?? (data.edit ? quantityText(data.edit.quantity) : '1')} required /></label>
            <label>Unidad <input name="unit" maxlength="30" defaultValue={needError?.draft.unit ?? data.edit?.unit ?? 'piezas'} required /></label>
          </div>
          {#if data.edit}
            <small>{shoppingOrigin(data.edit) ?? 'Artículo suelto'}</small>
          {:else if data.sourceMeal}
            <input type="hidden" name="mealId" value={data.sourceMeal.id} />
            {#if data.sourcePreparation}<input type="hidden" name="preparationId" value={data.sourcePreparation.id} />{/if}
            <small>{data.sourceMeal.name}{data.sourcePreparation ? ` · ${data.sourcePreparation.name}` : ''}</small>
          {:else if data.meals.length}
            <label>Vincular al plan
              <select name="mealId" value={needError?.section === 'add' ? needError.draft.mealId : ''}>
                <option value="">Artículo suelto</option>
                {#each data.meals as meal (meal.id)}<option value={meal.id}>{meal.date} · {meal.name}</option>{/each}
              </select>
            </label>
          {/if}
          {#if needError}<p class="error" role="alert">{needError.message}</p>{/if}
          <div class="row">
            <button>Guardar pendiente</button>
            {#if data.edit || data.sourceMeal}<a href={`${base}?${query()}`}>Volver a la lista</a>{/if}
          </div>
        </form>
        {#if data.edit}
          <form method="POST" action={`?/remove&${query({ editar: data.edit.id })}#pendiente`} class="remove">
            <input type="hidden" name="week" value={data.week.start} />
            <input type="hidden" name="needId" value={data.edit.id} />
            <button class="secondary">Quitar pendiente</button>
          </form>
        {/if}
      </section>
    {/key}

    <section class="card">
      <h2>Compras registradas</h2>
      {#if data.purchases.length}
        <ul class="list">
          {#each data.purchases as purchase (purchase.id)}
            <li>
              <div class="details">
                <strong>{purchase.product} · {describeQuantity(purchase.quantity, purchase.unit)}</strong>
                <small>{dateFormat.format(utcDate(purchase.date))}</small>
                {#if purchase.batchId}
                  <a href={`/hogares/${data.household.id}/inventario?lote=${purchase.batchId}#tanda`}>Ver tanda en inventario</a>
                {/if}
              </div>
              {#if purchase.coverage.length}
                <ul class="sources">
                  {#each purchase.coverage as entry}
                    <li>{describeQuantity(entry.quantity, purchase.unit)} · {entry.source ?? 'Artículo suelto'}</li>
                  {/each}
                </ul>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="intro">Todavía no hay compras registradas esta semana.</p>
      {/if}
    </section>
  </div>
</div>

<style>
  .week-nav { display: flex; flex-wrap: wrap; gap: .65rem 1rem; margin-bottom: 1.2rem; }
  .sources { padding: .35rem 0 0 .7rem; margin: 0; list-style: none; color: var(--muted); font-size: .88rem; }
  .list .sources li { border-top: 0; padding: .35rem 0; }
  .paired { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: .75rem; }
  .remove { margin-top: .75rem; }
</style>

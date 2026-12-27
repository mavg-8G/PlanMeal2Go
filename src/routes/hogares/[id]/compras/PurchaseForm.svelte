<script lang="ts">
  import { untrack } from 'svelte';
  import { describeQuantity, parseQuantity, quantityText, stockLocations } from '$lib/inventory';
  import { allocatePurchase, remainingNeed, shoppingOrigin, type ShoppingGroup } from '$lib/shopping';

  let { group, action, week, today, receipt, draft, message, back }: {
    group: ShoppingGroup;
    action: string;
    week: string;
    today: string;
    receipt: string;
    draft?: {
      quantity: string; date: string; receipt: string; addToInventory: boolean; location: string; target: string | null;
      manual: boolean; distribution: { id: string; amount: string }[];
    };
    message?: string;
    back: string;
  } = $props();

  let amount = $state(untrack(() => draft?.quantity ?? (group.pending ? quantityText(group.pending) : '')));
  let manual = $state(untrack(() => draft?.manual ?? false));
  let addToInventory = $state(untrack(() => draft?.addToInventory ?? false));
  let overrides = $state<Record<string, string>>(untrack(() =>
    Object.fromEntries(draft?.distribution.map(({ id, amount }) => [id, amount]) ?? [])
  ));
  const suggested = $derived(new Map(
    allocatePurchase(group.needs, parseQuantity(amount) ?? 0)
      .map(({ needId, quantity }) => [needId, quantityText(quantity)])
  ));
</script>

<section class="card purchase-form" id="compra">
  <h2>Registrar compra de {group.product}</h2>
  <form method="POST" {action} class="fields">
    <input type="hidden" name="week" value={week} />
    <input type="hidden" name="receipt" value={draft?.receipt || receipt} />
    <input type="hidden" name="product" value={group.product} />
    <input type="hidden" name="unit" value={group.unit} />
    <div class="paired">
      <label>Cantidad comprada ({group.unit}) <input name="quantity" inputmode="decimal" bind:value={amount} required /></label>
      <label>Fecha de compra <input type="date" name="date" defaultValue={draft?.date ?? today} required /></label>
    </div>
    {#if group.needs.length}
      <label class="inline"><input type="checkbox" name="distribution" value="manual" bind:checked={manual} /> Repartir manualmente</label>
      {#if manual}
        <fieldset class="fields">
          <legend>Cuánto cubre de cada pendiente</legend>
          {#each group.needs as need (need.id)}
            <label>
              {shoppingOrigin(need) ?? 'Artículo suelto'} · faltan {describeQuantity(remainingNeed(need), need.unit)}
              <input type="hidden" name="needId" value={need.id} />
              <input name="coverage" inputmode="decimal" value={overrides[need.id] ?? suggested.get(need.id) ?? '0'}
                oninput={(event) => overrides[need.id] = event.currentTarget.value} />
            </label>
          {/each}
        </fieldset>
      {:else}
        <small>La compra cubre primero las comidas más próximas. Lo que sobre queda sin asignar.</small>
      {/if}
    {/if}
    <label class="inline"><input type="checkbox" name="addToInventory" value="yes" bind:checked={addToInventory} /> Añadir al inventario</label>
    {#if addToInventory}
      <div class="paired">
        <label>Ubicación
          <select name="location" value={draft?.location || 'refrigerador'}>
            {#each stockLocations as location (location)}<option value={location}>{location}</option>{/each}
          </select>
        </label>
        <label>Fecha objetivo <input type="date" name="target" defaultValue={draft?.target ?? ''} /></label>
      </div>
      <small>Se añade toda la compra y se reserva para las comidas la parte que las cubre.</small>
    {/if}
    {#if message}<p class="error" role="alert">{message}</p>{/if}
    <div class="row"><button>Guardar compra</button><a href={back}>Volver a la lista</a></div>
  </form>
</section>

<style>
  .purchase-form { border-color: #9baa91; }
  .paired { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: .75rem; }
  .fields label.inline { display: flex; align-items: center; gap: .45rem; }
  .inline input { width: auto; accent-color: var(--green); }
  fieldset { min-width: 0; margin: 0; padding: .8rem; border: 1px solid var(--line); border-radius: .55rem; }
  legend { padding-inline: .25rem; font-weight: 650; }
</style>

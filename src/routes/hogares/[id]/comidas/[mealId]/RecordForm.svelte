<script lang="ts">
  import { untrack } from 'svelte';
  import { describeFree, stockLocations, type Batch, type RecordDraft } from '#lib/inventory';

  let { draft, batches, members, affected, message, completed }: {
    draft: RecordDraft;
    batches: (Batch & { free: number })[];
    members: { id: string; name: string }[];
    affected: { id: string; name: string }[];
    message?: string;
    completed: boolean;
  } = $props();

  let nextKey = 0;
  let usage = $state(untrack(() => draft.usage.map((row) => ({ ...row, key: nextKey++ }))));
  let outputs = $state(untrack(() => draft.outputs.map((row) => ({ ...row, key: nextKey++ }))));
  const options = $derived(batches.filter((lot) => lot.balance > 0 || draft.usage.some(({ batchId }) => batchId === lot.id)));

  function addUsage() {
    usage.push({ key: nextKey++, batchId: '', quantity: '' });
  }

  function addOutput(mode: 'yield' | 'leftovers') {
    outputs.push({ key: nextKey++, preparationId: '', name: '', mode, total: '', served: '0', location: 'refrigerador', target: '' });
  }
</script>

<section class="card record-card" id="registro">
  <h2>{completed ? 'Corregir registro' : 'Registrar lo que se comió'}</h2>
  <form method="POST" action="?/record&registrar=1#registro" class="fields">
    <input type="hidden" name="revision" value={draft.revision} />
    {#if message}<p class="error" role="alert">{message}</p>{/if}
    <fieldset class="diners">
      <legend>Quién comió</legend>
      {#each members as member (member.id)}
        <label><input type="checkbox" name="participants" value={member.id} defaultChecked={draft.participants.includes(member.id)} /> {member.name}</label>
      {/each}
    </fieldset>

    {#if options.length || usage.length}
      <fieldset class="entry-list">
        <legend>Crudos usados o porciones servidas del inventario</legend>
        {#each usage as row (row.key)}
          <div class="entry fields">
            <label>Tanda usada
              <select name="useBatch" bind:value={row.batchId} required>
                <option value="">Elige una tanda</option>
                {#each options as lot (lot.id)}
                  <option value={lot.id}>{lot.name} · {lot.date} · {lot.location} · {describeFree(lot.free, lot.unit)}</option>
                {/each}
              </select>
            </label>
            <label>Cantidad usada <input name="useQuantity" inputmode="decimal" bind:value={row.quantity} required /></label>
            <button type="button" class="secondary" onclick={() => usage = usage.filter(({ key }) => key !== row.key)}>Quitar uso</button>
          </div>
        {/each}
        {#if options.length}<button type="button" class="secondary" onclick={addUsage}>Añadir tanda usada</button>{/if}
      </fieldset>
    {/if}

    <fieldset class="entry-list">
      <legend>Preparaciones cocinadas</legend>
      {#each outputs as output (output.key)}
        <div class="entry fields">
          <input type="hidden" name="preparationId" value={output.preparationId} />
          <label>Nombre de la preparación <input name="outputName" bind:value={output.name} maxlength="120" required /></label>
          <label>Qué vas a registrar
            <select name="outputMode" bind:value={output.mode}>
              <option value="yield">Rendimiento y consumo</option>
              <option value="leftovers">Solo sobrantes</option>
            </select>
          </label>
          <div class="paired quantities">
            <label>{output.mode === 'leftovers' ? 'Porciones sobrantes' : 'Porciones que rindió'}
              <input name="outputTotal" inputmode="numeric" bind:value={output.total} required />
            </label>
            {#if output.mode === 'yield'}
              <label>Porciones servidas <input name="outputServed" inputmode="numeric" bind:value={output.served} /></label>
            {:else}
              <input type="hidden" name="outputServed" value="0" />
            {/if}
          </div>
          <div class="paired">
            <label>Ubicación
              <select name="outputLocation" bind:value={output.location}>
                {#each stockLocations as location (location)}<option value={location}>{location}</option>{/each}
              </select>
            </label>
            <label>Fecha objetivo <input type="date" name="outputTarget" bind:value={output.target} /></label>
          </div>
          {#if !output.preparationId}
            <button type="button" class="secondary" onclick={() => outputs = outputs.filter(({ key }) => key !== output.key)}>Quitar preparación</button>
          {/if}
        </div>
      {/each}
      <div class="row add-output">
        <button type="button" class="secondary" onclick={() => addOutput('yield')}>Añadir preparación</button>
        <button type="button" class="secondary" onclick={() => addOutput('leftovers')}>Añadir solo sobrantes</button>
      </div>
    </fieldset>

    {#if affected.length}
      <div class="reassignment">
        <strong>Comidas que quedarían incompletas</strong>
        <ul>{#each affected as meal (meal.id)}<li>{meal.name}<input type="hidden" name="affectedMeal" value={meal.id} /></li>{/each}</ul>
        <label><input type="checkbox" name="reassign" value="yes" /> Reasignar esas reservas a este registro</label>
      </div>
    {/if}
    <button>Guardar registro</button>
  </form>
</section>

<style>
  .record-card { margin-bottom: 1.2rem; }
  fieldset { margin: 0; min-width: 0; border: 1px solid var(--line); border-radius: .55rem; padding: .8rem; }
  legend { padding-inline: .25rem; font-weight: 650; }
  .diners { display: flex; gap: .55rem 1rem; flex-wrap: wrap; }
  .diners label, .reassignment label { display: flex; align-items: center; }
  input[type='checkbox'] { width: auto; accent-color: var(--green); }
  .entry-list { display: grid; gap: .75rem; }
  .entry { padding: .8rem; background: var(--moss); border-radius: .45rem; }
  @media (min-width: 48rem) {
    .entry { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .paired { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: .7rem; }
  .quantities { grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); }
  .paired label { align-content: end; }
  .add-output { justify-content: flex-start; }
  .reassignment { padding: .8rem; background: var(--peach); border-radius: .55rem; }
</style>

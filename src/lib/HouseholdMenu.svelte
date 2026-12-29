<script lang="ts">
  import { page } from '$app/state';
  import type { LayoutData } from '../routes/$types';
  import { householdDestination } from './household-navigation';
  import Dropdown from './Dropdown.svelte';
  import Icon from './Icon.svelte';
  let { data }: { data: LayoutData } = $props();
  const households = $derived(data.households.map((household) => {
    const current = household.id === data.activeHousehold?.id;
    return { ...household, current, href: current ? `${page.url.pathname}${page.url.search}${page.url.hash}` : householdDestination(household.id, page.url) };
  }));
</script>

{#if data.activeHousehold}
  <Dropdown id="household-menu" label="Hogares" triggerClass="household-switch" triggerLabel={`Cambiar de hogar. Actual: ${data.activeHousehold.name}`}>
    {#snippet trigger()}
      <span class="switch-icon"><Icon name="home" size={18} /></span>
      <span class="details"><strong>{data.activeHousehold?.name}</strong></span>
      <Icon name="down" size={16} />
    {/snippet}
    {#snippet children({ close })}
      {#each households as household (household.id)}
        <a class="dropdown-item" href={household.href} aria-label={household.name} aria-current={household.current ? 'true' : undefined} data-sveltekit-preload-data="false" onclick={(event) => { if (household.current) event.preventDefault(); close(); }}>
          <Icon name="home" size={18} />
          <span class="details"><strong>{household.name}</strong><small>{household.role === 'owner' ? 'Propietario' : 'Miembro'}{household.current ? ' · Hogar actual' : ''}</small></span>
          {#if household.current}<span class="current-check"><Icon name="check" size={18} /></span>{/if}
        </a>
      {/each}
    {/snippet}
  </Dropdown>
{/if}

<style>
  .details { flex: 1; }
  .current-check { margin-left: auto; flex-shrink: 0; }
</style>

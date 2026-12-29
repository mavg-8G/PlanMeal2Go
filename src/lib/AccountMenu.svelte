<script lang="ts">
  import type { LayoutData } from '../routes/$types';
  import Dropdown from './Dropdown.svelte';
  import Icon from './Icon.svelte';
  import ThemePicker from './ThemePicker.svelte';
  let { data }: { data: LayoutData } = $props();
</script>

<Dropdown id="account-menu" label="Menú">
  {#snippet trigger()}<Icon name="menu" size={18} /><span>Menú</span>{/snippet}
  {#snippet heading()}
    <div class="details"><strong>{data.user?.name ?? 'Menú'}</strong>{#if data.user}<small>@{data.user.username}</small>{/if}</div>
  {/snippet}
  {#snippet children({ close })}
    {#if data.user}
      {#if data.households.length}
        <a class="dropdown-item" href="/hogares?seleccionar" onclick={close}><Icon name="home" size={18} />Cambiar de hogar</a>
      {/if}
      <a class="dropdown-item" href="/hogares?crear" onclick={close}><Icon name="plus" size={18} />Crear nuevo hogar</a>
      <hr />
    {/if}
    <ThemePicker compact />
    <hr />
    {#if data.user}
      <form method="POST" action="/salir" onsubmit={close}><button class="dropdown-item" type="submit"><Icon name="logout" size={18} />Cerrar sesión</button></form>
    {:else}
      <a class="dropdown-item" href="/acceso" onclick={close}><Icon name="users" size={18} />Iniciar sesión</a>
    {/if}
  {/snippet}
</Dropdown>

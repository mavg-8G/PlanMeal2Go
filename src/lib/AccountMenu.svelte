<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import type { LayoutData } from '../routes/$types';
  import Icon from './Icon.svelte';
  import ThemePicker from './ThemePicker.svelte';

  let { data }: { data: LayoutData } = $props();
  let dialog = $state<HTMLDialogElement>();
  let trigger = $state<HTMLButtonElement>();
  let open = $state(false);
  let ready = $state(false);
  let top = $state(0);
  let right = $state(0);

  function positionMenu() {
    if (!trigger) return;
    const bounds = trigger.getBoundingClientRect();
    top = Math.max(8, Math.min(bounds.bottom + 6, window.innerHeight - 160));
    right = Math.max(8, window.innerWidth - bounds.right);
  }

  function closeMenu() {
    if (!open) return;
    dialog?.close();
    open = false;
    trigger?.focus({ preventScroll: true });
  }

  function toggleMenu() {
    if (open) return closeMenu();
    positionMenu();
    dialog?.showModal();
    open = true;
  }

  function dismissOutside(event: MouseEvent) {
    if (event.target !== dialog || !dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeMenu();
  }

  afterNavigate(closeMenu);
  onMount(() => { ready = true; });
</script>

<svelte:window onresize={positionMenu} />

<button bind:this={trigger} type="button" class="header-control" aria-label="Menú" aria-haspopup="dialog" aria-expanded={open} aria-controls="account-menu" disabled={!ready} onclick={toggleMenu}>
  <Icon name="menu" size={18} /><span>Menú</span>
</button>

<dialog bind:this={dialog} id="account-menu" class="account-dropdown" aria-label="Menú" style:top={`${top}px`} style:right={`${right}px`} style:max-height={`calc(100dvh - ${top}px - .75rem)`} onclick={dismissOutside} onkeydown={(event) => { if (event.key === 'Escape') closeMenu(); }} onclose={() => open = false}>
  <div class="dropdown-heading">
    <div class="details"><strong>{data.user?.name ?? 'Menú'}</strong>{#if data.user}<small>@{data.user.username}</small>{/if}</div>
    <button class="dropdown-close" type="button" aria-label="Cerrar menú" onclick={closeMenu}><Icon name="close" size={18} /></button>
  </div>
  {#if data.user}
    {#if data.households.length}
      <a class="dropdown-item" href="/hogares?seleccionar" onclick={closeMenu}><Icon name="home" size={18} />Cambiar de hogar</a>
    {/if}
    <a class="dropdown-item" href="/hogares?crear" onclick={closeMenu}><Icon name="plus" size={18} />Crear nuevo hogar</a>
    <hr />
  {/if}
  {#if open}<ThemePicker compact />{/if}
  <hr />
  {#if data.user}
    <form method="POST" action="/salir" onsubmit={closeMenu}><button class="dropdown-item logout" type="submit"><Icon name="logout" size={18} />Cerrar sesión</button></form>
  {:else}
    <a class="dropdown-item" href="/acceso" onclick={closeMenu}><Icon name="users" size={18} />Iniciar sesión</a>
  {/if}
</dialog>

<style>
  .account-dropdown { position: fixed; inset: auto; left: auto; margin: 0; width: min(20rem, calc(100vw - 1rem)); padding: .5rem; border: 1px solid var(--line); border-radius: .8rem; background: var(--surface); color: var(--ink); box-shadow: 0 12px 40px #0002; overflow-y: auto; overscroll-behavior: contain; }
  .account-dropdown::backdrop { background: transparent; }
  .dropdown-heading { display: flex; justify-content: space-between; align-items: center; gap: .75rem; padding: .35rem .5rem .65rem; margin-bottom: .2rem; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
  .dropdown-heading strong { font-size: .9rem; }
  .dropdown-heading small { font-size: .75rem; }
  .dropdown-close { width: 2rem; min-height: 2rem; padding: 0; border: 0; border-radius: .4rem; color: var(--muted); background: transparent; flex-shrink: 0; }
  .dropdown-item { display: flex; align-items: center; justify-content: flex-start; gap: .65rem; width: 100%; min-height: 2.75rem; padding: .6rem .65rem; border: 0; border-radius: .45rem; background: transparent; color: var(--ink); font-size: .85rem; font-weight: 500; text-decoration: none; text-align: left; }
  .dropdown-item:hover, .dropdown-close:hover { background: var(--moss); color: var(--deep); }
  hr { margin: .4rem 0; border: 0; border-top: 1px solid var(--line); }
  form { margin: 0; }
</style>

<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import Icon from './Icon.svelte';

  let { id, label, triggerLabel = label, triggerClass = 'header-control', trigger, heading, children }: {
    id: string;
    label: string;
    triggerLabel?: string;
    triggerClass?: string;
    trigger: Snippet;
    heading?: Snippet;
    children: Snippet<[{ close: () => void }]>;
  } = $props();
  let dialog = $state<HTMLDialogElement>();
  let button = $state<HTMLButtonElement>();
  let open = $state(false);
  let ready = $state(false);
  let top = $state(0);
  let right = $state(0);

  function positionMenu() {
    if (!button) return;
    const bounds = button.getBoundingClientRect();
    top = Math.max(8, Math.min(bounds.bottom + 6, window.innerHeight - 160));
    right = Math.max(8, window.innerWidth - bounds.right);
  }

  function close() {
    if (!open) return;
    dialog?.close();
    open = false;
    button?.focus({ preventScroll: true });
  }

  function toggle() {
    if (open) return close();
    positionMenu();
    dialog?.showModal();
    open = true;
  }

  function dismissOutside(event: MouseEvent) {
    if (event.target !== dialog || !dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  }

  afterNavigate(close);
  onMount(() => { ready = true; });
</script>

<svelte:window onresize={positionMenu} />

<button bind:this={button} type="button" class={triggerClass} aria-label={triggerLabel} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} disabled={!ready} onclick={toggle}>
  {@render trigger()}
</button>

<dialog bind:this={dialog} {id} class="app-dropdown" aria-label={label} style:top={`${top}px`} style:right={`${right}px`} style:max-height={`calc(100dvh - ${top}px - .75rem)`} onclick={dismissOutside} onkeydown={(event) => { if (event.key === 'Escape') close(); }} onclose={() => open = false}>
  <div class="dropdown-heading">
    {#if heading}{@render heading()}{:else}<strong>{label}</strong>{/if}
    <button class="dropdown-close" type="button" aria-label={`Cerrar ${label.toLocaleLowerCase('es')}`} onclick={close}><Icon name="close" size={18} /></button>
  </div>
  {#if open}{@render children({ close })}{/if}
</dialog>

<style>
  .app-dropdown { position: fixed; inset: auto; left: auto; margin: 0; width: min(20rem, calc(100vw - 1rem)); padding: .5rem; border: 1px solid var(--line); border-radius: .8rem; background: var(--surface); color: var(--ink); box-shadow: 0 12px 40px #0002; overflow-y: auto; overscroll-behavior: contain; }
  .app-dropdown::backdrop { background: transparent; }
  .dropdown-heading { display: flex; justify-content: space-between; align-items: center; gap: .75rem; padding: .35rem .5rem .65rem; margin-bottom: .2rem; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; }
  .dropdown-heading :global(strong) { font-size: .9rem; }
  .dropdown-heading :global(small) { font-size: .75rem; }
  .dropdown-close { width: 2rem; min-height: 2rem; padding: 0; border: 0; border-radius: .4rem; color: var(--muted); background: transparent; flex-shrink: 0; }
  .app-dropdown :global(.dropdown-item) { display: flex; align-items: center; justify-content: flex-start; gap: .65rem; width: 100%; min-height: 2.75rem; padding: .6rem .65rem; border: 0; border-radius: .45rem; background: transparent; color: var(--ink); font-size: .85rem; font-weight: 500; text-decoration: none; text-align: left; overflow-wrap: anywhere; }
  .app-dropdown :global(.dropdown-item:hover), .app-dropdown :global(.dropdown-item[aria-current]), .dropdown-close:hover { background: var(--moss); color: var(--deep); }
  .app-dropdown :global(hr) { margin: .4rem 0; border: 0; border-top: 1px solid var(--line); }
  .app-dropdown :global(form) { margin: 0; }
</style>

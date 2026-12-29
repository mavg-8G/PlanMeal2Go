<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  type Theme = 'auto' | 'light' | 'dark';
  let { compact = false }: { compact?: boolean } = $props();
  let theme = $state<Theme>('auto');
  const options = [
    { value: 'light', label: 'Claro', glyph: 'sun' },
    { value: 'dark', label: 'Oscuro', glyph: 'moon' },
    { value: 'auto', label: 'Automático', glyph: 'auto' }
  ] as const;

  onMount(() => {
    const current = document.documentElement.dataset.theme;
    if (current === 'light' || current === 'dark') theme = current;
  });

  function selectTheme(value: Theme) {
    theme = value;
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem('planmeal-theme', value); } catch { /* Keep the choice for this visit. */ }
  }
</script>

<fieldset class={{ compact }}>
  <legend>Apariencia</legend>
  {#if !compact}<p class="intro">Elige el tema de la aplicación. Automático sigue la configuración de tu dispositivo.</p>{/if}
  <div class="theme-options">
    {#each options as option}
      <label class={{ selected: theme === option.value }}>
        {#if !compact}<span class={`theme-preview ${option.value}`} aria-hidden="true"><span class="preview-nav"></span><span class="preview-hero"></span><span class="preview-card"></span><Icon name={option.glyph} size={16} /></span>{/if}
        <span class="theme-label"><input type="radio" name="theme" aria-label={option.label} value={option.value} checked={theme === option.value} onchange={() => selectTheme(option.value)} />{option.label}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
  legend { padding: 0; margin-bottom: .75rem; font-size: 1.15rem; font-weight: 650; }
  .theme-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .65rem; }
  label { min-width: 0; padding: .6rem; border: 1px solid var(--line); border-radius: .75rem; cursor: pointer; }
  label.selected { background: var(--moss); border-color: var(--green); }
  .theme-label { display: flex; align-items: center; gap: .3rem; font-size: .78rem; margin-top: .65rem; }
  input { flex-shrink: 0; margin: 0; }
  .theme-preview { position: relative; display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; padding: .45rem; height: 5rem; border: 1px solid #dfe4d8; border-radius: .35rem; background: #f6f5ef; color: #2b604a; overflow: hidden; }
  .preview-nav { grid-column: 1 / -1; height: .3rem; width: 60%; background: #bec8b9; border-radius: .2rem; }
  .preview-hero { grid-column: 1 / -1; background: #2b604a; border-radius: .2rem; height: 1.5rem; }
  .preview-card { background: #fffefa; border: 1px solid #dfe4d8; border-radius: .2rem; height: 1.4rem; }
  .theme-preview :global(svg) { align-self: center; justify-self: end; }
  .dark { background: #132018; border-color: #35493a; color: #acd7b7; }
  .dark .preview-nav { background: #647a69; }
  .dark .preview-hero { background: #acd7b7; }
  .dark .preview-card { background: #283e30; border-color: #35493a; }
  .auto { background: linear-gradient(90deg, #f6f5ef 50%, #132018 50%); }
  .auto .preview-hero { background: linear-gradient(90deg, #2b604a 50%, #acd7b7 50%); }
  .auto :global(svg) { color: #acd7b7; }
  .compact { padding: .3rem .5rem; }
  .compact legend { margin-bottom: .5rem; font-size: .75rem; font-weight: 600; color: var(--muted); }
  .compact .theme-options { gap: .35rem; }
  .compact label { display: flex; justify-content: center; min-height: 2.75rem; padding: .4rem .2rem; border-radius: .45rem; }
  .compact .theme-label { margin: 0; font-size: .72rem; }
  @media (max-width: 25rem) { label { padding: .4rem; } .theme-options { gap: .4rem; } .theme-label { font-size: .68rem; } }
</style>

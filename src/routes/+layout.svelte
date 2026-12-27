<script lang="ts">
  import './app.css';
  let { children } = $props();
</script>

<svelte:head>
  <meta name="theme-color" content="#f5f4ed" />
</svelte:head>

<header class="site-header">
  <a class="brand" href="/">
    <span class="brand-mark" aria-hidden="true">✦</span>
    PlanMeal2Go
  </a>
</header>

<main class="shell">
  {@render children()}
</main>

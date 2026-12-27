<script lang="ts">
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  const inviteQuery = $derived(data.invitation ? `&invitacion=${data.invitation.token}` : '');
</script>

<svelte:head><title>Acceso · PlanMeal2Go</title></svelte:head>

<h1 class="title">Acceso</h1>
{#if data.invitation}
  <p class="intro">Te invitaron al hogar <strong>{data.invitation.name}</strong> con el correo <strong>{data.invitation.email}</strong>.</p>
{/if}

<div class="grid">
  <section class="card">
    <h2>Iniciar sesión</h2>
    <form method="POST" action={`?/login${inviteQuery}`} class="fields">
      {#if data.invitation}<input type="hidden" name="token" value={data.invitation.token} />{/if}
      <label>Correo
        {#if data.invitation}
          <input name="email" type="email" autocomplete="username" value={data.invitation.email} readonly required />
        {:else}
          <input name="email" type="email" autocomplete="username" maxlength="254" required />
        {/if}
      </label>
      <label>Contraseña <input name="password" type="password" autocomplete="current-password" maxlength="128" required /></label>
      {#if form?.loginError}<p class="error" role="alert">{form.loginError}</p>{/if}
      <button>Entrar</button>
    </form>
  </section>

  {#if data.invitation || data.setupEnabled}
    <section class="card">
      <h2>Crear cuenta</h2>
      <form method="POST" action={`?/register${inviteQuery}`} class="fields">
        {#if data.invitation}<input type="hidden" name="token" value={data.invitation.token} />{/if}
        <label>Nombre <input name="name" autocomplete="name" maxlength="80" required /></label>
        <label>Correo
          {#if data.invitation}
            <input name="email" type="email" autocomplete="username" value={data.invitation.email} readonly required />
          {:else}
            <input name="email" type="email" autocomplete="username" maxlength="254" required />
          {/if}
        </label>
        <label>Contraseña <input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required /><small>Mínimo 12 caracteres.</small></label>
        {#if !data.invitation}
          <label>Clave de alta <input name="setupKey" type="password" autocomplete="off" maxlength="256" required /></label>
        {/if}
        {#if form?.registerError}<p class="error" role="alert">{form.registerError}</p>{/if}
        <button>Crear cuenta</button>
      </form>
    </section>
  {/if}
</div>

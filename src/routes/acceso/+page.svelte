<script lang="ts">
  import cover from '../../lib/assets/meal-cover.jpg';
  import { usernameHelp, usernameMaxLength, usernameMinLength, usernamePattern } from '#lib/username';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  const inviteQuery = $derived(data.invitation ? `&invitacion=${data.invitation.token}` : '');
</script>

<svelte:head><title>Acceso · PlanMeal2Go</title></svelte:head>

<div class="access-layout">
  <div class="access-cover">
    <img src={cover} width="900" height="900" alt="" fetchpriority="high" />
    <div class="cover-message"><span class="eyebrow">MENOS IMPROVISAR. MÁS DISFRUTAR.</span><p>Una mesa bien pensada.<br />Una semana más tranquila.</p><span>Tu menú, tus compras y tu cocina, conectados.</span></div>
  </div>
  <div class="access-content">
    <span class="section-kicker">BIENVENIDO A TU MESA</span>
    <h1 class="title">Acceso</h1>
    {#if data.invitation}
      <p class="intro">Te invitaron al hogar <strong>{data.invitation.name}</strong> para el usuario <strong>{data.invitation.username}</strong>.</p>
    {:else}
      <p class="intro">Organiza el menú, las compras y el inventario de tu hogar.</p>
    {/if}

    <div class="stack">
      <section class="card">
        <h2>Iniciar sesión</h2>
        <form method="POST" action={`?/login${inviteQuery}`} class="fields">
          {#if data.invitation}<input type="hidden" name="token" value={data.invitation.token} />{/if}
          <label>Nombre de usuario
            {#if data.invitation}
              <input name="username" type="text" autocomplete="username" value={data.invitation.username} readonly required />
            {:else}
              <input name="username" type="text" autocomplete="username" minlength={usernameMinLength} maxlength={usernameMaxLength} pattern={usernamePattern} required />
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
            <label>Nombre visible (opcional) <input name="name" autocomplete="name" maxlength="80" /></label>
            <label>Nombre de usuario
              {#if data.invitation}
                <input name="username" type="text" autocomplete="username" value={data.invitation.username} readonly required />
              {:else}
                <input name="username" type="text" autocomplete="username" minlength={usernameMinLength} maxlength={usernameMaxLength} pattern={usernamePattern} required />
                <small>{usernameHelp}</small>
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
  </div>
</div>

<style>
  .access-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, .9fr); gap: clamp(1.25rem, 5vw, 4.5rem); max-width: 70rem; margin-inline: auto; }
  .access-cover { position: relative; min-height: 32rem; overflow: hidden; border-radius: 1.65rem; background: var(--deep); box-shadow: var(--shadow); }
  .access-cover img { position: absolute; width: 100%; height: 100%; object-fit: cover; object-position: 52% 45%; animation: settle-in .7s ease-out both; }
  .access-cover::after { content: ''; position: absolute; inset: 30% 0 0; background: linear-gradient(transparent, #10271de8); }
  .cover-message { position: absolute; z-index: 1; bottom: 2.25rem; left: 2rem; right: 2rem; color: #fff9ee; }
  .cover-message .eyebrow { color: #d3e6cf; font-size: .6rem; }
  .cover-message p { font-family: var(--display); font-size: clamp(1.7rem, 3vw, 2.6rem); letter-spacing: -.035em; line-height: 1.2; margin: .75rem 0 1rem; }
  .cover-message > span:last-child { color: #e2e8dd; font-size: .8rem; }
  .access-content { min-width: 0; align-self: center; padding-block: .45rem; animation: lift-in .36s ease-out both; }
  .access-content button { width: 100%; }
  @media (max-width: 43rem) {
    .access-layout { grid-template-columns: minmax(0, 1fr); gap: 1.25rem; }
    .access-cover { min-height: 0; height: clamp(7rem, 27vw, 14rem); border-radius: 1.1rem; }
    .cover-message { bottom: 1rem; left: 1.25rem; }
    .cover-message p { font-size: 1.25rem; margin: 0; }
    .cover-message .eyebrow, .cover-message > span:last-child { display: none; }
    .access-content { padding: 0; }
  }
</style>

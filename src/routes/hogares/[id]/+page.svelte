<script lang="ts">
  import { usernameMaxLength, usernameMinLength, usernamePattern } from '#lib/username';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  const date = $derived(new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short', timeZone: data.household.timezone }));
</script>

<svelte:head><title>{data.household.name} · PlanMeal2Go</title></svelte:head>

<div class="section-hero">
  <div>
    <a class="trail" href="/hogares">← Mis hogares</a>
    <h1 class="title">{data.household.name}</h1>
    <p class="intro">{data.household.timezone} · {data.household.members.length} {data.household.members.length === 1 ? 'miembro' : 'miembros'}</p>
  </div>
  <div class="hero-actions">
    <a class="button accent" href={`/hogares/${data.household.id}/calendario`}>Ver calendario <span aria-hidden="true">→</span></a>
    <form method="POST" action="/salir"><button class="secondary">Cerrar sesión</button></form>
  </div>
</div>

<div class="grid">
  <section class="card">
    <h2>Miembros</h2>
    <ul class="list">
      {#each data.household.members as member (member.id)}
        <li class="row">
          <div class="details"><strong>{member.name}</strong><small>{member.username}</small></div>
          <span class="pill">{member.role === 'owner' ? 'Propietario' : 'Miembro'}</span>
          {#if data.household.role === 'owner' && member.role === 'member'}
            <form method="POST" action="?/remove">
              <input type="hidden" name="memberId" value={member.id} />
              <button class="secondary" aria-label={`Quitar a ${member.name}`}>Quitar</button>
            </form>
          {/if}
        </li>
      {/each}
    </ul>
  </section>

  {#if data.household.role === 'owner'}
    <div class="stack">
      <section class="card">
        <h2>Invitar a alguien</h2>
        <form method="POST" action="?/invite" class="fields">
          <label>Nombre de usuario de la persona <input name="username" type="text" minlength={usernameMinLength} maxlength={usernameMaxLength} pattern={usernamePattern} required /></label>
          {#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
          <button>Generar enlace</button>
        </form>
        {#if form?.invitationUrl}
          <div class="share fields" role="status">
            <label>Enlace para compartir <input readonly value={form.invitationUrl} /></label>
            <small>Copia el enlace ahora. Es de un solo uso y vence en siete días.</small>
          </div>
        {/if}
      </section>
      {#if data.household.invitations.length}
        <section class="card">
          <h2>Invitaciones pendientes</h2>
          <ul class="list">
            {#each data.household.invitations as invite (invite.id)}
              <li class="row">
                <div class="details"><strong>{invite.username}</strong><small>Vence el {date.format(invite.expires_at)}</small></div>
                <form method="POST" action="?/revoke">
                  <input type="hidden" name="invitationId" value={invite.id} />
                  <button class="secondary" aria-label={`Revocar invitación de ${invite.username}`}>Revocar</button>
                </form>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
  {/if}
</div>

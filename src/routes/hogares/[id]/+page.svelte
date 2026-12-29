<script lang="ts">
  import { usernameMaxLength, usernameMinLength, usernamePattern } from '#lib/username';
  import Icon from '../../../lib/Icon.svelte';
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
  const date = $derived(new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short', timeZone: data.household.timezone }));
</script>

<svelte:head><title>{data.household.name} · PlanMeal2Go</title></svelte:head>

<div class="section-hero">
  <div>
    <a class="trail" href="/hogares?seleccionar">← Cambiar de hogar</a>
    <span class="eyebrow">TU COCINA, EN ORDEN</span>
    <h1 class="title">{data.household.name}</h1>
    <p class="intro">{data.household.timezone} · {data.household.members.length} {data.household.members.length === 1 ? 'miembro' : 'miembros'}</p>
  </div>
  <div class="hero-actions">
    <a class="button accent" href={`/hogares/${data.household.id}/calendario`}>Ver calendario <span aria-hidden="true">→</span></a>
  </div>
</div>

<nav class="shortcut-grid" aria-label="Accesos rápidos">
  <a class="shortcut" href={`/hogares/${data.household.id}/calendario`}>
    <span class="icon-tile"><Icon name="calendar" size={23} /></span><Icon name="arrow" size={18} />
    <span class="details"><strong>Planificar comidas</strong><small>Una semana con menos improvisación.</small></span>
  </a>
  <a class="shortcut" href={`/hogares/${data.household.id}/compras`}>
    <span class="icon-tile"><Icon name="shopping" size={23} /></span><Icon name="arrow" size={18} />
    <span class="details"><strong>Organizar compras</strong><small>Lo que hace falta, en una sola lista.</small></span>
  </a>
  <a class="shortcut" href={`/hogares/${data.household.id}/inventario`}>
    <span class="icon-tile"><Icon name="pantry" size={23} /></span><Icon name="arrow" size={18} />
    <span class="details"><strong>Revisar inventario</strong><small>Aprovecha lo que ya tienes en casa.</small></span>
  </a>
</nav>

<div class="grid">
  <section class="card">
    <span class="section-kicker">MEJOR EN COMPAÑÍA</span>
    <h2>Miembros</h2>
    <ul class="list">
      {#each data.household.members as member (member.id)}
        <li class="row">
          <div class="member-profile"><span class="member-avatar" aria-hidden="true">{member.name.slice(0, 1).toLocaleUpperCase('es')}</span><div class="details"><strong>{member.name}</strong><small>@{member.username}</small></div></div>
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
        <span class="section-kicker">COMPARTE TU MESA</span>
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

<style>
  .member-profile { display: flex; gap: .75rem; align-items: center; min-width: 0; }
  .member-avatar { display: grid; place-items: center; flex-shrink: 0; width: 2.5rem; height: 2.5rem; border-radius: 50%; background: var(--peach); color: var(--ink); font-family: var(--display); font-size: 1.1rem; }
</style>

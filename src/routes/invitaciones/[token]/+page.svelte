<script lang="ts">
  import type { PageProps } from './$types';
  let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Invitación · PlanMeal2Go</title></svelte:head>

<section class="card narrow">
  <h1 class="title">Unirte a {data.invitation.name}</h1>
  {#if data.user?.username === data.invitation.username}
    <p class="intro">Acepta la invitación para acceder al hogar con tu cuenta.</p>
    <form method="POST" action="?/accept" class="fields">
      {#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
      <button>Aceptar invitación</button>
    </form>
  {:else if data.user}
    <p class="intro">Este enlace se creó para {data.invitation.username}. Cierra la sesión actual y vuelve a abrir el enlace con ese usuario.</p>
    <form method="POST" action="/salir"><button class="secondary">Cerrar sesión</button></form>
  {:else}
    <p class="intro">Entra o crea tu cuenta para aceptar la invitación de {data.invitation.username}.</p>
    <a class="button" href={`/acceso?invitacion=${data.token}`}>Continuar</a>
  {/if}
</section>

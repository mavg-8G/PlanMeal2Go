<script lang="ts">
  import { calendarWeek, mealSlots, type CalendarView } from '#lib/calendar';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: 'UTC' });
  const dayShortFormat = new Intl.DateTimeFormat('es', { weekday: 'short', timeZone: 'UTC' });
  const rangeFormat = new Intl.DateTimeFormat('es', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  });
  const utcDate = (date: string) => new Date(`${date}T00:00:00Z`);
  const weekLabel = $derived(rangeFormat.formatRange(utcDate(data.week.start), utcDate(data.week.end)));
  const base = $derived(`/hogares/${data.household.id}/calendario`);
  const inventoryPath = $derived(`/hogares/${data.household.id}/inventario`);
  const mealPath = (id: string) => `/hogares/${data.household.id}/comidas/${id}`;
  const alertsByMeal = $derived.by(() => {
    const alerts = new Map<string, Set<string>>();
    for (const entry of data.reservationAlerts) {
      const current = alerts.get(entry.mealId) ?? new Set<string>();
      if (entry.filled < entry.quantity) current.add('Reserva incompleta');
      if (entry.beforePreparation) current.add('Antes de la preparación');
      if (entry.afterTarget) current.add('Después de la fecha objetivo');
      alerts.set(entry.mealId, current);
    }
    return alerts;
  });

  function query(week = data.week.start, view: CalendarView = data.view, extra: Record<string, string> = {}) {
    return new URLSearchParams({ semana: week, vista: view, ...extra }).toString();
  }

  const formQuery = $derived(query(data.week.start, data.view, data.edit
    ? { editar: data.edit.id }
    : { nueva: '1', fecha: data.addDate, turno: data.addSlot }));
  const selectedDiners = $derived(form?.values?.participants ?? data.edit?.participants.map(({ id }) => id) ?? [data.userId]);
  const selectedSlot = $derived(form?.values?.slot ?? data.edit?.slot ?? data.addSlot);
  const days = $derived.by(() => {
    const meals = new Map<string, typeof data.meals>();
    for (const meal of data.meals) {
      const key = `${meal.date}/${meal.slot}`;
      const existing = meals.get(key);
      if (existing) existing.push(meal);
      else meals.set(key, [meal]);
    }
    return data.week.days.map((date) => {
      const day = utcDate(date);
      return {
        date,
        weekday: dayFormat.format(day),
        short: dayShortFormat.format(day).replace('.', ''),
        number: day.getUTCDate(),
        slots: mealSlots.map((slot) => ({ ...slot, meals: meals.get(`${date}/${slot.value}`) ?? [] }))
      };
    });
  });
</script>

<svelte:head><title>Calendario · {data.household.name} · PlanMeal2Go</title></svelte:head>

<div class="section-hero calendar-header">
  <div>
    <a class="trail" href={`/hogares/${data.household.id}`}>← {data.household.name}</a>
    <h1 class="title">Calendario semanal</h1>
    <p class="intro">{weekLabel} <span>· {data.household.timezone}</span></p>
  </div>
  <a class="button accent" href={`${base}?${query(data.week.start, data.view, { nueva: '1' })}#comida`}><span aria-hidden="true">＋</span> Nueva comida</a>
</div>

{#if data.expiring.length}
  <aside class="date-notice" aria-label="Inventario para usar pronto">
    <strong>Para usar pronto</strong>
    <a href={inventoryPath}>{data.expiring.length} {data.expiring.length === 1 ? 'tanda' : 'tandas'} con fecha objetivo próxima o vencida</a>
    <span>{data.expiring.slice(0, 3).map(({ name }) => name).join(', ')}</span>
  </aside>
{/if}

<div class="calendar-controls">
  <nav class="switch" aria-label="Vista del calendario">
    <a href={`${base}?${query(data.week.start, 'hogar')}`} aria-current={data.view === 'hogar' ? 'page' : undefined}>Hogar</a>
    <a href={`${base}?${query(data.week.start, 'mi-semana')}`} aria-current={data.view === 'mi-semana' ? 'page' : undefined}>Mi semana</a>
  </nav>
  <nav class="week-navigation" aria-label="Navegación semanal">
    {#if data.week.previous}<a aria-label="Semana anterior" href={`${base}?${query(data.week.previous)}`}><span aria-hidden="true">←</span><span class="week-direction">Anterior</span></a>{/if}
    <a href={`${base}?${query(calendarWeek(data.today).start)}`}>Esta semana</a>
    {#if data.week.next}<a aria-label="Semana siguiente" href={`${base}?${query(data.week.next)}`}><span class="week-direction">Siguiente</span><span aria-hidden="true">→</span></a>{/if}
  </nav>
</div>

{#if data.showForm}
  {#key formQuery}
  <section class="card calendar-form" id="comida">
    <h2>{data.edit ? 'Editar comida' : 'Nueva comida'}</h2>
    <form method="POST" action={`?/save&${formQuery}#comida`} class="fields">
      {#if data.edit}<input type="hidden" name="mealId" value={data.edit.id} />{/if}
      <label>Nombre de la comida
        <input name="name" maxlength="120" defaultValue={form?.values?.name ?? data.edit?.name ?? ''} required />
      </label>
      <div class="date-fields">
        <label>Fecha <input type="date" name="date" min="0001-01-01" max="9999-12-31" defaultValue={form?.values?.date ?? data.edit?.date ?? data.addDate} required /></label>
        <label>Turno
          <select name="slot" value={selectedSlot} required>
            {#each mealSlots as slot (slot.value)}<option value={slot.value}>{slot.label}</option>{/each}
          </select>
        </label>
      </div>
      <fieldset class="diners">
        <legend>Comensales</legend>
        {#each data.members as member (member.id)}
          <label><input type="checkbox" name="participants" value={member.id} defaultChecked={selectedDiners.includes(member.id)} /> {member.name}</label>
        {/each}
      </fieldset>
      {#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
      <div class="form-actions">
        <button>Guardar comida</button>
        <button class="secondary" name="intent" value="record">Guardar y registrar</button>
        <a href={`${base}?${query()}`}>Volver al calendario</a>
      </div>
    </form>
    {#if data.edit}
      <form class="remove-meal" method="POST" action={`?/remove&${query()}`}>
        <input type="hidden" name="mealId" value={data.edit.id} />
        <button class="secondary">Eliminar comida</button>
      </form>
    {/if}
  </section>
  {/key}
{/if}

<nav class="day-jump" aria-label="Días de la semana">
  {#each days as day (day.date)}
    <a href={`#dia-${day.date}`} aria-label={`${day.weekday} ${day.number}`} aria-current={day.date === data.today ? 'date' : undefined}>
      <span>{day.short}</span><strong>{day.number}</strong>
    </a>
  {/each}
</nav>

<div class="week-grid">
  {#each days as day (day.date)}
    <section id={`dia-${day.date}`} class={['day', { 'current-day': day.date === data.today }]} aria-label={day.weekday}>
      <h2><time datetime={day.date} aria-current={day.date === data.today ? 'date' : undefined}>{day.weekday} <strong>{day.number}</strong></time></h2>
      {#each day.slots as slot (slot.value)}
        <section class="meal-slot" aria-label={`${slot.label} del ${day.weekday}`}>
          <div class="slot-header">
            <h3>{slot.label}</h3>
            <a class="add-meal" aria-label={`Añadir ${slot.label.toLowerCase()} del ${day.weekday}`}
              href={`${base}?${query(data.week.start, data.view, { nueva: '1', fecha: day.date, turno: slot.value })}#comida`}>+</a>
          </div>
          {#if slot.meals.length}
            <ul class="meals">
              {#each slot.meals as meal (meal.id)}
                <li>
                  {#if meal.status === 'planned'}
                    <a href={`${base}?${query(data.week.start, data.view, { editar: meal.id })}#comida`} aria-label={`Editar ${meal.name}`}>{meal.name}</a>
                    <a class="meal-details" href={mealPath(meal.id)} aria-label={`Preparar o registrar ${meal.name}`}>Preparar o registrar</a>
                  {:else}
                    <a href={mealPath(meal.id)} aria-label={`Ver registro de ${meal.name}`}>{meal.name}</a>
                    <small>Realizada</small>
                  {/if}
                  <small>{meal.participants.map(({ name }) => name).join(', ') || 'Sin comensales'}</small>
                  {#each alertsByMeal.get(meal.id) ?? [] as alert (alert)}<small class="meal-warning">{alert}</small>{/each}
                </li>
              {/each}
            </ul>
          {:else}
            <span class="empty-slot" aria-hidden="true">—</span>
          {/if}
        </section>
      {/each}
    </section>
  {/each}
</div>

<style>
  .calendar-header { padding: 0; margin-bottom: .8rem; border-radius: 0; background: transparent; color: var(--ink); }
  .calendar-header::after { display: none; }
  .calendar-header .title { font-family: inherit; font-size: clamp(1.35rem, 2.4vw, 1.85rem); font-weight: 650; letter-spacing: -.035em; margin-bottom: .3rem; }
  .calendar-header .intro { color: var(--muted); font-size: .82rem; }
  .calendar-header .trail { color: var(--muted); margin-bottom: .4rem; font-size: .75rem; }
  .calendar-controls, .week-navigation, .form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem; }
  .calendar-controls { justify-content: space-between; margin-bottom: .75rem; }
  .switch, .week-navigation { display: flex; align-items: center; padding: .23rem; background: var(--surface); border: 1px solid var(--line); border-radius: .85rem; }
  .switch a, .week-navigation a { padding: .5rem .72rem; min-height: 2.5rem; border-radius: .63rem; display: inline-flex; gap: .42rem; align-items: center; justify-content: center; text-decoration: none; font-weight: 700; font-size: .88rem; transition: background-color .18s, color .18s; }
  .switch a[aria-current="page"] { background: var(--hero); color: #fff; }
  .week-navigation a:hover, .switch a:not([aria-current]):hover { background: var(--moss); }
  .week-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .5rem; }
  .day { min-width: 0; border: 1px solid var(--line); border-radius: 1rem; background: var(--surface); box-shadow: var(--shadow); }
  .day:target, .current-day { border-color: #ba8c70; }
  .day h2 { margin: 0; padding: .75rem; background: var(--moss); border-radius: calc(1rem - 1px) calc(1rem - 1px) 0 0; font-size: .92rem; text-transform: capitalize; }
  .day time { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: .2rem .4rem; }
  .day h2 strong { font-family: var(--display); font-size: 1.75rem; font-weight: 500; line-height: 1; }
  .current-day h2 { background: var(--peach); }
  .day:target h2 { background: var(--hero); color: #fff; }
  .meal-slot { padding: .4rem .55rem .65rem; border-bottom: 1px solid var(--line); min-height: 4.65rem; }
  .meal-slot:last-child { border-bottom: 0; }
  .slot-header { display: flex; align-items: center; justify-content: space-between; gap: .2rem; }
  .slot-header h3 { margin: 0; font-size: .76rem; letter-spacing: -.025em; }
  .add-meal { display: grid; flex-shrink: 0; place-items: center; width: 2rem; min-height: 2rem; color: var(--deep); background: var(--moss); text-decoration: none; border-radius: .58rem; font-size: 1.2rem; font-weight: 650; transition: background-color .18s, transform .2s; }
  .add-meal:hover { background: var(--apricot); transform: scale(1.07); }
  .add-meal:active { transform: scale(.95); }
  .empty-slot { color: var(--muted); }
  .meals { display: grid; gap: .4rem; list-style: none; margin: .4rem 0 0; padding: 0; }
  .meals li { display: grid; gap: .24rem; background: var(--moss); border-radius: .55rem; border-inline-start: 2px solid #718f7e; padding: .46rem; overflow-wrap: anywhere; }
  .meals a { font-size: .86rem; font-weight: 700; }
  .meals small { font-size: .75rem; }
  .meals .meal-details { font-size: .75rem; font-weight: 500; }
  .meals .meal-warning { color: var(--warning); }
  .calendar-form { max-width: 43rem; margin-bottom: 1.3rem; }
  .date-notice { display: flex; flex-wrap: wrap; gap: .45rem .8rem; margin-bottom: 1.1rem; padding: .8rem 1rem; border: 1px solid #ebcdb3; border-radius: .8rem; background: var(--peach); overflow-wrap: anywhere; }
  .date-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
  .diners { display: flex; flex-wrap: wrap; gap: .4rem .8rem; min-width: 0; margin: 0; padding: .5rem .75rem; border: 1px solid var(--line); border-radius: .7rem; }
  .diners label { display: inline-flex; align-items: center; gap: .45rem; min-height: 2.75rem; }
  .diners input { width: 1.1rem; height: 1.1rem; }
  .diners legend { padding-inline: .25rem; font-weight: 700; }
  .remove-meal { margin-top: .9rem; }
  .day-jump { display: none; }

  @supports (grid-template-rows: subgrid) {
    @media (min-width: 43.001rem) {
      .day { display: grid; grid-row: span 4; grid-template-rows: subgrid; row-gap: 0; }
    }
  }
  @media (max-width: 75rem) { .week-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  @media (max-width: 57rem) { .week-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 43rem) {
    .calendar-controls { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: .45rem; }
    .switch, .week-navigation { justify-content: center; gap: .12rem; }
    .switch a, .week-navigation a { min-height: 2.75rem; padding-inline: .43rem; font-size: .79rem; white-space: nowrap; }
    .week-navigation a[aria-label] { min-width: 2.75rem; }
    .week-direction { display: none; }
    .day-jump { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .25rem; margin-bottom: .85rem; }
    .day-jump a { display: grid; place-items: center; gap: .22rem; padding: .45rem 0; min-height: 3.2rem; border: 1px solid var(--line); border-radius: .65rem; background: var(--surface); text-transform: capitalize; font-size: .69rem; text-decoration: none; }
    .day-jump strong { font-size: .98rem; }
    .day-jump a[aria-current], .day-jump a:hover { background: var(--hero); border-color: var(--hero); color: #fff; }
    .week-grid { grid-template-columns: minmax(0, 1fr); gap: .85rem; }
    .day h2 { padding: .8rem 1rem; }
    .meal-slot { min-height: 0; padding: .4rem .75rem .5rem; }
    .slot-header h3 { font-size: .91rem; }
    .add-meal { width: 2.75rem; min-height: 2.75rem; }
    .empty-slot { display: none; }
  }
  @media (max-width: 22.5rem) { .calendar-controls { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 26rem) {
    .date-fields { grid-template-columns: minmax(0, 1fr); }
  }
</style>

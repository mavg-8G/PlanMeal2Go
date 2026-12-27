<script lang="ts">
  import { calendarWeek, mealSlots, type CalendarView } from '$lib/calendar';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
  const dayFormat = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: 'UTC' });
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
        number: day.getUTCDate(),
        slots: mealSlots.map((slot) => ({ ...slot, meals: meals.get(`${date}/${slot.value}`) ?? [] }))
      };
    });
  });
</script>

<svelte:head><title>Calendario · {data.household.name} · PlanMeal2Go</title></svelte:head>

<div class="calendar-header">
  <div>
    <a href={`/hogares/${data.household.id}`}>← {data.household.name}</a>
    <h1 class="title">Calendario semanal</h1>
    <p class="week-label">{weekLabel} <span>· {data.household.timezone}</span></p>
  </div>
  <div class="form-actions">
    <a class="button secondary" href={`/hogares/${data.household.id}/compras?semana=${data.week.start}`}>Compras</a>
    <a class="button secondary" href={inventoryPath}>Inventario</a>
    <a class="button" href={`${base}?${query(data.week.start, data.view, { nueva: '1' })}#comida`}>Nueva comida</a>
  </div>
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
    {#if data.week.previous}<a href={`${base}?${query(data.week.previous)}`}>← Semana anterior</a>{/if}
    <a href={`${base}?${query(calendarWeek(data.today).start)}`}>Esta semana</a>
    {#if data.week.next}<a href={`${base}?${query(data.week.next)}`}>Semana siguiente →</a>{/if}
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

<div class="week-grid">
  {#each days as day (day.date)}
    <section class={['day', { 'current-day': day.date === data.today }]} aria-label={day.weekday}>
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
  .calendar-header, .calendar-controls, .week-navigation, .form-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: .75rem 1rem;
  }
  .calendar-header, .calendar-controls { justify-content: space-between; }
  .calendar-header { margin-bottom: 1.65rem; }
  .week-label { margin: 0; color: var(--muted); line-height: 1.5; }
  .week-label span { white-space: nowrap; }
  .calendar-controls { margin-bottom: 1.1rem; }
  .switch { display: flex; padding: .2rem; background: #e7e9dd; border-radius: .65rem; }
  .switch a { padding: .55rem .85rem; border-radius: .5rem; text-decoration: none; font-weight: 650; }
  .switch a[aria-current="page"] { background: var(--green); color: white; }
  .week-navigation a { padding-block: .4rem; font-size: .9rem; }
  .week-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .55rem; }
  .day { min-width: 0; border: 1px solid var(--line); border-radius: .75rem; background: #fffef9; }
  .day h2 { margin: 0; padding: .7rem; border-bottom: 1px solid var(--line); font-size: .9rem; text-transform: capitalize; }
  .day time { display: flex; align-items: baseline; justify-content: space-between; gap: .3rem; }
  .day h2 strong { font-family: Georgia, serif; font-size: 1.45rem; line-height: 1; }
  .current-day h2 { background: #e7eee0; border-radius: .75rem .75rem 0 0; color: #233d2c; }
  .meal-slot { padding: .45rem .6rem .65rem; border-bottom: 1px solid var(--line); min-height: 4.25rem; }
  .meal-slot:last-child { border-bottom: 0; }
  .slot-header { display: flex; align-items: center; justify-content: space-between; gap: .25rem; }
  .slot-header h3 { margin: 0; font-size: .8rem; }
  .add-meal { display: grid; place-items: center; width: 1.65rem; min-height: 1.65rem; text-decoration: none; border-radius: .35rem; font-size: 1.15rem; }
  .add-meal:hover { background: #e7eee0; }
  .empty-slot { color: var(--muted); }
  .meals { display: grid; gap: .4rem; list-style: none; margin: .25rem 0 0; padding: 0; }
  .meals li { display: grid; gap: .25rem; background: #eef0e5; border-radius: .4rem; padding: .4rem; overflow-wrap: anywhere; }
  .meals a { font-size: .87rem; font-weight: 650; }
  .meals small { font-size: .75rem; }
  .calendar-form { max-width: 36rem; margin-bottom: 1.3rem; }
  .date-notice { display: flex; flex-wrap: wrap; gap: .45rem .8rem; margin-bottom: 1.1rem; padding: .8rem 1rem; border-radius: .55rem; background: #f7ecd5; overflow-wrap: anywhere; }
  .meals .meal-details { font-size: .73rem; font-weight: 500; }
  .meals .meal-warning { color: #773a18; }
  .date-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
  select { width: 100%; padding: .65rem .75rem; border: 1px solid #aeb6a7; border-radius: .45rem; color: var(--ink); background: white; font: inherit; }
  .diners { display: flex; flex-wrap: wrap; gap: .4rem .8rem; min-width: 0; margin: 0; padding: .5rem .75rem; border: 1px solid var(--line); border-radius: .55rem; }
  .diners label { display: inline-flex; align-items: center; min-height: 2rem; }
  .diners input { width: auto; accent-color: var(--green); }
  .diners legend { padding-inline: .25rem; font-weight: 650; }
  .remove-meal { margin-top: .9rem; }

  @media (max-width: 64rem) { .week-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 38rem) { .week-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 28rem) { .week-grid, .date-fields { grid-template-columns: minmax(0, 1fr); } }
</style>

# Plan de implementación de PlanMeal2Go

## Alcance y decisiones

El producto permite coordinar desayunos, almuerzos y meriendas, saber para quién es cada comida, aprovechar lo que ya hay en casa y reunir las compras pendientes de la semana.

- **Hogar** muestra todas las comidas a sus miembros. **Mi semana** muestra aquellas en las que participa la persona que consulta. En un mismo horario caben varios menús.
- Cada hogar comparte una lista de compras y el inventario de alimentos crudos y preparaciones cocinadas. Las porciones cocinadas se reservan al planear.
- La lista se arma indicando manualmente qué hay y qué falta comprar. Las recetas detalladas, el cálculo automático de ingredientes y la conversión automática de unidades quedan para una fase posterior.
- Para esta versión, se propone una semana de lunes a domingo según la zona horaria del hogar. El calendario y las compras se organizan por semana. El inventario, las fechas objetivo y las reservas siguen vigentes entre semanas.

## Arquitectura y despliegue

- **Aplicación:** SvelteKit con TypeScript para las vistas, las acciones de formularios y las reglas de servidor. Un único servicio web simplifica el despliegue.
- **Datos:** SQL Server 2025 con Kysely, Tedious y migraciones T-SQL versionadas. Usar cantidades decimales para ingredientes y compras, y porciones enteras para preparaciones cocinadas. El plan propone una porción de cada preparación por comensal y permite ajustar el total.
- **Acceso:** Better Auth para cuentas y sesiones. Alta mediante invitación al hogar, con enlace de uso único y caducidad. La aplicación comprueba la pertenencia al hogar en cada lectura y escritura. Un propietario administra miembros e invitaciones y los miembros editan el plan, los sobrantes y las compras.
- **Servidor:** Docker Compose con aplicación y SQL Server 2025 Express por defecto. La base queda en la red interna con volumen persistente. El proxy inverso del servidor termina HTTPS. Documentar variables, alta inicial del propietario, migraciones, comprobación de salud, actualizaciones, copias de seguridad y restauración en una base vacía.
- **Pruebas:** Vitest para reglas, pruebas de integración contra SQL Server 2025 y Playwright para recorridos con dos cuentas. Ejecutar integración y recorridos con datos independientes por prueba.

## Modelo de datos y reglas

| Entidad | Datos y reglas principales |
|---|---|
| Hogar y miembros | Zona horaria, rol e invitaciones. Todos los datos operativos pertenecen a un hogar. |
| Comida y participantes | Fecha local, horario, título, participantes y estado planificado, realizado o cancelado. Se puede registrar una comida realizada sin planificación previa. Una comida admite varios componentes y cantidades distintas. |
| Preparación planificada | Ingredientes crudos vinculados manualmente y rendimiento previsto opcional. Otras comidas pueden asignarse porciones previstas de esta preparación. |
| Tanda de inventario | Alimento o preparación, cantidad, unidad, origen y fecha, ubicación y fecha objetivo opcional. Guardar cada tanda por separado, incluso cuando tenga el mismo nombre que otra. |
| Asignación y movimiento | Una asignación compromete stock de una tanda o porciones previstas. Los movimientos guardan altas, consumo, descarte y correcciones. La cantidad física es la suma de movimientos. La cantidad libre es la física menos las reservas vigentes de esa tanda. |
| Necesidad de compra y compra registrada | Semana, producto, unidad y cantidad. La necesidad puede venir de una preparación o ser un artículo suelto. La compra guarda cantidad real, cobertura de pendientes e incorporación opcional al inventario. |

### Registrar y ajustar comidas

1. **Planear.** Seleccionar comensales y componentes. Vincular ingredientes crudos o reservar porciones de una tanda cocinada. Mostrar por separado el stock físico, lo reservado y lo libre. Una asignación futura se muestra como prevista hasta que exista la tanda.
2. **Cocinar.** Registrar ingredientes usados y rendimiento real por componente. Descontar los ingredientes y crear las tandas cocinadas en una sola operación. Si se registra también el consumo inmediato, descontarlo antes de asignar lo que queda a otras comidas.
3. **Confirmar.** Ajustar quién comió y qué cantidad se sirvió de cada componente. Liberar la parte de la reserva que no se usó. Cubrir un consumo mayor con porciones libres. Si hace falta tomar porciones ya reservadas, pedir una reasignación explícita y mostrar qué comida quedará incompleta.
4. **Registrar solo lo que sobró.** Permitir el alta rápida de las porciones restantes por componente. El descuento de ingredientes crudos es opcional y requiere indicar la cantidad usada. El flujo de rendimiento total y el de sobrantes deben producir el mismo saldo cuando describen la misma comida.
5. **Resolver cambios.** Mover una comida conserva sus reservas y vuelve a comprobar fechas y dependencias. Cancelarla las libera. Si se descarta una tanda reservada o el rendimiento real es menor al previsto, mostrar los faltantes en las comidas afectadas. Aplicar las porciones disponibles a las comidas pendientes por orden de fecha y horario, con desempate estable y opción de reasignar manualmente. Avisar si una comida queda programada antes de la preparación que la abastece.
6. **Mantener el inventario visible.** Mostrar crudos y cocinados próximos a su fecha objetivo al abrir la semana. Al elegir una tanda, ordenar primero las de fecha objetivo más cercana. Advertir si una comida queda después de esa fecha. El usuario fija y ajusta la fecha objetivo y registra el descarte cuando corresponda.

### Armar y usar la lista de compras

1. Desde una preparación, añadir producto, cantidad y unidad de lo que falta. Desde la lista, añadir artículos sueltos. Mantener el vínculo con las comidas para explicar cada cantidad.
2. Agrupar por producto y unidad dentro de la semana. Mostrar el total pendiente y el desglose por comida. Si el mismo producto está en piezas y kilos, mostrar dos renglones.
3. Registrar compras parciales o por paquetes. Proponer cubrir primero los pendientes asociados a comidas más próximas y permitir ajustar el reparto. Si se necesitan dos pechugas y se compran cuatro, se cubren dos pendientes. Si se elige guardar la compra en inventario, se dan de alta las cuatro y se vinculan dos a la preparación cubierta.
4. Al editar o quitar una preparación, recalcular su parte pendiente y conservar el historial de lo comprado. Si se mueve a otra semana, trasladar la parte pendiente con ella. Los artículos sueltos permanecen en la semana en que se añadieron.

### Integridad de los datos

Las operaciones que cambian cantidades se ejecutan en transacciones. Validar disponibilidad bajo bloqueo antes de reservar, confirmar consumo o aplicar cobertura de compras. Evitar saldos negativos, reservas duplicadas y altas repetidas cuando se reintenta una confirmación o una compra. Las correcciones dejan un movimiento de ajuste. Si un ajuste afecta reservas vigentes, se aplica la regla de faltantes y se informa a los miembros en el plan.

## Orden de implementación

| Etapa | Entrega | Criterio para avanzar |
|---|---|---|
| 1. Base y acceso | Proyecto SvelteKit, base SQL Server 2025, migraciones, Compose de desarrollo, cuentas, hogares e invitaciones | Dos cuentas pueden entrar en el mismo hogar. Una cuenta externa queda aislada. |
| 2. Calendario | Navegación semanal, participantes, vistas Hogar y Mi semana, edición de comidas | La pareja puede tener menús individuales o compartidos en el mismo horario y verlos desde ambas cuentas. |
| 3. Inventario y registro | Tandas crudas y cocinadas, rendimiento, consumo y sobrantes, reservas y fechas objetivo | El flujo de las cuatro pechugas cuadra desde la compra hasta la confirmación de las comidas siguientes. |
| 4. Compras semanales | Necesidades manuales, agrupación, compras parciales, historial y alta opcional en inventario | Ambos ven los mismos pendientes y los cambios de menú actualizan la lista sin duplicar movimientos. |
| 5. Validación y despliegue | Recorrido de aceptación con dos cuentas, revisión móvil, Compose de producción y guía operativa | Se levanta desde cero, se actualiza con datos existentes y una copia se restaura con éxito. |

## Plan de pruebas

| ID | Nivel | Escenario y resultado esperado |
|---|---|---|
| A1 | Integración y E2E | Invitar a la pareja y aceptar. Ambos ven y editan el hogar. Un enlace usado o caducado se rechaza. |
| A2 | Integración | Una cuenta de otro hogar intenta consultar o editar por ID una comida, tanda o compra. Se deniega la operación sin modificar datos. |
| P1 | E2E | Crear almuerzos separados para ambos el martes y uno compartido el jueves. Hogar muestra los tres y cada vista personal muestra su almuerzo del martes y el del jueves. |
| P2 | Integración | Navegar entre domingo y lunes con una zona horaria distinta a UTC. Las comidas y las compras pertenecen a la semana local correcta y el stock conserva su saldo. |
| I1 | Integración y E2E | Comprar 4 pechugas, cocinar 2 y registrar 4 porciones. Servir 2. Quedan 2 pechugas crudas y 2 porciones cocinadas. Registrar ensalada en la misma comida y verificar el saldo independiente. |
| I2 | Integración | Registrar directamente 2 porciones sobrantes al descontar 2 pechugas. El saldo coincide con I1. Repetir con descuento crudo omitido y verificar que incrementa solo el stock cocinado. |
| I3 | Integración | Reservar 2 porciones del mismo pollo para el jueves. Confirmar 1 consumida. Queda 1 porción física y libre. Verificar por separado que cancelar libera toda la reserva y mover conserva la cantidad. |
| I4 | Integración | Confirmar consumo por encima de la reserva. Se usan primero porciones libres. Si hay que tomar de otra comida, exigir confirmación y reflejar allí el faltante. |
| I5 | Integración | Una preparación prevista para 4 rinde 3. Se consumen 2 al cocinar y se asigna la restante a una comida que esperaba 2. La comida muestra 1 porción faltante. |
| I6 | Integración y E2E | Crear dos tandas con fechas objetivo distintas. Se ofrece primero la de fecha más cercana y se avisa si el uso previsto la supera. Descartar una tanda reservada reduce el stock y marca el faltante. |
| I7 | Integración | Dos usuarios intentan reservar la última porción a la vez. Solo una reserva se confirma. Repetir una confirmación de consumo y comprobar que el movimiento se registra una sola vez. |
| I8 | Integración | Ajustar una comida registrada y comprobar que la corrección deja historial y mantiene los saldos coherentes. Rechazar cantidades negativas y cantidades fraccionarias en porciones. |
| C1 | Unitarias y E2E | Añadir 1 lechuga desde cada una de dos comidas y café manualmente. La lista muestra 2 lechugas con su origen y un renglón de café. Un producto anotado en kilos y piezas conserva ambas unidades. |
| C2 | Integración y E2E | De 2 lechugas pendientes, comprar 1 y comprobar que queda 1. Comprar 4 pechugas cuando faltaban 2 y guardarlas en inventario. Se registra una única alta de 4, con 2 vinculadas y 2 libres. |
| C3 | Integración | Eliminar una comida antes de comprar reduce la cantidad pendiente. Eliminarla después conserva la compra. Mover una comida a otra semana traslada solo la parte pendiente y mantiene los artículos sueltos en su lista. |
| C4 | Integración | Repetir la solicitud de compra y comprobar que el stock y la cobertura se registran una sola vez. Dos compras concurrentes pueden quedar registradas como compras reales distintas, pero no pueden cubrir dos veces el mismo pendiente. |
| D1 | Operativa | Arrancar Compose con volumen nuevo, aplicar migraciones, crear el primer hogar y comprobar salud. Reiniciar y verificar persistencia. |
| D2 | Operativa | Restaurar una copia en una base vacía y verificar cuentas, comidas, saldos, reservas y compras. Aplicar una migración sobre datos existentes y repetir el recorrido principal. |

La aceptación final se hace con dos cuentas y una compra semanal completa. Cada persona debe poder planear sus comidas, compartir un almuerzo, registrar lo que cocinó, reutilizar un sobrante y ver cómo se actualizan el inventario y los pendientes cuando cambia el menú.

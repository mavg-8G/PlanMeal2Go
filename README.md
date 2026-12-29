# PlanMeal2Go

[PlanMeal2Go](PLAN_IMPLEMENTACION.md) permite crear hogares compartidos y planificar su menú semanal. Usa SvelteKit, Better Auth y MariaDB.

Al entrar, la aplicación abre el último hogar utilizado en ese navegador; si aún no perteneces a ninguno, te permite crear el primero. El botón **Menú** abre un desplegable sobre la pantalla actual para cambiar de hogar, crear otro, elegir el tema **Claro**, **Oscuro** o **Automático**, y cerrar sesión. Puedes cerrarlo con Escape, con el botón de cierre o pulsando fuera. El tema automático sigue al dispositivo y la elección se conserva al recargar.

El botón del hogar también abre un desplegable con los hogares disponibles y señala el actual. Cambiar de hogar conserva la sección, la semana y la vista del calendario. Desde el detalle de una comida, abre el calendario del nuevo hogar.

Desde un hogar, abre **Ver calendario** para planear desayunos, almuerzos y meriendas de lunes a domingo según su zona horaria. Puedes programar varios menús en un mismo turno, elegir los comensales de cada comida y moverla a otra fecha. La vista **Hogar** muestra el plan completo. **Mi semana** muestra las comidas en las que participas.

Desde el calendario, abre **Inventario** para dar de alta crudos o cocinados, editar la ubicación y la fecha objetivo, y registrar descartes. Cada tanda muestra su saldo físico, reservado y libre. El calendario avisa desde tres días antes de la fecha objetivo y también señala las reservas posteriores a esa fecha o con cantidades pendientes.

En cada comida, **Preparar o registrar** permite reservar tandas o planear un rendimiento para días posteriores. Al registrar lo que comieron, indica los comensales, los crudos usados o las porciones tomadas de otras tandas y el rendimiento de cada preparación. Puedes indicar también las porciones servidas al cocinar o registrar solo las que sobraron. Para una comida espontánea, usa **Guardar y registrar** al crearla. El registro libera lo que sobró de la reserva. Si necesita tomar porciones reservadas para otras comidas, muestra cuáles quedarían incompletas y pide confirmación.

En **Compras**, ambos miembros comparten una lista por semana. Añade artículos sueltos o usa **Añadir a compras** desde una comida o preparación. La lista agrupa el mismo producto cuando coincide la unidad y muestra qué comidas dependen de él. Si mueves una comida, sus pendientes pasan a la semana correspondiente.

Al registrar una compra parcial, la app propone cubrir primero las comidas más próximas. Puedes repartir la cantidad manualmente. **Añadir al inventario** guarda toda la cantidad comprada como una tanda cruda y reserva para cada comida la parte que la cubre. Las compras registradas siguen en el historial cuando editas un pendiente o cancelas una comida.

## Instalar en el móvil

- **iPhone.** Abre PlanMeal2Go en Safari. Pulsa **Compartir → Añadir a pantalla de inicio**, activa **Abrir como app web** si aparece y toca **Añadir**.
- **Android.** Abre PlanMeal2Go en Chrome. En el menú **⋮**, elige **Instalar aplicación**. En algunas versiones aparece dentro de **Añadir a pantalla de inicio**.

Desde el icono, PlanMeal2Go se abre sin la barra del navegador. La app requiere conexión para consultar y guardar los datos del hogar.

## Ejecutar en el servidor

1. Copia `.env.example` a `.env`. Define contraseñas distintas para `MARIADB_ROOT_PASSWORD` y `MARIADB_APP_PASSWORD` con mayúsculas, minúsculas, números y símbolos. Define `BETTER_AUTH_SECRET` y `OWNER_SETUP_KEY` con dos valores aleatorios distintos de al menos 32 caracteres. Puedes usar `openssl rand -hex 32` para cada uno de estos dos secretos.
2. Configura `ORIGIN` con la URL pública exacta, por ejemplo `https://comidas.example.com`, sin barra final. Configura el proxy inverso del servidor para terminar HTTPS y dirigir esa URL a `127.0.0.1:3000` o al puerto que definas en `APP_PORT`. Para probar en el mismo equipo puedes usar `http://localhost:3000`.
3. Ejecuta `docker compose up -d --build` y comprueba el estado con `docker compose ps -a`. Compose usa la imagen `mariadb:lts-ubi`. El servicio `db-init` crea la base `planmeal`, aplica migraciones y configura el acceso del usuario `planmeal_app`. Debe terminar con código 0 antes de que arranque `app`. El puerto de MariaDB queda en la red interna. `/health` comprueba que la base migrada responde.
4. Abre la aplicación y crea la primera cuenta con un nombre de usuario, una contraseña y la clave de alta. Crea un hogar e invita a tu pareja usando el nombre de usuario con el que accederá. Si va a crear una cuenta, acuerden ese nombre antes de generar el enlace. Copia y comparte el enlace generado. Es de un solo uso, dura siete días y puede revocarse.
5. Borra el valor de `OWNER_SETUP_KEY` de `.env` y aplica el cambio con `docker compose up -d app`. El alta mediante invitación sigue habilitada.

Cada miembro puede consultar su hogar. El propietario puede generar o revocar enlaces y quitar miembros. Una persona con cuenta puede pertenecer a varios hogares. El enlace se comparte manualmente y exige que la cuenta tenga el nombre de usuario al que fue dirigido.

Para actualizar la aplicación, conserva .env y una copia de la base. Ejecuta `docker compose pull db` para obtener la versión publicada bajo el tag y `docker compose up -d --build` para aplicar el cambio. MariaDB guarda sus datos en el volumen `mariadb_data`.

Al actualizar una instalación que usaba correo para entrar, la migración conserva las contraseñas y los hogares. Asigna como nombre de usuario la parte anterior a `@` en minúsculas cuando es válida, única y no empieza por `cuenta-`. En los demás casos asigna `cuenta-` seguido de un número. Cada persona con una sesión abierta puede ver su usuario en **Mis hogares**. El administrador también puede consultar ``SELECT username FROM `user` WHERE email = 'correo-anterior';`` en MariaDB. El acceso pasa a ser únicamente por nombre de usuario. Las invitaciones al correo de una cuenta existente pasan a su nombre de usuario. Genera un enlace nuevo para quien aún no tenía cuenta.

Al pasar desde SQL Server, actualiza `.env` con las variables de `.env.example` y conserva el volumen `sql_data` y su copia de seguridad. Las migraciones en `migrations-mariadb/` inicializan el esquema en el volumen nuevo. Los datos de SQL Server requieren una transferencia por separado antes de cambiar un despliegue con datos.

### Despliegue automático con GitHub Actions

El workflow **Pruebas y despliegue** ejecuta las pruebas con MariaDB y Chromium. Un envío a `main` empaqueta el commit probado y lo envía por SSH para su activación. No usa Git en el servidor. La instalación privilegiada y sus límites se describen en `scripts/DEPLOYMENT.md`.

Antes del primer envío con el workflow:

1. Prepara el servidor siguiendo `scripts/DEPLOYMENT.md`. El usuario SSH no necesita pertenecer al grupo Docker.
2. En **Settings → Environments → production** del repositorio, crea estas variables y secretos.

| Tipo | Nombre | Valor |
|---|---|---|
| Variable | `DEPLOY_HOST` | Host accesible por SSH desde el runner. |
| Variable | `DEPLOY_USER` | Usuario SSH del servidor. |
| Variable opcional | `DEPLOY_PORT` | Puerto SSH. El valor predeterminado es `22`. |
| Secreto | `DEPLOY_SSH_KEY` | Clave privada de automatización autorizada para ese usuario SSH, sin frase de paso. |
| Secreto | `DEPLOY_KNOWN_HOSTS` | Entrada de `known_hosts` con la clave de host verificada del servidor. Para un puerto distinto de 22, usa el formato `[host]:puerto`. |

El servidor construye la imagen recibida, aplica las migraciones y espera a que la aplicación responda. La configuración fija conserva el volumen `mariadb_data`. El acceso a la clave de despliegue permite publicar código con acceso a los datos y secretos de la aplicación.

### Copia y restauración

En Bash, guarda una copia lógica en el anfitrión y verifica que se puede restaurar en una base separada.

```sh
docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -u root --single-transaction planmeal' > planmeal.sql
docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -u root -e "CREATE DATABASE planmeal_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"'
docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -u root planmeal_restore' < planmeal.sql
```

## Desarrollo y pruebas

Se requiere Node 22.18 o posterior. Para desarrollar fuera de Docker, apunta a una instancia MariaDB y configura `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD`. Si la instancia usa TLS, define `DB_TLS=true` y, para una CA privada, proporciona su certificado PEM en `DB_TLS_CA`. Configura también `ORIGIN`, `BETTER_AUTH_SECRET` y, si vas a registrar la cuenta inicial, `OWNER_SETUP_KEY`. Para un servidor administrado, ejecuta `npm run db:migrate` con un usuario con permisos de migración antes de iniciar la app con el usuario de servicio. Si usas Vite en su puerto habitual, configura `ORIGIN=http://localhost:5173`.

```sh
npm ci
npm run check
npm run build
npm test
```

La comprobación de componentes con TypeScript 7.1 usa `@sveltejs/ts-content-mapper`, registrado en `tsconfig.json`. Esta integración de `svelte-check` todavía se considera experimental; consulta la [documentación de Svelte sobre TypeScript 7](https://github.com/sveltejs/language-tools/blob/master/packages/svelte-check/README.md#typescript-7-experimental).

Para ejecutar también las pruebas de integración y navegador, usa una instancia dedicada. Con el archivo `.env` de Compose configurado, estos comandos en Bash inician la instancia de prueba, crean su base y ejecutan las suites:

```sh
docker compose --profile test up -d --wait test-db
export TEST_DB_HOST=127.0.0.1 TEST_DB_PORT=13306 TEST_DB_NAME=planmeal_test TEST_DB_USER=root
export TEST_DB_PASSWORD='PlanMeal_Test_2025!'
npm run db:test:init
npm test
npx playwright install chromium webkit
npm run test:e2e
docker compose --profile test stop test-db
```

En PowerShell, asigna cada variable con `$env:TEST_DB_HOST = '127.0.0.1'` y el mismo patrón para las demás. Si cambias el puerto o la contraseña de la instancia de prueba en Compose, usa esos mismos valores para ejecutar las suites. `db:test:init` crea la base si falta y aplica el esquema. Las pruebas crean y borran sus propios datos. Playwright compila la aplicación y arranca el mismo servidor Node que usa la imagen. Si ya tienes Chrome, puedes indicar `PLAYWRIGHT_CHANNEL=chrome`.

La suite de navegador se ejecuta en Chromium de escritorio, Chrome móvil (Pixel 7) y WebKit móvil (iPhone 13). Incluye los flujos compartidos de calendario, compras e inventario, el cambio y la creación de hogares, el cierre de sesión, la navegación con teclado, los temas y el diseño entre 320 y 1280 píxeles. Para ejecutar solo escritorio, usa `npm run test:e2e -- --project=chromium`.

GitHub Actions ejecuta estas pruebas con una base MariaDB dedicada. Conserva durante siete días el informe HTML y el informe JUnit, junto con capturas, vídeos y trazas de los fallos, en el artefacto **playwright-results**. Puedes abrir el informe local con `npx playwright show-report`.

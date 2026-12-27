# PlanMeal2Go

[PlanMeal2Go](PLAN_IMPLEMENTACION.md) permite crear hogares compartidos y planificar su menú semanal. Usa SvelteKit, Better Auth y Microsoft SQL Server 2025.

Desde un hogar, abre **Ver calendario** para planear desayunos, almuerzos y meriendas de lunes a domingo según su zona horaria. Puedes programar varios menús en un mismo turno, elegir los comensales de cada comida y moverla a otra fecha. La vista **Hogar** muestra el plan completo. **Mi semana** muestra las comidas en las que participas.

Desde el calendario, abre **Inventario** para dar de alta crudos o cocinados, editar la ubicación y la fecha objetivo, y registrar descartes. Cada tanda muestra su saldo físico, reservado y libre. El calendario avisa desde tres días antes de la fecha objetivo y también señala las reservas posteriores a esa fecha o con cantidades pendientes.

En cada comida, **Preparar o registrar** permite reservar tandas o planear un rendimiento para días posteriores. Al registrar lo que comieron, indica los comensales, los crudos usados o las porciones tomadas de otras tandas y el rendimiento de cada preparación. Puedes indicar también las porciones servidas al cocinar o registrar solo las que sobraron. Para una comida espontánea, usa **Guardar y registrar** al crearla. El registro libera lo que sobró de la reserva. Si necesita tomar porciones reservadas para otras comidas, muestra cuáles quedarían incompletas y pide confirmación.

En **Compras**, ambos miembros comparten una lista por semana. Añade artículos sueltos o usa **Añadir a compras** desde una comida o preparación. La lista agrupa el mismo producto cuando coincide la unidad y muestra qué comidas dependen de él. Si mueves una comida, sus pendientes pasan a la semana correspondiente.

Al registrar una compra parcial, la app propone cubrir primero las comidas más próximas. Puedes repartir la cantidad manualmente. **Añadir al inventario** guarda toda la cantidad comprada como una tanda cruda y reserva para cada comida la parte que la cubre. Las compras registradas siguen en el historial cuando editas un pendiente o cancelas una comida.

## Ejecutar en el servidor

1. Copia `.env.example` a `.env`. Define contraseñas distintas para `MSSQL_SA_PASSWORD` y `MSSQL_APP_PASSWORD` con mayúsculas, minúsculas, números y símbolos. Define `BETTER_AUTH_SECRET` y `OWNER_SETUP_KEY` con dos valores aleatorios distintos de al menos 32 caracteres. Puedes usar `openssl rand -hex 32` para cada uno de estos dos secretos.
2. Configura `ORIGIN` con la URL pública exacta, por ejemplo `https://comidas.example.com`, sin barra final. Configura el proxy inverso del servidor para terminar HTTPS y dirigir esa URL a `127.0.0.1:3000` o al puerto que definas en `APP_PORT`. Para probar en el mismo equipo puedes usar `http://localhost:3000`.
3. Ejecuta `docker compose up -d --build` y comprueba el estado con `docker compose ps -a`. Compose usa SQL Server 2025 Express por defecto. El servicio `db-init` crea la base `planmeal`, aplica migraciones y configura el acceso del usuario `planmeal_app`. Debe terminar con código 0 antes de que arranque `app`. El puerto de SQL Server queda en la red interna. `/health` comprueba que la base migrada responde.
4. Abre la aplicación y crea la primera cuenta con la clave de alta. Crea un hogar e invita a tu pareja usando el correo con el que accederá. Copia y comparte el enlace generado. Es de un solo uso, dura siete días y puede revocarse.
5. Borra el valor de `OWNER_SETUP_KEY` de `.env` y aplica el cambio con `docker compose up -d app`. El alta mediante invitación sigue habilitada.

Cada miembro puede consultar su hogar. El propietario puede generar o revocar enlaces y quitar miembros. Una persona con cuenta puede pertenecer a varios hogares. El enlace se comparte manualmente y exige que la cuenta tenga el correo al que fue dirigido.

Para actualizar la aplicación, conserva `.env`, haz una copia de la base y ejecuta `docker compose up -d --build`. SQL Server conserva los datos en el volumen `sql_data`. Para cambiar una contraseña de un inicio de sesión existente, aplica el cambio en SQL Server y en la configuración de los servicios correspondientes.

Si existe un despliegue anterior con PostgreSQL, conserva su volumen y su copia de seguridad. SQL Server utiliza un volumen independiente y sus migraciones crean un esquema propio. La transferencia de datos entre motores se planifica por separado.

### Despliegue automático con GitHub Actions

El workflow **Pruebas y despliegue** ejecuta las pruebas con SQL Server 2025 y Chromium. Un envío a `main` inicia el despliegue por SSH cuando esas pruebas pasan. También puedes lanzarlo manualmente desde `main` en la pestaña **Actions**. El checkout del runner y del servidor conservan SHA‑256.

Antes del primer envío con el workflow:

1. Prepara en el servidor una copia clonada del repositorio en `main`, con Docker Compose, el archivo `.env` descrito arriba y un usuario con permisos para Docker. Mantén la copia de despliegue limpia. Si el repositorio es privado, configura acceso de lectura para que ese usuario pueda ejecutar `git fetch` sin interacción. Usa Git 2.41 o posterior.
2. En **Settings → Environments → production** del repositorio, crea estas variables y secretos.

| Tipo | Nombre | Valor |
|---|---|---|
| Variable | `DEPLOY_HOST` | Host accesible por SSH desde el runner. |
| Variable | `DEPLOY_USER` | Usuario SSH del servidor. |
| Variable | `DEPLOY_PATH` | Ruta absoluta de la copia clonada, con `.env` en esa misma carpeta. |
| Variable opcional | `DEPLOY_PORT` | Puerto SSH. El valor predeterminado es `22`. |
| Secreto | `DEPLOY_SSH_KEY` | Clave privada de automatización autorizada para ese usuario SSH, sin frase de paso. |
| Secreto | `DEPLOY_KNOWN_HOSTS` | Entrada de `known_hosts` con la clave de host verificada del servidor. Para un puerto distinto de 22, usa el formato `[host]:puerto`. |

El servidor verifica el commit de `main`, actualiza la copia mediante avance rápido, construye la imagen y aplica las migraciones antes de recrear la aplicación. El workflow espera a que el servicio responda en `/health`. Usa la misma ruta de Compose para conservar el volumen `sql_data`. Si una variable o secreto falta, la etapa de despliegue indica cuál debe configurarse.

### Copia y restauración

En Bash, crea una copia nativa de SQL Server y descárgala al servidor anfitrión:

```sh
docker compose exec -T db mkdir -p /var/opt/mssql/backup
docker compose exec -T db sh -c 'SQLCMDPASSWORD="$MSSQL_SA_PASSWORD" exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b' <<'SQL'
BACKUP DATABASE [planmeal]
TO DISK = N'/var/opt/mssql/backup/planmeal.bak'
WITH COPY_ONLY, INIT, CHECKSUM;
GO
SQL
docker compose cp db:/var/opt/mssql/backup/planmeal.bak ./planmeal.bak
```

Para verificar la copia, restaura en una base separada del mismo servidor. `RESTORE FILELISTONLY` permite comprobar los nombres lógicos que deben figurar en las cláusulas `MOVE`.

```sh
docker compose exec -T db sh -c 'SQLCMDPASSWORD="$MSSQL_SA_PASSWORD" exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b' <<'SQL'
RESTORE FILELISTONLY FROM DISK = N'/var/opt/mssql/backup/planmeal.bak';
GO
RESTORE DATABASE [planmeal_restore]
FROM DISK = N'/var/opt/mssql/backup/planmeal.bak'
WITH MOVE N'planmeal' TO N'/var/opt/mssql/data/planmeal_restore.mdf',
     MOVE N'planmeal_log' TO N'/var/opt/mssql/data/planmeal_restore_log.ldf',
     CHECKSUM;
GO
SQL
```

Conserva también una copia protegida de la configuración. Para restaurar en otro servidor, crea el inicio de sesión de la aplicación y vincúlalo al usuario de la base restaurada con `ALTER USER [planmeal_app] WITH LOGIN = [planmeal_app]`.

## Desarrollo y pruebas

Se requiere Node 22.18 o posterior. Para desarrollar fuera de Docker, apunta a una instancia SQL Server 2025 y configura `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD`. Define `DB_TRUST_SERVER_CERTIFICATE=true` para una instancia local o de desarrollo con certificado autofirmado. Configura también `ORIGIN`, `BETTER_AUTH_SECRET` y, si vas a registrar la cuenta inicial, `OWNER_SETUP_KEY`. Para un servidor administrado, ejecuta `npm run db:migrate` con un usuario con permisos de migración antes de iniciar la app con el usuario de servicio. Si usas Vite en su puerto habitual, configura `ORIGIN=http://localhost:5173`.

```sh
npm ci
npm run check
npm run build
npm test
```

Para ejecutar también las pruebas de integración y navegador, usa una instancia dedicada. Con el archivo `.env` de Compose configurado, estos comandos en Bash inician la instancia de prueba, crean su base y ejecutan las suites:

```sh
docker compose --profile test up -d --wait test-db
export TEST_DB_HOST=127.0.0.1 TEST_DB_PORT=11433 TEST_DB_NAME=planmeal_test TEST_DB_USER=sa
export TEST_DB_PASSWORD='PlanMeal_Test_2025!' TEST_DB_TRUST_SERVER_CERTIFICATE=true
npm run db:test:init
npm test
npx playwright install chromium
npm run test:e2e
docker compose --profile test stop test-db
```

En PowerShell, asigna cada variable con `$env:TEST_DB_HOST = '127.0.0.1'` y el mismo patrón para las demás. Si cambias el puerto o la contraseña de la instancia de prueba en Compose, usa esos mismos valores para ejecutar las suites. `db:test:init` crea la base si falta y aplica el esquema. Las pruebas crean y borran sus propios datos. Playwright compila la aplicación y arranca el mismo servidor Node que usa la imagen. Si ya tienes Chrome, puedes indicar `PLAYWRIGHT_CHANNEL=chrome`.

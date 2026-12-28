# Despliegue automático

El workflow envía por SSH un tar del commit que superó las pruebas. Un único comando sudo, instalado y controlado por el administrador, extrae el paquete en un directorio nuevo, construye la imagen y usa una configuración Compose fija. El usuario SSH no necesita acceso a Docker. La carpeta de datos y `.env` no se sustituyen con el paquete.

Quien controle la clave de despliegue puede publicar código con acceso a los secretos y datos de la aplicación y a la red `proxy`. Proteger la clave, la rama y el entorno de GitHub es esencial. El comando usa Docker como root; la protección del host también depende del aislamiento de Docker. El paquete no actualiza la configuración privilegiada de Compose ni el propio activador. Un administrador debe revisar e instalar por separado los cambios en esos archivos.

## Preparación por el administrador

Las instrucciones siguientes son específicas de `/opt/docker/PlanMeal2Go` y el proyecto Compose `planmeal2go`. Requieren que Docker, el plugin Compose, Python 3, sudo y la red Docker externa `proxy` estén disponibles. El volumen `planmeal2go_mariadb_data` se conserva entre despliegues. Antes de usar esto en una base existente, comprobar su proyecto Compose y volumen y disponer de una copia de seguridad.

1. Instalar `planmeal2go-deploy.py` como `/usr/local/sbin/planmeal2go-deploy` y `production-compose.yaml` como `/etc/planmeal2go/compose.yaml`, con propietario root y permisos 755 y 644 respectivamente. Verificar los hashes del contenido instalado por un canal de confianza antes de conceder sudo. Ambos archivos y sus directorios deben ser modificables solo por administradores.
2. Con `visudo -f /etc/sudoers.d/planmeal2go`, añadir la línea siguiente; el argumento vacío exige que el comando se invoque sin argumentos:

   ```sudoers
   planmeal-deploy ALL=(root) NOPASSWD: NOSETENV: /usr/local/sbin/planmeal2go-deploy ""
   ```

3. En `/opt/docker/PlanMeal2Go/.env`, accesible solo a `matias` o root, configurar `ORIGIN`, `APP_PORT`, `MARIADB_ROOT_PASSWORD`, `MARIADB_APP_PASSWORD`, `BETTER_AUTH_SECRET` y, para el alta inicial, `OWNER_SETUP_KEY`. Las contraseñas y secretos deben ser distintos. No enviar el contenido a GitHub ni al chat. Para una instalación nueva, generar cada valor con `openssl rand -hex 32`. Tras crear la cuenta inicial, vaciar `OWNER_SETUP_KEY` y volver a desplegar.
4. Crear una clave SSH dedicada a GitHub Actions y autorizar únicamente su clave pública para `planmeal-deploy`. En `authorized_keys` se puede limitar esa clave con `restrict,command="sudo -n /usr/local/sbin/planmeal2go-deploy"` antes del texto `ssh-ed25519 ...`. No aplicar esta restricción a otras claves usadas para administración. La clave privada sin frase de paso se guarda como secreto de GitHub; no se comparte por chat.
5. En el entorno GitHub `production`, definir las variables `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PORT` y los secretos `DEPLOY_SSH_KEY` y `DEPLOY_KNOWN_HOSTS`. La clave de host debe verificarse por un canal de confianza. `DEPLOY_PATH` no se usa: el activador tiene la ruta fijada por el administrador.
6. Confirmar que Caddy usa `reverse_proxy planmeal2go-web:3000` para el dominio indicado en `ORIGIN`. Subir los cambios del workflow a `main` para iniciar el despliegue tras pasar las pruebas. Consultar el resultado del job y comprobar `/health`.

Los paquetes fallidos y las versiones anteriores quedan en `releases` para diagnóstico; revisar y retirar versiones antiguas de forma administrativa cuando corresponda. Una migración de base de datos puede impedir una reversión directa del código. No borrar el volumen de base de datos para recuperar espacio.

#!/usr/bin/env bash
set -euo pipefail

deploy_dir="${1:?Indica el directorio de despliegue}"
commit="${2:?Indica el commit validado}"
repository="${3:?Indica el repositorio de GitHub}"
export GIT_TERMINAL_PROMPT=0

[[ "$deploy_dir" == /* && "$commit" =~ ^[0-9a-f]{64}$ ]]
cd -- "$deploy_dir"
test "$(git rev-parse --show-toplevel)" = "$(pwd -P)"
test -r .env
test "$(git rev-parse --show-object-format)" = sha256
test "$(git branch --show-current)" = main
working_changes="$(git status --porcelain)"
if [[ -n "$working_changes" ]]; then
  echo 'El checkout del servidor tiene cambios locales. Revisa su estado antes del despliegue.' >&2
  exit 1
fi

case "$(git remote get-url origin)" in
  "https://github.com/$repository.git"|"git@github.com:$repository.git"|"ssh://git@github.com/$repository.git") ;;
  *) echo 'El origin del servidor no coincide con el repositorio del workflow.' >&2; exit 1 ;;
esac

git fetch --no-tags origin refs/heads/main
if [[ "$(git rev-parse FETCH_HEAD)" != "$commit" ]]; then
  if git merge-base --is-ancestor "$commit" FETCH_HEAD; then
    echo 'main ya avanzó. El workflow del commit más reciente se encargará del despliegue.'
    exit 0
  fi
  echo 'El commit validado no pertenece a la rama main del servidor.' >&2
  exit 1
fi

git merge --ff-only "$commit"
test "$(git rev-parse HEAD)" = "$commit"
docker compose config --quiet
docker compose pull db
docker compose build app
docker compose up -d --wait --wait-timeout 240 db
docker compose run --rm --no-deps db-init
docker compose up -d --no-deps --wait --wait-timeout 120 app
docker compose ps app db

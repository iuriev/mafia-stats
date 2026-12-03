#!/bin/bash
# Разбор архива на ноутбуке: пока идёт нарезка видео (map.mjs), каждые 5 минут размечает речи новых игр.
# Упёрлись в лимит подписки — коммитит и пушит готовое и останавливается; повторный запуск продолжает с места.
# Запуск: scripts/videos/backfill.sh   (нарезку при необходимости запустить отдельно: node scripts/videos/map.mjs)
cd "$(dirname "$0")/../.."
LOG=.cache/videos/speeches.log
mkdir -p .cache/videos
caffeinate -i -w $$ &   # не давать Mac уснуть, пока идёт разбор

save() {
  git add data/videos.json data/speeches.json
  git diff --cached --quiet && return
  local n; n=$(node -e 'console.log(Object.keys(require("./data/speeches.json")).length)')
  git commit -q -m "Видео с играми: $1 (игр с речами: $n)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01QCQTZQwaRoP6MKJazTrZ9G"
  git pull -q --rebase --autostash && git push -q && echo "$(date '+%F %T') запушено: $1" >> "$LOG"
}

while true; do
  node scripts/videos/speeches.mjs --jobs 3 >> "$LOG" 2>&1
  if [ $? -eq 3 ]; then save "пауза — лимит подписки"; echo "$(date '+%F %T') ПАУЗА" >> "$LOG"; exit 3; fi
  if ! pgrep -f "scripts/videos/map.mjs" > /dev/null; then
    node scripts/videos/speeches.mjs --jobs 3 >> "$LOG" 2>&1
    if [ $? -eq 3 ]; then save "пауза — лимит подписки"; echo "$(date '+%F %T') ПАУЗА" >> "$LOG"; exit 3; fi
    save "архив разобран"; echo "$(date '+%F %T') ГОТОВО" >> "$LOG"; exit 0
  fi
  sleep 300
done

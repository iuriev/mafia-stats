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

pass() {  # один проход разметки; код 3 — пауза на лимите
  node scripts/videos/speeches.mjs --jobs 3 >> "$LOG" 2>&1
  local rc=$?
  if [ $rc -eq 3 ]; then save "пауза — лимит подписки"; echo "$(date '+%F %T') ПАУЗА" >> "$LOG"; exit 3; fi
  return $rc
}

# Пока идёт нарезка — проход каждые 5 минут.
while pgrep -f "scripts/videos/map.mjs" > /dev/null; do pass; sleep 300; done
# Нарезка закончена — проходы, пока они что-то размечают (оставшиеся ошибки — игры без субтитров и т. п.).
while true; do
  pass
  done_n=$(grep -E "^Готово: [0-9]+" "$LOG" | tail -1 | sed -E 's/^Готово: ([0-9]+).*/\1/')
  [ "${done_n:-0}" -eq 0 ] && break
  save "промежуточный прогресс"
done
save "речи размечены"; echo "$(date '+%F %T') ГОТОВО" >> "$LOG"

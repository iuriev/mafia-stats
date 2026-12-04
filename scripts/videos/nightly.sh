#!/bin/zsh
# Разбор новых видео без участия Ивана: запускает /update-videos (сам коммитит и пушит речи и очередь разборов).
# Запускается планировщиком macOS: ~/Library/LaunchAgents/com.iuriev.mafia-stats-videos.plist (01:30 и 10:00).
# Логи: ~/Library/Logs/mafia-stats/. При ошибке — уведомление macOS.
set -u
cd "${0:A:h}/../.." || exit 1

source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"

LOG_DIR="$HOME/Library/Logs/mafia-stats"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/videos-$(date +%Y-%m-%d-%H%M).log"
find "$LOG_DIR" -name 'videos-*.log' -mtime +30 -delete 2>/dev/null

notify() { osascript -e "display notification \"$1\" with title \"mafia-stats: видео\"" >/dev/null 2>&1 }

# Прошлый запуск ещё идёт (нарезка видео бывает долгой) — этот пропускаем.
LOCK="${TMPDIR:-/tmp}/mafia-stats-videos.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "$(date '+%F %T') прошлый запуск ещё идёт — пропуск" >> "$LOG"
  exit 0
fi
trap 'rmdir "$LOCK"' EXIT

{
  echo "== $(date '+%F %T') старт"
  if ! git pull --rebase --autostash -q origin main; then
    echo "git pull не прошёл"
    notify "git pull не прошёл — смотри $LOG"
    exit 1
  fi
  # caffeinate: не дать Mac уснуть посреди разбора.
  caffeinate -i claude -p "/update-videos" --dangerously-skip-permissions
  code=$?
  echo "== $(date '+%F %T') конец, код $code"
  if [ $code -ne 0 ]; then notify "Разбор видео упал (код $code) — смотри $LOG"; fi
  exit $code
} >> "$LOG" 2>&1

#!/bin/zsh
# Разбор новых видео без участия Ивана: запускает /update-videos (сам коммитит и пушит речи и очередь разборов).
# Запускается планировщиком macOS: ~/Library/LaunchAgents/com.iuriev.mafia-stats-videos.plist — в 23:00 (вечер игр), 10:00
# и при входе после включения (если Mac был выключен, запуск по расписанию пропадает; после сна — догоняется).
# Логи: ~/Library/Logs/mafia-stats/. При ошибке — уведомление macOS.
set -u
cd "${0:A:h}/../.." || exit 1

source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
export PATH="$HOME/.local/bin:/opt/homebrew/bin:$PATH"
# Экономим подписку: и сам запуск, и разметка речей (claude -p внутри speeches.mjs) — на Sonnet.
export SPEECH_CLI_MODEL=sonnet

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
  # Обычный вход gh на этом Mac — только чтение (токен для агентов). Писать может лишь эта задача: отдельный токен
  # одного репозитория (Contents и Actions — запись) лежит в связке ключей macOS, запись «mafia-stats-nightly».
  # gh берёт GH_TOKEN сам, git push — через него же (gh auth setup-git).
  if ! GH_TOKEN=$(security find-generic-password -s mafia-stats-nightly -w 2>/dev/null) || [ -z "$GH_TOKEN" ]; then
    echo "нет токена mafia-stats-nightly в связке ключей"
    notify "Нет токена mafia-stats-nightly в связке ключей — смотри $LOG"
    exit 1
  fi
  export GH_TOKEN
  # Сразу после включения сеть бывает ещё не готова — ждём до 5 минут.
  for i in {1..10}; do git pull --rebase --autostash -q origin main && break; sleep 30; done
  if [ $i -eq 10 ] && ! git pull --rebase --autostash -q origin main; then
    echo "git pull не прошёл"
    notify "git pull не прошёл — смотри $LOG"
    exit 1
  fi
  # Сначала игры imafia: нарезка видео ищет игры в data/imafia.json, а расписание GitHub опаздывает на часы.
  # Пишет данные по-прежнему только workflow — здесь мы его запускаем, ждём и подтягиваем результат.
  if gh workflow run update-data.yml; then
    sleep 20
    run=$(gh run list --workflow update-data.yml --event workflow_dispatch -L 1 --json databaseId -q '.[0].databaseId')
    if gh run watch "$run" --exit-status --interval 20 >/dev/null; then
      echo "обновление imafia: готово (run $run)"
    else
      echo "обновление imafia не прошло (run $run) — разбираю видео с текущими данными"
    fi
    git pull --rebase --autostash -q origin main
  else
    echo "не удалось запустить обновление imafia — разбираю видео с текущими данными"
  fi
  # Агент читает чужой текст (субтитры YouTube) и пушит в прод, поэтому ему разрешены только шаги /update-videos:
  # режим dontAsk отклоняет всё, чего нет в списке (и в permissions.allow из .claude/settings.json), без вопроса.
  # Новый шаг в .claude/commands/update-videos.md — добавить сюда, иначе ночью он будет отклонён.
  ALLOW=(
    'Bash(node scripts/videos/list.mjs)'
    'Bash(node scripts/videos/map.mjs)'
    'Bash(node scripts/videos/speeches.mjs --jobs 3)'
    'Bash(npm run check)'
    'Bash(git status*)'
    'Bash(git diff*)'
    'Bash(git log*)'
    # Без новых видео list.mjs меняет в videos.json только дату обновления — агент её откатывает.
    'Bash(git checkout -- data/videos.json)'
    'Bash(git restore data/videos.json)'
    'Bash(git add data/*)'
    'Bash(git commit *)'
    'Bash(git pull --rebase*)'
    'Bash(git push origin main)'
  )
  # caffeinate: не дать Mac уснуть посреди разбора.
  # Пределы на случай зацикливания: 12 часов (самые долгие успешные запуски — около 8) и 10 долларов на запуск.
  caffeinate -i timeout -k 60 12h claude -p "/update-videos" --model sonnet --max-budget-usd 10 --permission-mode dontAsk --allowedTools "${ALLOW[@]}"
  code=$?
  echo "== $(date '+%F %T') конец, код $code"
  if [ $code -ne 0 ]; then notify "Разбор видео упал (код $code) — смотри $LOG"; fi
  exit $code
} >> "$LOG" 2>&1

#!/bin/sh
set -eu
cd "$(dirname "$0")"
printf '%s' '确定将教师账号 teacher 的密码重置为 123456 吗？输入 Y 确认，输入 N 取消：'
IFS= read -r answer || exit 0
case "$answer" in
  Y|y) exec docker compose exec -T university-homework node scripts/reset-teacher.mjs ;;
  *) echo '已取消，密码未修改' ;;
esac

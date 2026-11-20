#!/bin/bash
# اسموک‌تست همه APIهای GET ادمین با توکن نشست ادمین
TOKEN=$(cat /tmp/admin-test-token.txt)
BASE="http://localhost:3000"
EPS=(
  "/api/admin/stats"
  "/api/admin/users"
  "/api/admin/articles"
  "/api/admin/programs"
  "/api/admin/reports"
  "/api/admin/comments"
  "/api/admin/gallery"
  "/api/admin/peaks"
  "/api/admin/testimonials"
  "/api/admin/settings"
  "/api/admin/home"
  "/api/admin/home-stats"
  "/api/admin/home-gallery"
  "/api/admin/categories/programs"
  "/api/admin/categories/reports"
  "/api/admin/media"
  "/api/admin/tracks"
  "/api/admin/bookings"
  "/api/admin/messages"
  "/api/admin/notifications"
  "/api/admin/notify-channels"
  "/api/admin/audit"
  "/api/admin/logs"
  "/api/admin/visits"
  "/api/admin/unseen"
  "/api/admin/backup"
  "/api/admin/health"
  "/api/admin/ops-recovery"
  "/api/admin/members"
  "/api/admin/presets"
  "/api/admin/bots"
  "/api/admin/messaging"
  "/api/admin/seo"
  "/api/admin/weather-alert"
  "/api/admin/weather-cache"
  "/api/admin/weather-conditions"
  "/api/admin/weather-keys"
)
for ep in "${EPS[@]}"; do
  code=$(curl -s -o /tmp/api_out.json -w "%{http_code}" -H "Authorization: Bearer $TOKEN" "$BASE$ep")
  size=$(stat -c%s /tmp/api_out.json 2>/dev/null || echo 0)
  mark="OK "
  if [ "$code" != "200" ]; then mark="!!!"; fi
  printf "%s %-42s %s  %sb\n" "$mark" "$ep" "$code" "$size"
  if [ "$code" != "200" ] && [ "$code" != "404" ]; then
    head -c 300 /tmp/api_out.json; echo
  fi
done

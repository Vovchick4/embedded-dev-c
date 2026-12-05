-- battery_guard.lua — бортова перевірка заряду (урок 7, використовується в підсумковому проєкті).
-- Заряд < RTL_PERCENT  -> RTL (повертаємося додому).
-- Заряд < LAND_PERCENT -> LAND (сідаємо одразу: на повернення може не вистачити).
-- Це «друга лінія захисту»: штатний failsafe ArduPilot (BATT_FS_*) теж має бути налаштований.

local RTL_PERCENT = 30
local LAND_PERCENT = 15
local CHECK_MS = 1000

local MODE_RTL = 6
local MODE_LAND = 9
local SEV_WARNING = 4
local SEV_INFO = 6

local stage = 0            -- 0 — усе добре, 1 — уже вмикали RTL, 2 — уже вмикали LAND

function update()
  if not arming:is_armed() then
    stage = 0
    return update, CHECK_MS
  end

  local percent = battery:remaining_capacity(0)   -- 0..100 для батареї №0, або nil
  if not percent then
    return update, CHECK_MS
  end

  if percent < LAND_PERCENT and stage < 2 then
    gcs:send_text(SEV_WARNING, string.format("BattGuard: %d%%, LAND", percent))
    vehicle:set_mode(MODE_LAND)
    stage = 2
  elseif percent < RTL_PERCENT and stage < 1 then
    gcs:send_text(SEV_WARNING, string.format("BattGuard: %d%%, RTL", percent))
    vehicle:set_mode(MODE_RTL)
    stage = 1
  end

  return update, CHECK_MS
end

gcs:send_text(SEV_INFO, "battery_guard.lua: started")
return update, CHECK_MS

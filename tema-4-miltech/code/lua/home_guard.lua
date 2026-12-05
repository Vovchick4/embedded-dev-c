-- home_guard.lua — бортовий «вартовий» дистанції (урок 7).
-- Якщо дрон у повітрі відлетів від дому далі MAX_DIST_M — автопілот сам вмикає RTL.
-- Працює НА БОРТУ, тобто навіть коли зв'язок з наземною станцією і C-програмою втрачено.

local MAX_DIST_M = 100     -- максимальна дозволена відстань від дому, м
local CHECK_MS = 1000      -- перевіряємо раз на секунду

-- Номери режимів ArduCopter
local MODE_RTL = 6
local MODE_LAND = 9

local SEV_WARNING = 4
local SEV_INFO = 6

local triggered = false    -- щоб не перемикати режим щосекунди

function update()
  -- На землі нічого не перевіряємо, а прапорець скидаємо для наступного польоту
  if not arming:is_armed() then
    triggered = false
    return update, CHECK_MS
  end

  local loc = ahrs:get_location()
  if not loc or not ahrs:home_is_set() then
    return update, CHECK_MS                -- немає позиції — нічого не вирішуємо
  end

  local dist = loc:get_distance(ahrs:get_home())
  local mode = vehicle:get_mode()

  -- Уже повертаємося або сідаємо — не заважаємо
  if mode == MODE_RTL or mode == MODE_LAND then
    return update, CHECK_MS
  end

  if dist > MAX_DIST_M and not triggered then
    gcs:send_text(SEV_WARNING, string.format("Guard: %.0fm > %dm, RTL", dist, MAX_DIST_M))
    if vehicle:set_mode(MODE_RTL) then
      triggered = true
    else
      gcs:send_text(SEV_WARNING, "Guard: RTL refused")
    end
  end

  return update, CHECK_MS
end

gcs:send_text(SEV_INFO, string.format("home_guard.lua: max %dm", MAX_DIST_M))
return update, CHECK_MS

-- hello.lua — перший Lua-скрипт на борту ArduPilot (урок 7).
-- Раз на 5 секунд надсилає в Mission Planner (вкладка Messages) короткий звіт:
-- режим, ARM, відстань від дому.
--
-- Як запустити в SITL:
--   1) SCR_ENABLE = 1, потім перезапустити SITL (параметр діє після перезавантаження);
--   2) покласти цей файл у папку scripts/ поруч з місцем, звідки запущено SITL
--      (для scripts/run_sitl.sh це ~/sitl-copter/scripts/);
--   3) перезапустити SITL — у Messages з'явиться "hello.lua: started".
--
-- Текст для gcs:send_text пишемо латиницею і коротко (до 50 символів):
-- не всі наземні станції показують кирилицю.

local PERIOD_MS = 5000     -- як часто запускати update(), мілісекунди
local SEV_INFO = 6         -- рівень повідомлення MAVLink: 6 = INFO

function update()
  local mode = vehicle:get_mode()          -- номер режиму (0 STABILIZE, 4 GUIDED, 6 RTL ...)
  local armed = arming:is_armed()

  local dist_text = "no pos"
  local loc = ahrs:get_location()          -- поточна позиція (може бути nil!)
  if loc and ahrs:home_is_set() then
    local home = ahrs:get_home()
    dist_text = string.format("%.0f m", loc:get_distance(home))
  end

  gcs:send_text(SEV_INFO, string.format("hello: mode=%d armed=%s home=%s",
                                        mode, tostring(armed), dist_text))
  return update, PERIOD_MS                 -- «виклич мене знову через PERIOD_MS»
end

gcs:send_text(SEV_INFO, "hello.lua: started")
return update, PERIOD_MS

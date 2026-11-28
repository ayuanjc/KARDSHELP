-- KARDS_Export: 把客户端内存里的收藏（LibraryCard 列表）自动导出成 TSV。
-- 触发：地图 BeginPlay 后自动重试；也可手动按 F7。输出：<模组>/Output/kards_collection.tsv
local MOD = 'KARDS_Export'
local FIELDS = { 'deck_id', 'card_type', 'count', 'gold_card_count', 'wanted_card_count', 'recently_crafted_count' }
local tries = 0
local done = false
local keepAlive = {}   -- 防止回调被 GC 回收

local function modRoot()
  local ok, info = pcall(debug.getinfo, 1, 'S')
  local src = ok and info and info.source or ''
  src = src:gsub('^@', '')
  local root = src:match('^(.*)[/\\]Scripts[/\\][^/\\]+$')
  return root or '.'
end
local ROOT = modRoot()
local OUT_DIR = ROOT .. '/Output'

local function log(msg)
  pcall(function()
    local f = io.open(ROOT .. '/log.txt', 'a')
    if f then f:write(os.date('%H:%M:%S') .. ' ' .. tostring(msg) .. '\n'); f:close() end
  end)
end

local function str(v)
  if v == nil then return '' end
  local t = type(v)
  if t == 'string' then return v end
  if t == 'number' then return tostring(v) end
  if t == 'boolean' then return v and '1' or '0' end
  local s = nil
  pcall(function() s = v:ToString() end)
  if s == nil then pcall(function() s = tostring(v) end) end
  return s or ''
end

-- 读一个 struct 元素（LibraryCard）的字段，两种路径都试
local function readCard(card)
  local rec = {}
  for _, f in ipairs(FIELDS) do
    local ok, v = pcall(function() return card:GetPropertyValue(f) end)
    if ok and v ~= nil and type(v) ~= 'userdata' then
      rec[f] = tostring(v)
    elseif ok and v ~= nil then
      rec[f] = str(v)
    end
  end
  local got = rec.card_type ~= nil and rec.card_type ~= ''
  if not got then
    pcall(function()
      card:ForEachProperty(function(prop)
        local name = str(prop)
        local nm = nil
        pcall(function() nm = prop:GetFName():ToString() end)
        nm = nm or name
        local key = nil
        for _, f in ipairs(FIELDS) do if f == nm then key = f end end
        if key then
          local okv, v = pcall(function() return prop:GetValue() end)
          if okv and v ~= nil then rec[key] = str(v) end
        end
      end)
    end)
  end
  return rec
end

local function exportNow(tag)
  local libs = FindAllOf('CardLibrary')
  if libs == nil or #libs == 0 then log(tag .. ': no CardLibrary') return false end
  local lib = libs[1]
  local okA, arr = pcall(function() return lib:GetPropertyValue('filteredCardsOrdered') end)
  if not okA or arr == nil then log(tag .. ': filteredCardsOrdered unavailable') return false end
  local lines = { table.concat(FIELDS, '\t') }
  local n = 0
  local errs = 0
  local okB, err = pcall(function()
    arr:ForEach(function(i, card)
      local rec = readCard(card)
      if rec.card_type and rec.card_type ~= '' then
        local row = {}
        row[1] = rec.deck_id or '-1'
        row[2] = rec.card_type
        for k = 3, #FIELDS do row[k] = rec[FIELDS[k]] or '0' end
        n = n + 1
        lines[#lines + 1] = table.concat(row, '\t')
      else
        errs = errs + 1
      end
    end)
  end)
  if not okB then log(tag .. ': ForEach error ' .. tostring(err)) end
  if n == 0 then log(tag .. ': 0 rows (errors=' .. errs .. ')') return false end
  local path = OUT_DIR .. '/kards_collection.tsv'
  local f, ferr = io.open(path, 'w')
  if not f then log(tag .. ': cannot write ' .. tostring(path) .. ' ' .. tostring(ferr)) return false end
  f:write(table.concat(lines, '\n') .. '\n')
  f:close()
  log(tag .. ': wrote ' .. n .. ' rows -> ' .. path)
  return true
end

local function tick()
  if done then return false end
  tries = tries + 1
  local ok, res = pcall(exportNow, 'auto#' .. tries)
  if ok and res then done = true return false end
  if tries >= 60 then log('auto: give up after 60 tries') return false end
  return true
end

keepAlive.tick = tick

RegisterBeginPlayPostHook(function()
  log('BeginPlay -> start auto export')
  done = false
  tries = 0
  pcall(function() LoopAsync(3000, keepAlive.tick) end)
end)

RegisterKeyBind(Key.F7, function()
  log('manual F7 export')
  pcall(exportNow, 'manual')
end)

log('loaded, output dir = ' .. OUT_DIR)

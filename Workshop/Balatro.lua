local cfg = GAMEGOD_OPTIONS
local update = love.update
local practice = os.getenv("GAMEGOD_BALATRO_PRACTICE") == "1"
if practice then
  assert(love.filesystem.getIdentity() == "Balatro-GameGod-Practice", "Practice save is not isolated")
  G.F_NO_ACHIEVEMENTS = true
end
local recipes = {
  kings={"j_blueprint","j_baron","j_mime"},
  twos={"j_blueprint","j_fibonacci","j_hack","j_wee"},
  flush={"j_four_fingers","j_shortcut","j_smeared"}
}
local function deal_jokers(keys, foil)
  local area, missing, owned = G.jokers, {}, {}
  for _,card in ipairs(area.cards) do owned[card.config.center.key]=true end
  for _,key in ipairs(keys) do
    if not owned[key] then
      if G.GAME.banned_keys and G.GAME.banned_keys[key] then return false end
      table.insert(missing,key)
    end
  end
  if #area.cards + #missing > 20 then return false end
  area.config.card_limit=math.max(area.config.card_limit,#area.cards+#missing)
  for _,key in ipairs(missing) do
    local card=create_card("Joker",area,nil,nil,true,false,key,"gg")
    if foil then card:set_edition({polychrome=true},true,true) end
    card:add_to_deck()
    area:emplace(card)
  end
  return true
end
local function deal(run)
  if run.ggBuild then return end
  for name,keys in pairs(recipes) do
    if cfg[name] and deal_jokers(keys,cfg.foil) then run.ggBuild=name end
  end
end
-- Bind every request to this process and to the profile seen at confirmation.
local root, session = os.getenv("GG_WORKSHOP"), os.getenv("GAMEGOD_BALATRO_SESSION")
local initial = os.getenv("GAMEGOD_BALATRO_REQUEST")
local job = {ticket="", phase="idle", completed=0, queue={}}
local next_poll, next_report = 0, 0
local loadout_ticket, assist_failed = "", false
local interval = 0.005

-- Special decks are single commands, never part of the saved launch plan.
-- Invalidate a confirmation if the player has since drawn or selected cards.
local revision, previous = 0, nil
local function table_state()
  local ready = G.STAGES and G.STAGE == G.STAGES.RUN and G.STATE == G.STATES.SELECTING_HAND
    and G.STATE_COMPLETE and not G.SETTINGS.paused and not G.OVERLAY_MENU
    and G.hand and G.deck and G.discard and G.playing_cards and G.HUD
    and not (G.CONTROLLER and G.CONTROLLER.locked)
  local hand = 0
  local deck = G.STAGES and G.STAGE == G.STAGES.RUN and G.playing_cards and #G.playing_cards or 0
  local parts = {tostring(G.GAME), G.SETTINGS.profile}
  if ready then
    hand = #G.hand.cards
    for _,card in ipairs(G.hand.cards) do
      parts[#parts+1] = tostring(card)..tostring(card.highlighted)
      if card.ability.forced_selection then hand = 0 end
    end
    if hand > deck then hand, deck = 0, 0 end
  end
  local signature = table.concat(parts,":")..":"..hand..":"..deck
  if signature ~= previous then revision, previous = revision+1, signature end
  return revision,hand,deck
end

local function has_gold(entry)
  local usage = G.PROFILES[G.SETTINGS.profile].joker_usage[entry.key]
  return usage and usage.wins and (usage.wins[8] or 0) > 0
end

-- Stake access is independent of deck wins, stickers and the global unlock flag.
local function stake_limit(key)
  local profile = G.PROFILES[G.SETTINGS.profile]
  if profile.all_unlocked then return 8 end
  local granted = profile.gg_stakes and profile.gg_stakes[key] or 1
  return math.min(8,math.max(granted,1+get_deck_win_stake(key)))
end

local function stake_decks()
  local decks = {}
  for _,deck in ipairs(G.P_CENTER_POOLS.Back or {}) do
    if not (deck.omit or deck.demo or deck.wip) then decks[#decks+1] = deck end
  end
  return decks
end

-- Only the run setup controls should see the extra options. The game still
-- uses the real win history for progress, stickers and victory checks.
local stake_ui_installed = false
local function install_stake_ui()
  if stake_ui_installed or not (G.UIDEF and G.FUNCS and G.UIDEF.stake_option) then return end
  local function wrap(owner,name)
    local original = assert(owner[name])
    owner[name] = function(...)
      local get_wins = get_deck_win_stake
      get_deck_win_stake = function(key)
        local profile = G.PROFILES[G.SETTINGS.profile]
        local level = key and profile.gg_stakes and profile.gg_stakes[key]
        if level then return math.max(get_wins(key),level-1) end
        return get_wins(key)
      end
      local ok,result = pcall(original,...)
      get_deck_win_stake = get_wins
      if not ok then error(result) end
      return result
    end
  end
  wrap(G.UIDEF,"stake_option")
  wrap(G.UIDEF,"viewed_stake_option")
  wrap(G.FUNCS,"change_viewed_back")
  local column = G.UIDEF.deck_stake_column
  G.UIDEF.deck_stake_column = function(key)
    local result = column(key)
    local limit = stake_limit(key)
    for _,row in ipairs(result.nodes) do
      if row.config.id and row.config.id<=limit then
        row.config.minw = 0.45
        row.nodes[1].config.minw,row.nodes[1].config.minh = 0.37,0.17
      end
    end
    return result
  end
  local check = G.FUNCS.RUN_SETUP_check_stake
  G.FUNCS.RUN_SETUP_check_stake = function(e)
    local limit = stake_limit(G.GAME.viewed_back.effect.center.key)
    if e.config.gg_limit ~= limit then
      e.config.id, e.config.gg_limit = nil,limit
    end
    return check(e)
  end
  stake_ui_installed = true
end

local function publish()
  local rev,hand,deck = table_state()
  local gold, total = 0, 0
  if G.PROFILES and G.PROFILES[G.SETTINGS.profile] and G.PROFILES[G.SETTINGS.profile].joker_usage then
    for _,entry in ipairs(G.P_CENTER_POOLS.Joker) do
      if not (entry.demo or entry.wip or entry.omit) then
        total = total + 1
        if has_gold(entry) then gold = gold + 1 end
      end
    end
  end
  local path = root .. "/collection-state"
  local decks, at_gold = stake_decks(), 0
  for _,deck in ipairs(decks) do
    if stake_limit(deck.key)==8 then at_gold=at_gold+1 end
  end
  local file = assert(io.open(path .. ".new", "w"))
  file:write(table.concat({
    session, practice and 1 or 0, G.SETTINGS.profile, job.ticket, job.phase,
    job.completed, #job.queue, job.queue[job.completed+1] and job.queue[job.completed+1].category or "", loadout_ticket,
    rev, hand, deck, gold, total, job.effect or "",
    hand>0 and G.GAME.stake==8 and not G.GAME.seeded and not G.GAME.challenge and 1 or 0,
    at_gold,#decks
  }, "|"))
  file:close()
  assert(os.rename(path .. ".new", path))
end

local function request(name)
  local file = io.open(root .. "/" .. name .. "-request", "r")
  if not file then return end
  local line = file:read("*l") or ""
  file:close()
  local key, expiry, payload = line:match("^(%x+)|(%d+)|(.+)$")
  if key == session and tonumber(expiry) >= os.time() then return payload end
end

local function loadout()
  local line = request("loadout")
  if not line then return end
  local ticket, slot, values = line:match("^(%x+)|([123])|([a-z0-9=,]*)$")
  if not ticket or ticket == loadout_ticket or tonumber(slot) ~= G.SETTINGS.profile then return end
  local options = {}
  for key,value in values:gmatch("(%a+)=(%d+)") do options[key]=tonumber(value) end
  if cfg.free and not options.free and G.STATE == G.STATES.SHOP and calculate_reroll_cost then
    calculate_reroll_cost(true)
  end
  cfg, loadout_ticket, assist_failed, next_report = options, ticket, false, 0
end

local function ordered(a,b)
  if a.order ~= b.order then return (a.order or math.huge) < (b.order or math.huge) end
  return a.key < b.key
end

local function prepare_hand(wild)
  local ranks = wild and {"2","5","8","J","K"} or {"Q","Q"}
  local cards, chosen = {}, {}
  assert(#G.hand.cards >= #ranks and G.hand.config.highlighted_limit >= #ranks)
  for _,area in ipairs({G.hand.highlighted,G.hand.cards}) do
    for _,card in ipairs(area) do
      if not chosen[card] and #cards < #ranks then
        cards[#cards+1] = card
        chosen[card] = true
      end
    end
  end
  G.hand:unhighlight_all()
  for i,card in ipairs(cards) do
    -- Keep suit, seal and edition. Spaced ranks avoid Straight Flush.
    local suit = card.base.suit:sub(1,1)
    card:set_base(assert(G.P_CARDS[suit.."_"..ranks[i]]))
    card:set_ability(wild and G.P_CENTERS.m_wild or G.P_CENTERS.m_glass)
    if not wild then card.ability.extra = 1 end
    G.hand:add_to_highlighted(card,true)
  end
end

local function trim_deck()
  local remove = #G.playing_cards - 20
  local plain, enhanced = {}, {}
  for _,area in ipairs({G.discard,G.deck}) do
    for _,card in ipairs(area.cards) do
      local special = card.edition or card.seal or card.config.center_key ~= "c_base"
      table.insert(special and enhanced or plain,card)
    end
  end
  assert(remove>0 and #plain+#enhanced+#G.hand.cards == #G.playing_cards and #G.hand.cards<=20)
  assert(deal_jokers({"j_erosion","j_half","j_card_sharp"}))
  for i=1,remove do
    local card = plain[i] or enhanced[i-#plain]
    card:remove()
  end
  G.deck.config.card_limit = #G.playing_cards
  assert(#G.playing_cards == 20)
end

local function give_soul()
  local area = G.consumeables
  local owned = false
  for _,card in ipairs(area.cards) do
    if card.config.center_key == "c_soul" then owned = true end
  end
  assert(#G.jokers.cards < 20 and (owned or #area.cards < 12))
  if not owned then assert(not G.GAME.banned_keys.c_soul) end
  G.jokers.config.card_limit = math.max(G.jokers.config.card_limit,#G.jokers.cards+1)
  if owned then return end
  area.config.card_limit = math.max(area.config.card_limit,#area.cards+1)
  local soul = create_card("Spectral",area,nil,nil,true,false,"c_soul","gg")
  soul:add_to_deck()
  area:emplace(soul)
end

local function gold_team()
  assert(G.sticker_map[G.GAME.stake]=="Gold" and not G.GAME.seeded and not G.GAME.challenge)
  local keys, owned = {}, {}
  for _,card in ipairs(G.jokers.cards) do
    local entry = card.config.center
    owned[entry.key] = true
    if not has_gold(entry) then table.insert(keys,entry.key) end
  end
  for _,entry in ipairs(G.P_CENTER_POOLS.Joker) do
    if #keys>=5 then break end
    if not (entry.demo or entry.wip or entry.omit or has_gold(entry) or owned[entry.key]
        or G.GAME.banned_keys[entry.key]) then table.insert(keys,entry.key) end
  end
  assert(#keys>0 and deal_jokers(keys))
end

local function suit_deck(glass)
  local keys = glass and {"j_oops","j_bloodstone","j_hanging_chad","j_glass"}
    or {"j_four_fingers","j_shortcut","j_tribe","j_order"}
  assert(deal_jokers(keys))
  for _,card in ipairs(G.playing_cards) do
    if glass then
      card:change_suit("Hearts")
      card:set_ability(G.P_CENTERS.m_glass)
      -- Restore standard glass odds when switching from the guaranteed pair.
      card.ability.extra = G.P_CENTERS.m_glass.config.extra
    else
      card:set_ability(G.P_CENTERS.m_wild)
    end
  end
  G.hand:parse_highlighted()
end

local function queue_stakes(next_only)
  assert(stake_ui_installed and G.sticker_map[8]=="Gold")
  local decks = stake_decks()
  assert(#decks>0)
  table.sort(decks,ordered)
  -- Cross one threshold on every eligible deck before moving up a level.
  for level=2,8 do
    for _,deck in ipairs(decks) do
      local current = stake_limit(deck.key)
      if current<level and (not next_only or current+1==level) then
        job.queue[#job.queue+1]={category="stakes",entry=deck,level=level}
      end
    end
  end
end

local function receive(now, explicit)
  local line = explicit or initial
  initial = nil
  if not line or line == "" then line = request("collection") end
  if not line then return end
  local ticket, slot, categories = line:match("^(%x+)|([123])|(.+)$")
  if not ticket or ticket == job.ticket then return end
  local pools = G.P_CENTER_POOLS
  job = {ticket=ticket, profile=tonumber(slot), pools=pools, phase="working",
         completed=0, queue={}, due=now+interval, checkpoint=now+0.1}
  next_report = 0
  if job.profile ~= G.SETTINGS.profile then job.phase = "stale"; return end
  local effect, rev = categories:match("^special|([a-z]+)|(%d+)$")
  if effect then
    job.effect = effect
    local current, hand = table_state()
    if current ~= tonumber(rev) then job.phase = "stale"; return end
    if effect == "gold" then
      assert(G.sticker_map[8] == "Gold")
      categories = "gold"
    else
      assert(hand>0)
      if effect == "wild" or effect == "glass" then prepare_hand(effect=="wild")
      elseif effect == "tiny" then trim_deck()
      elseif effect == "soul" then give_soul()
      elseif effect == "relay" then gold_team()
      elseif effect == "hearts" or effect == "rainbow" then suit_deck(effect=="hearts")
      else error("Unknown special deck") end
      save_run()
      G.FILE_HANDLER.force = true
      job.phase = "done"
      return
    end
  end
  local groups = {
    gold = {pools.Joker},
    decks = {pools.Back}, jokers = {pools.Joker}, tarot = {pools.Tarot, pools.Planet}, planets={pools.Planet}, tarots={pools.Tarot},
    spectral = {pools.Spectral}, vouchers = {pools.Voucher},
    extras = {pools.Booster, pools.Edition, pools.Enhanced, pools.Seal, pools.Tag, G.P_BLINDS}
  }
  local seen = {}
  for category in categories:gmatch("[a-z]+") do
    if category=="stakes" or category=="stakesnext" then
      queue_stakes(category=="stakesnext")
    else
      assert(category ~= "gold" or effect == "gold")
      local needs_unlock = category == "decks" or category == "jokers" or category == "vouchers"
      for _,pool in ipairs(groups[category]) do
        local missing = {}
        for _,entry in pairs(pool) do
          if not (entry.demo or entry.wip or entry.omit or seen[entry.key])
              and ((category=="gold" and not has_gold(entry)) or
                (category~="gold" and (not entry.discovered or (needs_unlock and not entry.unlocked)))) then
            seen[assert(entry.key)] = true
            table.insert(missing,entry)
          end
        end
        table.sort(missing,ordered)
        for _,entry in ipairs(missing) do
          table.insert(job.queue,{entry=entry, category=category})
        end
      end
    end
  end
  if #job.queue == 0 then job.phase = "done" end
end

local function unlock_one(item)
  local entry = item.entry
  if item.category=="stakes" then
    local profile = G.PROFILES[job.profile]
    local current = stake_limit(entry.key)
    if item.level<=current then return end
    assert(item.level==current+1)
    profile.gg_stakes = profile.gg_stakes or {}
    profile.gg_stakes[entry.key] = item.level
    return
  end
  if item.category == "gold" then
    local usage = G.PROFILES[job.profile].joker_usage
    local record = usage[entry.key] or {count=0,order=entry.order,losses={}}
    record.wins = record.wins or {}
    record.wins[8] = math.max(1,record.wins[8] or 0)
    usage[entry.key] = record
    return
  end
  entry.alerted, entry.discovered, entry.unlocked = true, true, true
  for i=#G.P_LOCKED,1,-1 do
    if G.P_LOCKED[i] == entry then table.remove(G.P_LOCKED,i); break end
  end
  if item.category == "decks" then
    table.sort(job.pools.Back, function(a,b)
      if not a.unlocked ~= not b.unlocked then return not not a.unlocked end
      return ordered(a,b)
    end)
  end
end

-- The game's save thread is asynchronous. Only report success after reading
-- every newly unlocked key back from both tables, without evaluating the save.
local function persisted()
  if job.effect == "gold" then
    local profile = get_compressed(job.profile .. "/profile.jkr") or ""
    local usage = profile:match('%["joker_usage"%]=(%b{})')
    if not usage then return false end
    for _,item in ipairs(job.queue) do
      local record = usage:match('%["'..item.entry.key..'"%]=(%b{})')
      local wins = record and record:match('%["wins"%]=(%b{})')
      if not wins or not wins:find('%[8%]=[1-9]') then return false end
    end
    return true
  end
  local unlocked, discovered, stakes
  for _,item in ipairs(job.queue) do
    if item.category=="stakes" then
      if not stakes then
        local profile = get_compressed(job.profile .. "/profile.jkr") or ""
        stakes = profile:match('%["gg_stakes"%]=(%b{})')
      end
      local saved = stakes and tonumber(stakes:match('%["'..item.entry.key..'"%]=(%d+)'))
      if not saved or saved<item.level then return false end
    else
      if not unlocked then
        local meta = get_compressed(job.profile .. "/meta.jkr") or ""
        unlocked = meta:match('%["unlocked"%]=(%b{})')
        discovered = meta:match('%["discovered"%]=(%b{})')
        if not unlocked or not discovered then return false end
      end
      local flag = '["' .. item.entry.key .. '"]=true'
      if not unlocked:find(flag,1,true) or not discovered:find(flag,1,true) then return false end
    end
  end
  return true
end

local function advance(now)
  if job.phase ~= "working" then return end
  if job.profile ~= G.SETTINGS.profile or job.pools ~= G.P_CENTER_POOLS then
    job.phase = "stale"
  elseif job.deadline then
    if now < job.check then return end
    job.check = now + 0.05
    local ok, saved = pcall(persisted)
    if ok and saved then job.phase = "done"
    elseif now > job.deadline then job.phase = "failed"
    else return end
  else
    -- Fixed 5 ms steps on the game thread. Limit catch-up after a long frame
    -- and coalesce disk writes so the save worker never needs 200 writes/s.
    local steps = 0
    while now >= job.due and job.completed < #job.queue and steps < 8 do
      unlock_one(job.queue[job.completed+1])
      job.completed = job.completed + 1
      job.due = job.due + interval
      steps = steps + 1
    end
    if steps == 0 then return end
    if job.due <= now then job.due = now + interval end
    if job.completed == #job.queue or now >= job.checkpoint then
      set_discover_tallies()
      set_profile_progress()
      G:save_progress()
      G.FILE_HANDLER.force = true
      job.checkpoint = now + 0.1
    end
    if job.completed < #job.queue then return end
    job.deadline, job.check = now + 4, now
  end
  next_report = 0
end

-- The achievement driver is bundled after this adapter. It temporarily owns
-- the table without editing the player's saved loadout.
local auto_playing = false
local function collection()
  if not session or not root or not G.P_CENTER_POOLS then return end
  install_stake_ui()
  local now = love.timer.getTime()
  if not auto_playing and now >= next_poll then
    next_poll = now + 0.1
    loadout()
    if job.phase ~= "working" then
      local ok, err = pcall(receive,now)
      if not ok then print("GameGod collection",err); job.phase = "failed" end
    end
  end
  if job.phase == "working" then
    local ok, err = pcall(advance, now)
    if not ok then
      print("GameGod collection", err)
      job.phase = "failed"
      next_report = 0
    end
  end
  if now >= next_report then
    publish()
    next_report = now + (job.phase == "working" and 0.1 or 0.6)
  end
end

do
  local open = Card.open
  function Card:open(...)
    local result = open(self,...)
    if cfg.pack and self.opening and G.GAME.pack_size then
      G.GAME.pack_choices = G.GAME.pack_size
    end
    return result
  end
end
local function assist()
  if G.STAGE~=G.STAGES.RUN or not G.GAME or not G.HUD then return end
  local run=G.GAME
  local r=run.current_round
  if not r then return end
  if G.STATE==G.STATES.SHOP then
    if cfg.free then r.reroll_cost=0 end
    if G.STATE_COMPLETE and G.shop and G.shop_jokers and not G.load_shop_jokers then
      if cfg.shop and run.shop and run.shop.joker_max<cfg.shop then
        change_shop_size(cfg.shop-run.shop.joker_max)
      end
      if cfg.money and run.dollars<cfg.money then ease_dollars(cfg.money-run.dollars,true) end
    end
    return
  end
  if G.STATE~=G.STATES.SELECTING_HAND or not G.STATE_COMPLETE or not G.hand then return end
  if cfg.hands and r.hands_left<run.round_resets.hands then ease_hands_played(run.round_resets.hands-r.hands_left,true) end
  if cfg.discards and r.discards_left<math.max(1,run.round_resets.discards) then
    ease_discard(math.max(1,run.round_resets.discards)-r.discards_left,true,true)
  end
  if cfg.money and run.dollars<cfg.money then ease_dollars(cfg.money-run.dollars,true) end
  if cfg.slots then G.jokers.config.card_limit=math.max(G.jokers.config.card_limit,cfg.slots) end
  if cfg.pockets then G.consumeables.config.card_limit=math.max(G.consumeables.config.card_limit,cfg.pockets) end
  if cfg.size and G.hand.config.card_limit<cfg.size then G.hand:change_size(cfg.size-G.hand.config.card_limit) end
  if cfg.blind and run.blind and run.blind.chips>0 and run.ggBlindRound~=run.round then
    run.ggBlindRound=run.round
    run.blind.chips=math.max(1,math.floor(run.blind.chips*cfg.blind/100))
    run.blind.chip_text=number_format(run.blind.chips)
  end
  if cfg.levels then
    for name,h in pairs(run.hands) do
      if h.level<cfg.levels then level_up_hand(nil,name,true,cfg.levels-h.level) end
    end
  end
  deal(run)
end
function love.update(dt,...)
  update(dt,...)
  local connected, err = pcall(collection)
  if not connected then
    print("GameGod collection", err)
    session = nil
  end
  if not auto_playing and not assist_failed and next(cfg) then
    local ok, result = pcall(assist)
    if not ok then
      print("GameGod", result)
      assist_failed = true
    end
  end
end

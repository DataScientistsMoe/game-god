local cfg = GAMEGOD_OPTIONS
local update = love.update
local recipes = {
  kings={"j_blueprint","j_baron","j_mime"},
  twos={"j_blueprint","j_fibonacci","j_hack","j_wee"},
  flush={"j_four_fingers","j_shortcut","j_smeared"}
}
local function deal(run)
  if run.ggBuild then return end
  for name,keys in pairs(recipes) do
    if cfg[name] then
      local area, missing = G.jokers, {}
      local owned = {}
      for _,card in ipairs(area.cards) do owned[card.config.center.key]=true end
      for _,key in ipairs(keys) do
        if not owned[key] then table.insert(missing,key) end
      end
      if #area.cards + #missing > 20 then return end
      area.config.card_limit=math.max(area.config.card_limit,#area.cards+#missing)
      for _,key in ipairs(missing) do
        local card=create_card("Joker",area,nil,nil,true,false,key,"gg")
        if cfg.foil then card:set_edition({polychrome=true},true,true) end
        card:add_to_deck()
        area:emplace(card)
      end
      run.ggBuild=name
    end
  end
end
local function collection()
  if not cfg.collection then return end
  cfg.collection=nil
  local profile=G.PROFILES[G.SETTINGS.profile]
  if profile.all_unlocked then return end
  profile.all_unlocked=true
  for _,pool in ipairs({G.P_CENTERS,G.P_BLINDS,G.P_TAGS}) do
    for _,entry in pairs(pool) do
      if not (entry.demo or entry.wip) then
        entry.alerted,entry.discovered,entry.unlocked=true,true,true
      end
    end
  end
  set_profile_progress()
  set_discover_tallies()
  G:save_progress()
  G.FILE_HANDLER.force=true
end
local function assist()
  if G.STAGE~=G.STAGES.RUN or not G.GAME or not G.HUD then return end
  local run=G.GAME
  local r=run.current_round
  if not r then return end
  if cfg.free and G.STATE==G.STATES.SHOP then r.reroll_cost=0 end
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
  collection()
end
local failed=false
function love.update(dt,...)
  update(dt,...)
  if not failed then
    local ok,msg=pcall(assist)
    if not ok then failed=true; print("GameGod",msg) end
  end
end

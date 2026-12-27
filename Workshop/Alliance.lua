local cfg = GAMEGOD_OPTIONS
local update = love.update
local function advance(slot,settings)
  if cfg.campaign then
    for i=1,settings.main_campaign_levels do
      local level=slot.levels[i] or {}
      level.stars=3
      for mode=1,(cfg.trials and 3 or 1) do level[mode]=math.max(1,level[mode] or 0) end
      slot.levels[i]=level
    end
  end
  if cfg.heroes then
    local threshold=settings.hero_xp_thresholds
    for _,hero in pairs(slot.heroes.status) do
      hero.xp=math.max(hero.xp or 0,threshold[#threshold])
      for name in pairs(hero.skills) do
        hero.skills[name]=math.max(hero.skills[name],name=="ultimate" and settings.max_hero_ultimate_level or 3)
      end
    end
  end
  if cfg.wall or cfg.siege then
    local team=cfg.wall and {"hero_lumenir","hero_dragon_gem"} or {"hero_vesper","hero_raelyn"}
    local towers=cfg.wall and {"arborean_emissary","ghost","arcane_wizard","ray","ballista"}
      or {"paladin_covenant","royal_archers","arcane_wizard","ballista","flamespitter"}
    for _,key in ipairs(team) do assert(slot.heroes.status[key],"missing hero") end
    for _,key in ipairs(towers) do assert(slot.towers.status[key],"missing tower") end
    slot.heroes.team,slot.towers.selected=team,towers
  end
  if cfg.tree then
    local u=slot.upgrades
    u.heroes={1,2,3,4,5,6,7}
    u.alliance={1,2,3,4,5,6,7,8,9}
    u.towers={1,2,3,4,5,6,7,8}
    if #(u.reinforcements or {})<5 then u.reinforcements={1,2,4,6,8} end
  end
  if cfg.gems then slot.gems=math.max(slot.gems or 0,cfg.gems) end
  if cfg.stock then
    for k,n in pairs(slot.items.status) do
      if type(n)=="number" then slot.items.status[k]=math.max(n,cfg.stock) end
    end
  end
end
local seen,initial,elapsed=nil,nil,0
local function battle(store,dt)
  if not store or not store.level_init_finished or store.game_outcome or store.paused then return end
  if store~=seen then seen,initial=store,store.lives end
  if cfg.gold then store.player_gold=math.max(store.player_gold,cfg.gold) end
  if cfg.hearts and initial then store.lives=math.max(initial,store.lives) end
  elapsed=elapsed+dt
  if elapsed<0.1 then return end
  elapsed=0
  local signal=package.loaded["hump.signal"]
  if cfg.powers and signal then signal.emit("debug-ready-user-powers") end
  if not (cfg.heal or cfg.one or cfg.fragile) then return end
  for _,e in pairs(store.entities) do
    local h=e.health
    if h and h.hp and h.hp_max and h.hp>0 and not h.dead then
      if e.enemy and not e.boss and not string.find(e.template_name or "","boss") and (cfg.one or cfg.fragile) then
        h.hp=math.min(h.hp,cfg.one and 1 or math.ceil(h.hp_max/cfg.fragile))
      elseif cfg.heal and not e.enemy and (e.hero or e.soldier) then h.hp=h.hp_max end
    end
  end
end
local attempted,failed=false,false
local function assist(dt)
  local s,settings=package.loaded.storage,package.loaded.game_settings
  if cfg.slot and not attempted and s and settings and s.load_slot and settings.hero_xp_thresholds and (love.filesystem.getInfo or love.filesystem.exists)("slot_"..cfg.slot..".lua") then
    attempted=true
    local slot=s:load_slot(cfg.slot)
    if slot and slot.levels and slot.heroes then
      advance(slot,settings)
      s:save_slot(slot,cfg.slot)
      print("GameGod: slot saved",cfg.slot)
    end
  end

end
function love.update(dt,...)
  local game=package.loaded.game
  local st=game and game.store
  if st and st.level_init_finished and not st.paused and not st.game_outcome and cfg.speed then dt=dt*cfg.speed end
  update(dt,...)
  if not attempted then
    local ok,err=pcall(assist,dt)
    if not ok then attempted=true; print("GameGod progress",err) end
  end
  if not failed and game then
    local ok,err=pcall(battle,game.store,dt)
    if not ok then failed=true; print("GameGod",err) end
  end
end

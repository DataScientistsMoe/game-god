-- Appended to Balatro.lua by Workshop/build.sh. Only game actions produce
-- wins, stickers and achievements. Steam is queried for confirmation only.
if not root or not session or practice then return end

local task = {ticket="",phase="idle",goals="",wins=0}
local function account()
  if not G.STEAM or G.F_NO_ACHIEVEMENTS or not G.STEAM.initial_fetch then return "" end
  local bits={}
  for n=1,31 do
    local ok,earned=G.STEAM.userStats.getAchievement(string.format("BAL_%02d",n))
    if not ok then return "" end
    bits[n]=earned and "1" or "0"
  end
  return table.concat(bits)
end

local function progress()
  local p=G.PROFILES[G.SETTINGS.profile]
  local a={decks=0,stickers=0,challenges=0,won=0}
  for _,deck in ipairs(stake_decks()) do
    local highest=get_deck_win_stake(deck.key)
    if highest>0 then a.won=a.won+1 end
    if highest>=8 then a.decks=a.decks+1
    elseif not a.back then a.back=deck end
    if deck.unlocked and stake_limit(deck.key)==8 and not a.gold then a.gold=deck end
  end
  for _,entry in ipairs(G.P_CENTER_POOLS.Joker) do
    if not (entry.demo or entry.wip or entry.omit) and has_gold(entry) then a.stickers=a.stickers+1 end
  end
  for i,c in ipairs(G.CHALLENGES) do
    if p.challenge_progress.completed[c.id] then a.challenges=a.challenges+1
    elseif not a.challenge then a.challenge=i end
  end
  return a
end

local function menu()
  return G.STAGE==G.STAGES.MAIN_MENU and not (G.screenwipe or G.SETTINGS.paused or G.OVERLAY_MENU)
end

local function report()
  local a=progress()
  local p=G.PROFILES[G.SETTINGS.profile].career_stats
  local path=root.."/achievement-state"
  local f=assert(io.open(path..".new","w"))
  local ante=auto_playing and G.GAME.round_resets and G.GAME.round_resets.ante or 0
  f:write(table.concat({session,G.SETTINGS.profile,task.ticket,task.phase,task.reason or "",
    menu() and 1 or 0,account(),task.goals,task.target or "",a.decks,a.stickers,a.challenges,
    p.c_cards_played or 0,p.c_cards_discarded or 0,task.wins,ante},"|"))
  f:close()
  assert(os.rename(path..".new",path))
end

local next_status,next_command=0,0
local function finish(phase,reason)
  if auto_playing then
    cfg=task.saved
    if task.preparing and job.phase=="working" then
      job.phase="stale"
      if task.slot==G.SETTINGS.profile and job.completed>0 then
        set_discover_tallies()
        set_profile_progress()
        G:save_progress()
        G.FILE_HANDLER.force=true
      end
    end
  end
  auto_playing=false
  task.phase,task.reason,task.run,task.saved=phase,reason,nil,nil
  task.inflight=nil
  next_status=0
end

local function pending(id)
  return task.goals:sub(id,id)=="1" and task.earned:sub(id,id)=="0"
end

local function prepare(now,a)
  local groups={}
  local function include(name) groups[#groups+1]=name end
  local p=G.PROFILES[task.slot]
  local need_challenges=(task.firstChallenge or pending(22) or pending(23) or task.allChallenges) and not p.challenges_unlocked
  if pending(29) then
    groups={"decks","jokers","tarot","spectral","vouchers","extras"}
  else
    if task.allDecks or need_challenges then include("decks") end
    if pending(25) then include("planets") end
    if pending(26) then include("tarots") end
    if pending(27) then include("spectral") end
    if pending(28) then include("vouchers") end
  end
  if task.allDecks or (not a.gold and (task.allStickers or pending(4) or pending(5) or pending(6))) then
    include("stakes")
  end
  if #groups>0 then
    receive(now,task.ticket.."|"..task.slot.."|"..table.concat(groups,","))
    task.preparing=true
  end
end

local last_request
local function command_auto(now)
  local line=request("achievement")
  if not line then return end
  local ticket,slot,goals=line:match("^(%x+)|([123])|(.+)$")
  if not ticket or #ticket~=32 or ticket==last_request then return end
  last_request=ticket
  if tonumber(slot)~=G.SETTINGS.profile then return end
  if auto_playing then
    if goals=="stop:"..task.ticket then
      task.ticket=ticket
      finish("stopped")
    end
    return
  end
  if #goals~=31 or goals:find("[^01]") or not goals:find("1") then return end
  task={ticket=ticket,slot=tonumber(slot),phase="running",goals=goals,wins=0,stage="home",
    time=0,changed=0,wait=1,earned=account(),attempts=0,noChange=0,started=now}
  next_status=0
  if not menu() or job.phase=="working" or G.PROFILES[task.slot].all_unlocked then return finish("blocked","menu") end
  if task.earned=="" then return finish("blocked","steam") end
  local a=progress()
  task.allDecks=goals:sub(30,30)=="1" and (a.decks<15 or pending(30))
  task.allStickers=goals:sub(31,31)=="1" and (a.stickers<150 or pending(31))
  task.allChallenges=goals:sub(23,23)=="1" and (a.challenges<20 or pending(23))
  task.firstChallenge=goals:sub(22,22)=="1" and a.challenges==0
  task.saved,cfg,auto_playing=cfg,{},true
  prepare(now,a)
end

local function defer(dt) task.wait=task.time+dt end
local function start_next()
  if task.preparing then
    if job.phase=="working" then return end
    if job.phase~="done" then return finish("failed","save") end
    task.preparing=false
    set_discover_tallies()
    defer(1)
    return
  end
  task.earned=account()
  if task.earned=="" then return finish("blocked","steam") end
  local a=progress()
  local p=G.PROFILES[task.slot]
  local challenge=(task.allChallenges and a.challenge or task.firstChallenge and a.challenges==0)
    or pending(22) or pending(23)
  local decks=task.allDecks and a.back
  local stickers=task.allStickers and a.stickers<150
  local gold=decks or stickers or pending(30) or pending(31) or pending(4) or pending(5) or pending(6)
  local normal=false
  for i=1,31 do
    if i~=22 and i~=23 and pending(i) then normal=true end
  end
  if not (gold or normal or challenge) then return finish("done") end
  -- Victory checks can use the previous run's progress snapshot. Allow one
  -- further win, but never loop indefinitely on a stale Steam connection.
  local mark=table.concat({a.won,a.decks,a.stickers,a.challenges,task.earned},"/")
  task.noChange=mark==task.mark and task.noChange+1 or 0
  task.mark=mark
  if task.noChange>=2 or task.attempts>=48 then return finish("blocked","progress") end
  task.attempts=task.attempts+1
  task.inflight={}
  local prerequisites=challenge and not p.challenges_unlocked
  if gold or normal or prerequisites then
    local back=decks or (gold and a.gold) or G.P_CENTERS.b_red
    if prerequisites and not decks then
      for _,b in ipairs(stake_decks()) do
        if b.unlocked and get_deck_win_stake(b.key)==0 and (not gold or stake_limit(b.key)==8) then back=b;break end
      end
    end
    if not back.unlocked or (gold and stake_limit(back.key)~=8) then return finish("blocked","stakes") end
    task.target=back.key
    task.stake=gold and 8 or 1
    G.GAME.viewed_back=Back(back)
    G.viewed_stake=task.stake
    G.FUNCS.change_stake({to_key=task.stake})
    G.SETTINGS.current_setup="New Run"
    G.FUNCS.start_setup_run(nil)
  else
    local number=a.challenge or 1
    if (p.challenges_unlocked or 0)<number then return finish("blocked","challenge") end
    task.target=G.CHALLENGES[number].id
    task.stake=nil
    G.FUNCS.start_challenge_run({config={id=number}})
  end
  task.stage="starting"
  defer(.7)
end

local function reinforce()
  local keys,seen={},{}
  for _,c in ipairs(G.jokers.cards) do seen[c.config.center.key]=true end
  for _,c in ipairs(G.P_CENTER_POOLS.Joker) do
    if #keys+#G.jokers.cards>=20 then break end
    if not (seen[c.key] or has_gold(c) or G.GAME.banned_keys[c.key] or c.omit or c.wip or c.demo) then
      keys[#keys+1]=c.key
    end
  end
  if #keys>0 then assert(deal_jokers(keys)) end
end

-- Use the table and the game's normal actions. Only the two explicitly
-- selected career counters are advanced before the corresponding action.
local function setup_hand(r,f)
  G.jokers.config.card_limit=20
  local career=G.PROFILES[task.slot].career_stats
  if pending(8) and not f.discarded and r.current_round.discards_left>0 then
    f.discarded=true
    G.hand:unhighlight_all()
    if #G.hand.highlighted==0 then G.hand:add_to_highlighted(G.hand.cards[1],true) end
    career.c_cards_discarded=math.max(2499,career.c_cards_discarded or 0)
    G.FUNCS.discard_cards_from_highlighted(nil)
    f.sent=true
    defer(.6)
    return true
  end
  if pending(24) and not f.soul then
    give_soul()
    for _,card in ipairs(G.consumeables.cards) do
      if card.config.center_key=="c_soul" then
        f.soul=true
        G.FUNCS.use_card({config={ref_table=card}})
        defer(2)
        return true
      end
    end
  end
  if pending(12) and not f.vouchers then
    if r.dollars<100 then ease_dollars(100-r.dollars,true) end
    local used=0
    for _,key in ipairs({"v_grabber","v_wasteful","v_hone","v_clearance_sale","v_blank","v_paint_brush","v_telescope","v_reroll_surplus"}) do
      if used>=5 then break end
      if not r.used_vouchers[key] then
        local v=create_card("Voucher",G.play,nil,nil,true,false,key,"gg")
        G.play:emplace(v)
        v:redeem()
        G.E_MANAGER:add_event(Event({func=function() v:remove();return true end}))
        used=used+1
      end
    end
    f.vouchers=true
    defer(4)
    return true
  end
  if pending(9) and r.dollars<400 then ease_dollars(400-r.dollars,true) end
  if pending(20) and not f.grown then
    f.grown=true
    for i=#G.playing_cards+1,80 do create_playing_card({front=G.P_CARDS.H_A},G.deck,true):add_to_deck() end
    G.deck.config.card_limit=#G.playing_cards
  elseif pending(19) and not f.trimmed and #G.playing_cards>20 then
    f.trimmed=true
    trim_deck()
  end
  if pending(7) then career.c_cards_played=math.max(2499,career.c_cards_played or 0) end
  if task.allStickers and r.stake==8 and r.round_resets.ante==r.win_ante and not f.relay then
    reinforce()
    f.relay=true
  end
end

local function play(r,f)
  if not r.challenge and setup_hand(r,f) then return end
  assert(#G.hand.cards>=5,"hand size")
  for k,h in pairs(r.hands) do if h.level<15 then level_up_hand(nil,k,true,15-h.level) end end
  G.hand:unhighlight_all()
  local cards={}
  for _,c in ipairs(G.hand.highlighted) do cards[#cards+1]=c end
  for _,c in ipairs(G.hand.cards) do
    if #cards<5 and not c.highlighted then cards[#cards+1]=c end
  end
  local suit=r.blind.name=="The Head" and "S" or "H"
  local ranks,enhance={"A","A","A","A","A"},"m_bonus"
  if not r.challenge then
    if pending(10) and not f.wild then ranks,enhance,f.wild={"2","5","8","J","K"},"m_wild",true
    elseif pending(14) and not f.royal then ranks,f.royal={"T","J","Q","K","A"},true
    elseif (pending(13) or pending(18)) and not f.glass then enhance,f.glass="m_glass",true end
  end
  for i,c in ipairs(cards) do
    c:set_base(assert(G.P_CARDS[suit.."_"..ranks[i]]))
    c:set_ability(G.P_CENTERS[enhance])
    if enhance=="m_glass" and pending(13) then c.ability.extra=1 end
    c:set_edition({polychrome=true},true,true)
    c:set_seal("Red",true,true)
    if not c.highlighted then G.hand:add_to_highlighted(c,true) end
  end
  assert(#G.hand.highlighted==5)
  f.sent=true
  G.FUNCS.play_cards_from_highlighted()
  defer(.8)
end

local function blind(r,f)
  if r.challenge then
    if G.hand.config.card_limit<6 then G.hand:change_size(6-G.hand.config.card_limit) end
  else
    G.jokers.config.card_limit=20
    assert(deal_jokers({"j_chicot"}))
  end
  local b=r.blind_on_deck
  if b=="Boss" then
    if r.challenge and r.round_resets.blind_choices.Boss=="bl_final_leaf" and
        G.jokers.config.card_limit>0 and #G.jokers.cards<G.jokers.config.card_limit then
      deal_jokers({"j_chicot"})
    end
    if r.modifiers.minus_hand_size_per_X_dollar and r.dollars>0 then ease_dollars(-r.dollars,true) end
    if r.modifiers.chips_dollar_cap and r.dollars<100 then ease_dollars(100-r.dollars,true) end
    f.chosen=G.blind_select
    G.FUNCS.select_blind({config={ref_table=G.P_BLINDS[r.round_resets.blind_choices.Boss]}})
    defer(.5)
  else
    local box=G.blind_select_opts[string.lower(b)]
    if box and box~=f.skipped and box:get_UIE_by_ID("tag_container") then
      f.skipped=box
      G.FUNCS.skip_blind({UIBox=box})
      defer(1.1)
    end
  end
end

local function step(dt)
  if not session then return finish("blocked","profile") end
  if task.slot~=G.SETTINGS.profile or G.PROFILES[task.slot].all_unlocked then return finish("blocked","profile") end
  task.time=task.time+dt
  if task.time<task.wait or G.screenwipe then return end
  local s,S,r,f=G.STATE,G.STATES,G.GAME,task.inflight
  if task.state~=s then
    task.state,task.changed=s,task.time
    if f then f.sent=false end
  end
  local elapsed=task.time-task.changed
  if elapsed>60 and job.phase~="working" then return finish("blocked","timeout") end
  if task.stage=="home" then
    if menu() then start_next() end
    return
  end
  if task.stage=="back" then
    if menu() then task.stage="home";defer(1.2) end
    return
  end
  if task.stage=="starting" then
    if G.STAGE~=G.STAGES.RUN or not r or r==task.run then return end
    task.run,task.stage=r,"playing"
    if r.seeded or (task.stake and (r.stake~=task.stake or r.challenge or
        r.selected_back.effect.center.key~=task.target)) or (not task.stake and r.challenge~=task.target) then
      return finish("blocked","run")
    end
  end
  if task.run~=r or G.STAGE~=G.STAGES.RUN then return finish("blocked","run") end
  if r.won and G.OVERLAY_MENU and G.SETTINGS.paused then
    if task.stage~="victory" then
      task.stage="victory"
      G:save_settings()
      G.FILE_HANDLER.force=true
      task.checkpoint=love.timer.getTime()
      defer(1.3)
      return
    end
    -- Accelerated frames can reach the menu before the asynchronous save
    -- worker has flushed the win. Never advance based on the overlay alone.
    local now=love.timer.getTime()
    if now-task.checkpoint<.15 then task.changed=task.time;return end
    local ok,stored=pcall(get_compressed,task.slot.."/profile.jkr")
    local confirmed=false
    if ok and stored then
      if r.challenge then
        local completed=stored:match('%["completed"%]=(%b{})') or ""
        confirmed=completed:find('["'..task.target..'"]=true',1,true)
      else
        local decks=stored:match('%["deck_usage"%]=(%b{})') or ""
        local back=decks:match('%["'..task.target..'"%]=(%b{})') or ""
        local history=back:match('%["wins"%]=(%b{})') or ""
        local wins=G.PROFILES[task.slot].deck_usage[task.target].wins
        confirmed=wins[task.stake] and history:find("["..task.stake.."]="..wins[task.stake]..",",1,true)
      end
    end
    if not confirmed then
      if now-task.checkpoint>4 then return finish("failed","save") end
      task.changed=task.time
      defer(1)
      return
    end
    task.wins=task.wins+1
    G.FUNCS.exit_overlay_menu()
    G.FUNCS.go_to_menu()
    task.stage="back"
    defer(1)
    return
  end
  if s==S.GAME_OVER then return finish("blocked","lost") end
  if G.SETTINGS.paused or not G.STATE_COMPLETE or G.CONTROLLER.locked then return end
  -- An action can enqueue multiple animation events before STATE changes.
  -- Bind it to the actual object, never click twice on the same screen.
  if s==S.BLIND_SELECT and G.blind_select and G.blind_prompt_box and G.blind_select_opts and
      f.chosen~=G.blind_select and elapsed>1.2 and not G.CONTROLLER.locks.skip_blind then
    blind(r,f)
  elseif s==S.SELECTING_HAND and G.hand and #G.hand.cards>0 and G.HUD and
      not f.sent and elapsed>.45 and not G.play.cards[1] then
    play(r,f)
  elseif s==S.ROUND_EVAL and G.round_eval and not r.won and f.collected~=G.round_eval and
      r.current_round.dollars~=nil then
    -- Dollar animations can still be queued while the previous amount is
    -- non-nil. Cash Out is a separate UIBox attached to this round's panel.
    for _,box in ipairs(G.I.UIBOX) do
      if box.role.major==G.round_eval then
        local button=box:get_UIE_by_ID("cash_out_button")
        if button and button.config.button=="cash_out" then
          f.collected=G.round_eval
          G.FUNCS.cash_out(button)
          defer(.55)
          break
        end
      end
    end
  elseif s==S.SHOP and G.shop and G.shop_jokers and not G.load_shop_jokers and f.exited~=G.shop and
      G.SHOP_SIGN and #G.shop_jokers.cards>0 and not G.CONTROLLER.locks.toggle_shop and elapsed>2.2 then
    f.exited=G.shop
    G.FUNCS.toggle_shop()
    defer(.65)
  elseif G.booster_pack and f.booster~=G.booster_pack and G.pack_cards and #G.pack_cards.cards>0 and elapsed>1
      and (s==S.TAROT_PACK or s==S.PLANET_PACK or s==S.STANDARD_PACK or s==S.BUFFOON_PACK or s==S.SPECTRAL_PACK) then
    f.booster=G.booster_pack
    G.FUNCS.skip_booster()
    defer(.6)
  end
end

local function poll_auto(now)
  if not session or not G.P_CENTER_POOLS or not G.CHALLENGES or not G.PROFILES or not G.PROFILES[G.SETTINGS.profile] then return end
  if task.slot and task.slot~=G.SETTINGS.profile then
    if auto_playing then finish("blocked","profile") end
    task={ticket="",phase="idle",goals="",wins=0}
  end
  if now>=next_command then
    next_command=now+.1
    command_auto(now)
  end
  if now>=next_status then
    next_status=now+.5
    report()
  end
  if auto_playing and now-task.started>1200 then finish("blocked","timeout") end
end

local normal_update=love.update
function love.update(dt,...)
  local begin=love.timer.getTime()
  local ok,err=pcall(poll_auto,begin)
  if not ok then
    if auto_playing then finish("failed","error") end
    print("GameGod achievements",err)
  end
  if not auto_playing then return normal_update(dt,...) end
  for i=1,40 do
    local delta=.04
    normal_update(delta,...)
    local resumed,issue=pcall(step,delta)
    if not resumed then print("GameGod autoplay",issue);finish("failed","error") end
    if not auto_playing or love.timer.getTime()-begin>.022 then break end
  end
end

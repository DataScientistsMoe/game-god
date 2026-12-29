-- No game files needed. Run with Lua from the repository root.
local function balatro(build,count)
  GAMEGOD_OPTIONS={[build]=1,foil=1,blind=50,levels=10,hands=1,discards=1,free=1,shop=5,pack=1}
  Card={open=function(self) self.opening=true; G.GAME.pack_size=3; G.GAME.pack_choices=1 end}
  love={update=function() end}
  G={SETTINGS={profile=1},PROFILES={{}},STAGE=1,STAGES={RUN=1},STATE=1,STATES={SELECTING_HAND=1,SHOP=2},STATE_COMPLETE=true,HUD={},hand={},
     jokers={cards={},config={card_limit=5},emplace=function(self,c)table.insert(self.cards,c) end},
     GAME={round=1,blind={chips=301},hands={pair={level=1}},current_round={hands_left=1,discards_left=0},round_resets={hands=4,discards=3}}}
  function create_card(_,area,a,b,c,d,key)
    return {config={center={key=key}},add_to_deck=function()end,set_edition=function(self,t)self.edition=t end}
  end
  function ease_hands_played(n)local r=G.GAME.current_round;r.hands_left=r.hands_left+n end
  function ease_discard(n)local r=G.GAME.current_round;r.discards_left=r.discards_left+n end
  function number_format(n)return tostring(n) end
  function level_up_hand(_,k,instant,n)local h=G.GAME.hands[k];h.level=h.level+n end
  dofile('Workshop/Balatro.lua')
  for i=1,3 do love.update(0.016) end
  assert(#G.jokers.cards==count and G.jokers.cards[1].edition.polychrome)
  assert(G.GAME.hands.pair.level==10 and G.GAME.blind.chips==150)
  assert(G.GAME.current_round.hands_left==4 and G.GAME.current_round.discards_left==3)
  GAMEGOD_OPTIONS.collection=1
  G.P_CENTERS={good={},demo={demo=true}}
  G.P_BLINDS,G.P_TAGS,G.FILE_HANDLER={},{},{}
  function set_profile_progress()end
  function set_discover_tallies()end
  function G:save_progress()end
  love.update(0.016)
  assert(not G.PROFILES[1].all_unlocked and not G.P_CENTERS.good.unlocked)
  G.PROFILES[2]={}
  G.SETTINGS.profile=2
  love.update(0.016)
  assert(not G.PROFILES[2].all_unlocked)
  G.STATE=2
  G.shop,G.shop_jokers,G.GAME.shop={},{},{joker_max=2}
  function change_shop_size(n) G.GAME.shop.joker_max=G.GAME.shop.joker_max+n end
  function ease_dollars(n) G.GAME.dollars=G.GAME.dollars+n end
  GAMEGOD_OPTIONS.money=100
  G.GAME.dollars=12
  love.update(0.016)
  love.update(0.016)
  assert(G.GAME.shop.joker_max==5 and G.GAME.dollars==100)
  Card.open({})
  assert(G.GAME.pack_choices==3)
  assert(G.GAME.current_round.reroll_cost==0)
end
balatro('kings',3)
balatro('twos',4)
balatro('flush',3)
local n,powers=0,0
local slot={levels={{[1]=4}},heroes={status={hero_lumenir={skills={ultimate=1}},hero_dragon_gem={skills={}}}},
 towers={status={arborean_emissary={},ghost={},arcane_wizard={},ray={},ballista={}}}}
local store={level_init_finished=true,lives=20,player_gold=100,entities={
 {health={hp=50,hp_max=100},soldier=true},
 {health={hp=50,hp_max=100},enemy=true},
 {health={hp=50,hp_max=100},enemy=true,template_name='boss_test'}}}
package.loaded.storage={load_slot=function(self,id)assert(id==2);return slot end,save_slot=function(self,t,id)assert(id==2 and t==slot);n=n+1 end}
package.loaded.game_settings={main_campaign_levels=16,hero_xp_thresholds={20,100},max_hero_ultimate_level=4}
package.loaded.game={store=store}
package.loaded['hump.signal']={emit=function(name)assert(name=='debug-ready-user-powers');powers=powers+1 end}
GAMEGOD_OPTIONS={slot=2,wall=1,heroes=1,campaign=1,trials=1,gold=500,hearts=1,heal=1,one=1,powers=1}
love={update=function()end,filesystem={exists=function(file)return file=='slot_2.lua' end}}
dofile('Workshop/Alliance.lua')
love.update(0.2)
store.lives=10
love.update(0.2)
assert(n==1 and slot.levels[16][3]==1 and slot.levels[1][1]==4)
assert(#slot.heroes.team==2 and #slot.towers.selected==5 and slot.heroes.status.hero_lumenir.skills.ultimate==4)
assert(store.lives==20 and store.player_gold==500 and powers==2)
assert(store.entities[1].health.hp==100 and store.entities[2].health.hp==1 and store.entities[3].health.hp==50)
print('Strategy Lua checks passed')

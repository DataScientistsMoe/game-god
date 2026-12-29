-- Run from the repository root. All game data and IPC files stay in memory.
local now, files, meta = 0, {}, ""
local session, ticket = string.rep("a",32), string.rep("b",32)
local env = { GG_WORKSHOP="test", GAMEGOD_BALATRO_SESSION=session,
  GAMEGOD_BALATRO_REQUEST=ticket.."|1|jokers" }
os.getenv = function(name) return env[name] end
io.open = function(path,mode)
  if mode == "r" and not files[path] then return end
  return {write=function(_,data) files[path]=data end,
          read=function() return files[path] end, close=function() end}
end
os.rename = function(src,dst) files[dst]=files[src]; return true end
local function tick(time)
  now=time
  love.update(0.001)
end
local cards = {{key="j_b",order=2},{key="j_a",order=1},{key="j_c",order=3},
  {key="j_owned",order=4,discovered=true,unlocked=true},{key="j_demo",order=5,demo=true}}
GAMEGOD_OPTIONS={}
love={update=function() end,timer={getTime=function() return now end}}
Card={open=function(self) self.opening=true end}
G={SETTINGS={profile=1},P_CENTER_POOLS={Joker=cards},P_LOCKED={cards[1],cards[2],cards[3]},
   GAME={pack_size=3},STAGE=0,STAGES={RUN=1},FILE_HANDLER={},save_progress=function() end}
function set_discover_tallies() end
function set_profile_progress() end
function get_compressed() return meta end
dofile("Workshop/Balatro.lua")
tick(0)
tick(0.004)
assert(not cards[2].discovered)
tick(0.005)
assert(cards[2].unlocked and not cards[1].discovered and #G.P_LOCKED==2)
tick(0.010)
assert(cards[1].unlocked and not cards[3].discovered and #G.P_LOCKED==1)
tick(0.015)
assert(cards[3].unlocked and #G.P_LOCKED==0 and not cards[5].discovered)
tick(0.020)
assert(files["test/collection-state"]:find("|working|3|3||",1,true))
local flags = '{["j_a"]=true,["j_b"]=true,["j_c"]=true}'
meta = 'return {["discovered"]='..flags..',["unlocked"]='..flags..'}'
tick(0.080)
assert(files["test/collection-state"]:find("|done|3|3||",1,true))
local function command(id,contents)
  return session.."|"..(os.time()+5).."|"..string.rep(id,32).."|1|"..contents
end
files["test/collection-request"]=command("c","jokers")
files["test/loadout-request"]=command("d","pack=1")
tick(0.110)
assert(files["test/collection-state"]:find("|done|0|0||"..string.rep("d",32),1,true))
Card.open({})
assert(G.GAME.pack_choices==3)
cards[6]={key="j_other",order=6}
files["test/collection-request"]=command("e","jokers")
tick(0.220)
G.SETTINGS.profile=2
tick(0.230)
assert(not cards[6].discovered and files["test/collection-state"]:find("|stale|",1,true))

-- Commands edit the full deck, including cards outside the hand. They may
-- neither trim the deck automatically nor deal the same Joker twice.
G.SETTINGS.profile=1
G.STAGE,G.STAGES.RUN,G.STATE,G.STATES,G.STATE_COMPLETE,G.HUD=1,1,1,{SELECTING_HAND=1},true,{}
G.P_CENTERS={m_glass={config={extra=4}},m_wild={}}
G.GAME.banned_keys={}
G.jokers={cards={},config={card_limit=5},emplace=function(self,c)table.insert(self.cards,c) end}
function create_card(_,area,a,b,c,d,key)
  return {config={center={key=key}},add_to_deck=function()end}
end
function save_run() end
G.hand={cards={},parse_highlighted=function()end}
G.deck,G.discard,G.playing_cards={},{},{}
for i=1,52 do
  local c={ability={},change_suit=function(self,suit)self.suit=suit end,
    set_ability=function(self,ability)self.center=ability end}
  table.insert(G.playing_cards,c)
  if i<=8 then table.insert(G.hand.cards,c) end
end
tick(1)
local rev=assert(files["test/collection-state"]:match("|(%d+)|8|52|"))
local function special(id,key,time)
  files["test/collection-request"]=command(id,"special|"..key.."|"..rev)
  tick(time)
end
special("a","hearts",1.2)
special("b","hearts",1.4)
assert(#G.playing_cards==52 and #G.jokers.cards==4)
for _,c in ipairs(G.playing_cards) do
  assert(c.suit=="Hearts" and c.center==G.P_CENTERS.m_glass and c.ability.extra==4)
end
special("c","rainbow",1.6)
assert(#G.jokers.cards==8)
for _,c in ipairs(G.playing_cards) do assert(c.center==G.P_CENTERS.m_wild) end
G.hand.cards[1].highlighted=true
special("d","hearts",1.8)
assert(files["test/collection-state"]:find("|stale|",1,true))
assert(G.playing_cards[1].center==G.P_CENTERS.m_wild)

-- Different decks start at different native stakes. Access only affects the picker.
G.PROFILES={{},{}}
G.sticker_map={[8]="Gold"}
G.P_CENTER_POOLS.Back={{key="b_red",order=1},{key="b_blue",order=2},
  {key="b_yellow",order=3},{key="b_challenge",order=4,omit=true}}
function get_deck_win_stake(key)
  return ({b_red=2,b_blue=0,b_yellow=7})[key] or 0
end
local function picker(key) return math.min(8,get_deck_win_stake(key)+1) end
G.UIDEF={stake_option=picker,viewed_stake_option=picker}
G.FUNCS={change_viewed_back=picker}
G.SETTINGS.profile=1
files["test/collection-request"]=command("e","stakesnext")
tick(2)
tick(2.006)
local levels=G.PROFILES[1].gg_stakes
assert(levels.b_blue==2 and not levels.b_red)
tick(2.011)
assert(levels.b_red==4 and not levels.b_yellow and not levels.b_challenge)
meta='return {["gg_stakes"]={["b_red"]=4,["b_blue"]=2}}'
tick(2.03)
assert(files["test/collection-state"]:find("|done|2|2||",1,true))
assert(G.UIDEF.stake_option("b_red")==4 and get_deck_win_stake("b_red")==2)
files["test/collection-request"]=command("f","stakes")
tick(2.2)
tick(2.24)
tick(2.28)
meta='return {["gg_stakes"]={["b_red"]=8,["b_blue"]=8}}'
tick(2.30)
assert(files["test/collection-state"]:find("|done|10|10||",1,true))
assert(G.UIDEF.viewed_stake_option("b_blue")==8 and G.FUNCS.change_viewed_back("b_red")==8)
assert(not G.PROFILES[1].all_unlocked and not G.PROFILES[1].deck_usage)
G.SETTINGS.profile=2
assert(G.UIDEF.stake_option("b_red")==3 and not G.PROFILES[2].gg_stakes)

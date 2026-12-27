-- Run with Lua from the repo root. No game code or save files required.
GAMEGOD_OPTIONS={refund=1,heal=1,health=1,damage=3,storm=1,MetaPoints=100,gold=200,mirror=1,weapons=1,aspects=1}
GameState={Resources={},Flags={},MetaUpgradesUnlocked={},MetaUpgrades={}}
CurrentRun={Hero={Health=20,MaxHealth=100,Traits={{Slot="Melee"}}},Money=12}
WeaponSets={HeroMeleeWeapons={"Test"}}
WeaponUpgradeData={Test={{MaxUpgradeLevel=5}}}
MetaUpgradeLockOrder={LockedSetCosts={1}}
MetaUpgradeOrder={{"First","Second"}}
MetaUpgradeData={First={CostTable={1,2}},Second={CostTable={1}}}
TraitData={ArtemisSecondaryTrait={},AthenaRushTrait={},ZeusWeaponTrait={}}
function StartRoom() return 1 end
function Heal(t) t.Health=t.MaxHealth end
function DamageHero() return true end
function DamageEnemy(t,e) return e.DamageAmount end
function AddResource(k,n) GameState.Resources[k]=n end
function SpendMoney(n) CurrentRun.Money=CurrentRun.Money-n end
function AddMoney(n) CurrentRun.Money=CurrentRun.Money+n end
function HeroHasTrait() return false end
function AddTraitToHero(t)
  assert(t.TraitName~="ZeusWeaponTrait")
  table.insert(CurrentRun.Hero.Traits,{Slot=t.TraitName=="AthenaRushTrait" and "Rush" or "Secondary"})
end
dofile("Workshop/Hades.lua")
assert(StartRoom(CurrentRun,{})==1)
assert(CurrentRun.Hero.Health==100)
assert(GameState.Resources.MetaPoints==100 and CurrentRun.Money==200)
assert(GameState.WeaponUnlocks.Test[1]==5 and GameState.MetaUpgrades.First==2 and GameState.MetaUpgrades.Second==1)
GameState.Resources.MetaPoints=20
SpendMoney(100)
assert(CurrentRun.Money==200)
CurrentRun.Money=0
StartRoom(CurrentRun,{})
assert(#CurrentRun.Hero.Traits==3 and GameState.Resources.MetaPoints==20 and CurrentRun.Money==200)
assert(not DamageHero(CurrentRun.Hero,{DamageAmount=3}))
assert(DamageHero({},{DamageAmount=3}))
assert(DamageEnemy({},{DamageAmount=3,AttackerTable=CurrentRun.Hero})==9)
assert(DamageEnemy({},{DamageAmount=3,AttackerTable={}})==3)
print("Hades checks passed")

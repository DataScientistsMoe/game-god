-- GameGod injects a local numeric settings table into this block in the launch copy.
do
  local settings = GAMEGOD_OPTIONS
  local start, incoming, outgoing = StartRoom, DamageHero, DamageEnemy
  local initialized = false
  local function progress()
    if settings.weapons then
      GameState.WeaponsUnlocked = GameState.WeaponsUnlocked or {}
      for _,name in ipairs(WeaponSets.HeroMeleeWeapons) do
        GameState.WeaponsUnlocked[name] = true
        if settings.aspects and WeaponUpgradeData[name] then
          GameState.Flags.AspectsUnlocked = true
          GameState.WeaponUnlocks = GameState.WeaponUnlocks or {}
          local ranks = GameState.WeaponUnlocks[name] or {}
          GameState.WeaponUnlocks[name] = ranks
          for i,aspect in ipairs(WeaponUpgradeData[name]) do
            ranks[i] = math.max(ranks[i] or 0, aspect.MaxUpgradeLevel or #(aspect.Costs or {}))
          end
        end
      end
    end
    if settings.mirror then
      GameState.MetaUpgradeStagesUnlocked = #MetaUpgradeLockOrder.LockedSetCosts
      GameState.Flags.SwapMetaupgradesEnabled = true
      for _,pair in ipairs(MetaUpgradeOrder) do
        for _,name in ipairs(pair) do
          local data = MetaUpgradeData[name]
          if data and data.CostTable then
            GameState.MetaUpgradesUnlocked[name] = true
            GameState.MetaUpgrades[name] = math.max(GameState.MetaUpgrades[name] or 0, #data.CostTable)
          end
        end
      end
    end
    for _,key in ipairs({"MetaPoints","LockKeys","Gems","GiftPoints","SuperGiftPoints","SuperLockKeys","SuperGems"}) do
      local gap = (settings[key] or 0) - (GameState.Resources[key] or 0)
      if gap > 0 then AddResource(key,gap,"GameGod",{SkipOverheadText=true, NoLifetimeEffect=true}) end
    end
  end

  local function provision()
    if initialized or not GameState or not GameState.Resources then return end
    initialized = true
    progress()
  end
  local setupHouse = SetupDeathArea
  if setupHouse then
    function SetupDeathArea(run)
      provision()
      return setupHouse(run)
    end
  end
  local function prepare(run)
    if not run or not run.Hero or run.Hero.IsDead or not GameState then return end
    provision()
    if settings.heal and run.Hero.Health and run.Hero.MaxHealth and run.Hero.Health < run.Hero.MaxHealth then
      Heal(run.Hero,{HealFraction=1,Source="GameGod"})
    end
    if settings.gold and run.Money and run.Money < settings.gold then
      AddMoney(settings.gold-run.Money,"GameGod")
    end
    if not (settings.storm or settings.hunt) then return end
    local build = settings.storm and {Melee="ZeusWeaponTrait", Secondary="ArtemisSecondaryTrait", Rush="AthenaRushTrait"}
      or {Melee="ArtemisWeaponTrait", Secondary="AphroditeSecondaryTrait", Rush="PoseidonRushTrait"}
    for _,trait in pairs(run.Hero.Traits or {}) do
      if trait.Slot then build[trait.Slot] = nil end
    end
    for _,name in pairs(build) do
      if TraitData[name] and not HeroHasTrait(name) then AddTraitToHero({TraitName=name,Rarity="Epic"}) end
    end
  end
  function StartRoom(run,room)
    prepare(run)
    return start(run,room)
  end
  local spend = SpendMoney
  if settings.refund and spend then
    function SpendMoney(amount,source)
      local before = CurrentRun.Money
      local result = spend(amount,source)
      if before and CurrentRun.Money < before then AddMoney(before-CurrentRun.Money,"GameGod") end
      return result
    end
  end
  function DamageHero(target,event)
    if settings.health and CurrentRun and target==CurrentRun.Hero and event and (event.DamageAmount or 0)>0 then return end
    return incoming(target,event)
  end
  function DamageEnemy(target,event)
    if CurrentRun and event and event.AttackerTable==CurrentRun.Hero and (event.DamageAmount or 0)>0 then
      event.DamageAmount = event.DamageAmount * (settings.damage or 1)
      if settings.kill then event.DamageAmount = math.max(event.DamageAmount,target.Health or 0) end
    end
    return outgoing(target,event)
  end
end

using System;
using System.Collections.Generic;
using System.Linq;
using StardewValley;
using SObject = StardewValley.Object;

namespace GameGod.Farm;

internal sealed partial class FarmMod
{
    internal sealed record Product(string Id, string Name, string Category, string Source,
        string Description, string[] Seasons, int MaxStack, bool Quality);
    internal sealed record Slot(int Index, string Id, string Name, int Quality, int Count, int Room);
    internal sealed record Order(string Id, int Quality, int Count, string Mode);

    private Product[]? products;
    private Dictionary<string, Product> byId = new();
    private readonly Dictionary<string, string> toolNames = new();

    // Resolve vanilla localisation keys without changing the player's language.
    private static string Localize(Dictionary<string, string> strings, string? token, string fallback)
    {
        if (token != null && token.StartsWith("[LocalizedText ") && token.EndsWith(']') &&
            strings.TryGetValue(token[(token.LastIndexOf(':') + 1)..^1], out var text))
            return text;
        return fallback;
    }

    private static (string Category, string Source, bool Quality)? Classify(string id, int category, string type)
    {
        // Deliberately exclude quest objects, uninitialised flavoured products, currency,
        // world debris, hidden unlocks and combined equipment with extra state.
        if (type is "Quest" or "Litter" or "asdf" or "interactive" ||
            id is "889" or "890" or "898" or "899" or "900" or "901" or "902" or
                "SpecificBait" or "SmokedFish" or "DriedFruit" or "DriedMushrooms" or
                "342" or "344" or "348" or "350" or "447" or "812" or "326" or "528" or "801" or "880")
            return null;
        if (type == "Ring") return ("装备", "戒指", false);
        if (type == "Arch") return ("古物", "考古", id == "107");
        if (id is "93" or "94" or "261" or "297" or "681" or "688" or "689" or "690" or "886" or
            "879" or "926" or "TentKit" or "BlueGrassStarter" or "TreasureTotem")
            return ("用品", "制作", false);
        if (id is "349" or "351" or "395" or "403" or "874") return ("食物", "补给", false);
        if (id is "245" or "246" or "247" or "419" or "423") return ("材料", "食材", false);
        if (id is "535" or "536" or "537" or "749" or "275") return ("矿物", "晶球", false);
        if (id == "710") return ("钓具", "蟹笼", false);
        if (id == "178") return ("材料", "饲料", false);
        if (id == "92") return ("材料", "伐木", false);
        if (id == "417") return ("作物", "耕种", true);
        if (id == "430") return ("畜产", "畜牧", true);
        return category switch
        {
            SObject.SeedsCategory => ("种子", type == "Seeds" ? "作物种子" : "树种与树苗", false),
            SObject.VegetableCategory or SObject.FruitsCategory or SObject.flowersCategory => ("作物", "果蔬花卉", true),
            SObject.GreensCategory => ("采集", "野外采集", true),
            SObject.FishCategory => ("鱼类", "垂钓", true),
            SObject.GemCategory or SObject.mineralsCategory => ("矿物", "采矿", false),
            SObject.CookingCategory => ("食物", "烹饪", false),
            SObject.EggCategory or SObject.MilkCategory or (-18) => ("畜产", "畜牧", true),
            SObject.artisanGoodsCategory => ("加工品", "加工", id is "303" or "306" or "346" or "424" or "426" or "459"),
            SObject.syrupCategory => ("加工品", "树液采集", false),
            SObject.sellAtFishShopCategory => ("采集", "水产", id != "814"),
            SObject.fertilizerCategory => ("肥料", "农业用品", false),
            SObject.baitCategory => ("钓具", "鱼饵", false),
            SObject.tackleCategory => ("钓具", "浮漂", false),
            SObject.monsterLootCategory => ("材料", "战利品", false),
            SObject.CraftingCategory or SObject.furnitureCategory => ("用品", "制作", false),
            -15 => ("材料", "矿石与冶炼", false),
            -16 => ("材料", "基础资源", false),
            _ => null
        };
    }

    private Product[] Catalog()
    {
        if (products != null) return products;
        const LocalizedContentManager.LanguageCode zh = LocalizedContentManager.LanguageCode.zh;
        var strings = Game1.content.Load<Dictionary<string, string>>("Strings/Objects", zh);
        var toolText = Game1.content.Load<Dictionary<string, string>>("Strings/Tools", zh);
        var weaponText = Game1.content.Load<Dictionary<string, string>>("Strings/Weapons", zh);
        var boots = Game1.content.Load<Dictionary<string, string>>("Data/Boots", zh);
        var fish = DataLoader.Fish(Game1.content);
        var list = new List<Product>();
        var seasons = new Dictionary<string, string[]>();
        foreach (var (seed, crop) in Game1.cropData)
        {
            var months = crop.Seasons.Select(s => s.ToString().ToLowerInvariant()).ToArray();
            seasons[seed] = months;
            if (seed is not ("495" or "496" or "497" or "498"))
                seasons.TryAdd(crop.HarvestItemId, months);
        }

        foreach (var (id, data) in Game1.objectData)
        {
            if (!data.CanBeTrashed || Classify(id, data.Category, data.Type) is not { } group) continue;
            string key = "(O)" + id;
            var parsed = ItemRegistry.GetData(key);
            if (parsed == null) continue;
            // The full object constructor consumes Game1.random to choose its appearance.
            // Use the game's pure stack-size rule on an unplaced, metadata-only object.
            int limit = data.Type == "Ring" ? 1 :
                new SObject { ItemId = id, Category = data.Category }.maximumStackSize();
            var name = Localize(strings, data.DisplayName, parsed.DisplayName);
            name += id switch
            {
                "174" or "176" => "（白）",
                "180" or "182" => "（棕）",
                "126" or "127" => $"（#{id}）",
                _ => ""
            };
            var summary = Localize(strings, data.Description, "");
            var months = seasons.GetValueOrDefault(id, Array.Empty<string>());
            if (data.Category == SObject.FishCategory && fish.TryGetValue(id, out var entry))
            {
                var parts = entry.Split('/');
                if (parts.Length > 1 && parts[1] == "trap") group = ("鱼类", "蟹笼", false);
                else if (parts.Length > 6)
                    months = parts[6].Split(' ').Where(s => s is "spring" or "summer" or "fall" or "winter").ToArray();
            }
            list.Add(new Product(key, name, group.Category, group.Source, summary, months,
                limit, group.Quality));
        }

        foreach (var (id, tool) in Game1.toolData)
        {
            string key = "(T)" + id;
            toolNames[key] = Localize(toolText, tool.DisplayName, tool.Name);
            if (id is "BambooPole" or "TrainingRod" or "FiberglassRod" or "IridiumRod")
                list.Add(new Product(key, toolNames[key], "钓具", "鱼竿",
                    Localize(toolText, tool.Description, "") + " 新增一根，不更换或升级旧竿。", Array.Empty<string>(), 1, false));
        }
        foreach (var (id, weapon) in Game1.weaponData)
        {
            toolNames["(W)" + id] = Localize(weaponText, weapon.DisplayName, weapon.Name);
            if (!int.TryParse(id, out var index) || index is 25 or 30 or 34 or (>= 35 and <= 42) or 47 or 53 or 66) continue;
            list.Add(new Product("(W)" + id, toolNames["(W)" + id], "装备", "武器",
                Localize(weaponText, weapon.Description, ""), Array.Empty<string>(), 1, false));
        }
        foreach (var (id, entry) in boots)
        {
            var fields = entry.Split('/');
            if (fields.Length < 7) continue;
            list.Add(new Product("(B)" + id, fields[6], "装备", "鞋靴",
                $"{fields[1]} 防御 +{fields[3]}，免疫 +{fields[4]}。", Array.Empty<string>(), 1, false));
        }

        byId = list.ToDictionary(p => p.Id);
        return products = list.ToArray();
    }

    private Slot[] Backpack()
    {
        Catalog();
        var player = Game1.player;
        var slots = new List<Slot>();
        for (int i = 0; i < player.MaxItems && i < player.Items.Count; i++)
        {
            var item = player.Items[i];
            if (item == null) continue;
            var key = item.QualifiedItemId;
            var name = toolNames.GetValueOrDefault(key, item.DisplayName);
            int room = 0;
            if (byId.TryGetValue(key, out var product))
            {
                name = product.Name;
                if (product.MaxStack > 1 && item.Stack < product.MaxStack &&
                    !item.specialItem && !item.isRecipe.Value && !item.modData.Any() &&
                    item is SObject obj && !obj.questItem.Value && Game1.objectData.TryGetValue(item.ItemId, out var data))
                {
                    // A plain, unflavoured item of the same ID and quality. The native
                    // comparison also checks type, colour, internal name and order data.
                    var source = new SObject
                    {
                        ItemId = item.ItemId, Name = data.Name, Category = data.Category, Quality = item.Quality
                    };
                    // Even the parameterless Torch constructor randomises appearance.
                    bool compatible = item.ItemId is "93" or "94"
                        ? item.GetType() == typeof(Torch) && obj.orderData.Value == source.orderData.Value && item.Name == data.Name
                        : item.canStackWith(source);
                    if (compatible)
                        room = Math.Max(0, Math.Min(product.MaxStack, item.maximumStackSize()) - item.Stack);
                }
            }
            slots.Add(new Slot(i, key, name, item.Quality, item.Stack, room));
        }
        return slots.ToArray();
    }

    // Validate every order against a single live snapshot before touching any slot.
    // A slot can only be used by one line because item ID + quality must be unique.
    private Action Plan(Order[] orders)
    {
        Require(orders is { Length: <= 36 }, "每次最多处理 36 项物品。");
        var player = Game1.player;
        var bag = player.Items;
        int capacity = player.MaxItems;
        Require(bag.Count >= capacity, "背包尚未就绪，请回到农场再刷新。");
        var before = Backpack();
        var occupied = before.Select(s => s.Index).ToHashSet();
        var free = new Queue<int>(Enumerable.Range(0, capacity).Where(i => !occupied.Contains(i)));
        var seen = new HashSet<(string, int)>();
        var edits = new List<(int Index, Item? Original, Order Order, int Total)>();
        foreach (var order in orders)
        {
            if (order == null || string.IsNullOrEmpty(order.Id) || !byId.TryGetValue(order.Id, out var product))
                throw new InvalidOperationException("物品不在当前可用清单内，请刷新。");
            Require(order.Count is >= 1 and <= 9999 && order.Mode is "add" or "target", $"{product.Name} 的模式或数量无效。");
            Require(order.Quality == 0 || (product.Quality && order.Quality is 1 or 2 or 4), $"{product.Name} 不支持这个品质。");
            Require(seen.Add((order.Id, order.Quality)), $"{product.Name} 同品质重复选择。");
            var matches = before.Where(s => s.Id == order.Id && s.Quality == order.Quality).ToArray();
            int remaining = order.Count - (order.Mode == "target" ? matches.Sum(s => s.Count) : 0);
            foreach (var slot in matches)
            {
                if (remaining <= 0) break;
                int added = Math.Min(remaining, slot.Room);
                if (added <= 0) continue;
                var original = bag[slot.Index];
                edits.Add((slot.Index, original, order, slot.Count + added));
                remaining -= added;
            }
            while (remaining > 0)
            {
                Require(free.Count > 0, $"{product.Name} 无空位，整理背包后再试。");
                int count = Math.Min(product.MaxStack, remaining);
                edits.Add((free.Dequeue(), null, order, count));
                remaining -= count;
            }
        }

        return () =>
        {
            Require(ReferenceEquals(player, Game1.player) && capacity == player.MaxItems &&
                before.SequenceEqual(Backpack()), "玩家或背包已变化，请刷新。");
            // Only invoke real item constructors once all lines fit. Stage even
            // the last item before changing the first stack.
            var prepared = edits.Select(edit =>
            {
                Require(ReferenceEquals(bag[edit.Index], edit.Original), "背包格已变化，请刷新。");
                if (edit.Original != null) return edit.Original;
                var order = edit.Order;
                var value = ItemRegistry.Create(order.Id, edit.Total, order.Quality, true);
                if (value == null || value.QualifiedItemId != order.Id || value.Quality != order.Quality ||
                    value.Stack != edit.Total || value.maximumStackSize() < edit.Total)
                    throw new InvalidOperationException($"{byId[order.Id].Name} 创建校验失败。");
                return value;
            }).ToArray();
            for (int i = 0; i < edits.Count; i++)
            {
                var edit = edits[i];
                if (edit.Original == null) bag[edit.Index] = prepared[i];
                else edit.Original.Stack = edit.Total;
                Require(ReferenceEquals(bag[edit.Index], prepared[i]) && bag[edit.Index].Stack == edit.Total,
                    $"背包第 {edit.Index + 1} 格读回失败。");
            }
        };
    }
}

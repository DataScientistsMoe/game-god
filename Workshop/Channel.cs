using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;

// One game-thread consumer. Only the server creates requests, using atomic rename.
// Switching player/world/tower invalidates pending requests and continuous effects.
internal abstract class Channel
{
    protected class Settings : Dictionary<string,int>
    {
        public int Get(string key) => TryGetValue(key,out var n) ? n : 0;
        public bool Has(string key) => Get(key)>0;
    }

    readonly string root = Environment.GetEnvironmentVariable("GG_WORKSHOP");
    protected Settings active = new Settings();
    object owner;
    int world;
    string key = "", receipt = "", result = "";
    DateTime next;
    protected abstract string Stats();
    protected abstract void Apply(Settings values);
    protected virtual void Reset() {}
    protected abstract string[] Actions {get;}

    protected bool Pump(object player, int location = 0)
    {
        if (String.IsNullOrEmpty(root)) return false;
        if (!ReferenceEquals(player,owner) || location!=world || key=="") {
            owner = player;
            world = location;
            key = Guid.NewGuid().ToString("N");
            active.Clear();
            receipt = result = "";
            next = DateTime.MinValue;
            Reset();
        }
        if (DateTime.UtcNow < next) return false;
        next = DateTime.UtcNow.AddMilliseconds(350);
        string path = Path.Combine(root,"request");
        if (File.Exists(path)) {
            var lines = File.ReadAllLines(path);
            File.Delete(path);
            if (lines.Length>=3 && lines[0]==key && lines[1]!=receipt) {
                receipt = lines[1];
                result = "stale";
                if (owner!=null && long.TryParse(lines[2],out long expiry) &&
                    DateTime.UtcNow.Ticks/10000 - 62135596800000L < expiry) {
                    try {
                        var values = new Settings();
                        foreach (var line in lines.Skip(3)) {
                            var pair = line.Split('=');
                            if(pair.Length!=2 || !int.TryParse(pair[1],out int n) || n<=0 || n>99999999)
                                throw new ArgumentException();
                            values.Add(pair[0],n);
                        }
                        Apply(values);
                        foreach(string id in Actions) values.Remove(id);
                        active = values;
                        result = "ok";
                    } catch (InvalidOperationException ex) {
                        result = new[]{"space","journey","item","loading"}.Contains(ex.Message) ? ex.Message : "failed";
                    } catch(Exception ex) { Console.Error.WriteLine(ex); result = "failed"; }
                }
            }
        }
        string state = Path.Combine(root,"state");
        var payload = key+"\n"+(owner!=null?"1":"0")+"\n"+receipt+"\n"+result+"\n"+
            String.Join(",",active.Select(x=>x.Key+"="+x.Value).ToArray())+"\n"+(owner!=null?Stats():"");
        File.WriteAllText(state+".tmp",payload);
        if (File.Exists(state)) File.Replace(state+".tmp",state,null);
        else File.Move(state+".tmp",state);
        return true;
    }
}

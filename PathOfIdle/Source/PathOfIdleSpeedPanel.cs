using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using Il2CppInterop.Runtime;
using MelonLoader;
using UnityEngine;
using UnityEngine.Events;

[assembly: MelonInfo(typeof(PathOfIdleMac.SpeedPanel), "Path of Idle Speed Panel", "1.1.0", "Local")]

namespace PathOfIdleMac;

public sealed class SpeedPanel : MelonMod
{
    private readonly Stopwatch clock = Stopwatch.StartNew();
    private UnityAction? beforeRender;
    private string? controlDirectory;
    private string lastRequest = "";
    private long nextCheck;
    private long nextHeartbeat;
    private bool callbackLogged;
    private bool readErrorLogged;

    public override void OnInitializeMelon()
    {
        var home = Environment.GetEnvironmentVariable("PATH_OF_IDLE_MOD_HOME") ?? Environment.CurrentDirectory;
        controlDirectory = Path.Combine(home, "Control");
        Directory.CreateDirectory(controlDirectory);
        lastRequest = ReadRequest()?.Split(' ')[0] ?? "";

        try
        {
            beforeRender = DelegateSupport.ConvertDelegate<UnityAction>((Action)OnFrame);
            Application.add_onBeforeRender(beforeRender);
        }
        catch (Exception error)
        {
            LoggerInstance.Warning($"Render callback unavailable: {error.Message}");
        }

        LoggerInstance.Msg("Path of Idle Speed Panel 1.1 ready for desktop controls.");
    }

    public override void OnUpdate() => OnFrame();

    public override void OnDeinitializeMelon()
    {
        if (beforeRender != null)
            Application.remove_onBeforeRender(beforeRender);
    }

    private void OnFrame()
    {
        var now = clock.ElapsedMilliseconds;
        if (controlDirectory == null || now < nextCheck)
            return;
        nextCheck = now + 150;

        if (!callbackLogged)
        {
            callbackLogged = true;
            LoggerInstance.Msg("Main-thread speed control callback is active.");
        }

        try
        {
            var request = ReadRequest()?.Split(' ');
            var changed = false;
            if (request is { Length: 2 } && request[0] != lastRequest && Guid.TryParse(request[0], out _))
            {
                lastRequest = request[0];
                if (request[1] is "1" or "2" or "4")
                {
                    var previous = Time.timeScale;
                    Time.timeScale = float.Parse(request[1], CultureInfo.InvariantCulture);
                    LoggerInstance.Msg($"Unity time scale: {previous:0.##}x -> {Time.timeScale:0.##}x.");
                    changed = true;
                }
            }

            if (changed || now >= nextHeartbeat)
            {
                nextHeartbeat = now + 1000;
                var statePath = Path.Combine(controlDirectory, "state.txt");
                var contents = $"{lastRequest}\n{Time.timeScale.ToString(CultureInfo.InvariantCulture)}\n";
                File.WriteAllText(statePath + ".tmp", contents);
                File.Move(statePath + ".tmp", statePath, overwrite: true);
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException)
        {
            if (!readErrorLogged)
            {
                readErrorLogged = true;
                LoggerInstance.Warning($"Cannot exchange speed commands with the desktop panel: {error.Message}");
            }
        }
    }

    private string? ReadRequest()
    {
        var path = Path.Combine(controlDirectory!, "request.txt");
        return File.Exists(path) ? File.ReadAllText(path).Trim() : null;
    }
}

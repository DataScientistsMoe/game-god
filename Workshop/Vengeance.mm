// Local arm64 adapter for Steam build 22944017 only. Use KR4's own scheduler
// controller on the main thread, without changing the game's frame interval.
#import <Cocoa/Cocoa.h>
#include <cstdlib>
#include <cstring>

class KRDebugTimeWarp final {
    // Opaque storage for the native controller. Its fields are never accessed.
    alignas(16) unsigned char storage[512];
public:
    KRDebugTimeWarp();
    ~KRDebugTimeWarp();
    void reset();
    void fastForwardByOne();
    void updateSchedulerTimeScale();
};

__attribute__((constructor)) static void gameGodVengeanceClock() {
    const char *factor = getenv("GAMEGOD_KR4_SPEED");
    if (!factor || factor[0] < '2' || factor[0] > '3' || factor[1]) return;
    const int speed = factor[0] - '0';
    dispatch_async(dispatch_get_main_queue(), ^{
        if (![NSBundle.mainBundle.bundleIdentifier isEqualToString:@"com.ironhidegames.vengance.mac.steam"]) return;
        [NSTimer scheduledTimerWithTimeInterval:1.0 repeats:YES block:^(NSTimer *) {
            NSWindow *window = NSApp.mainWindow;
            if (!window || window.frame.size.width < 700) return; // resolution picker
            static KRDebugTimeWarp *clock = nullptr;
            if (!clock) {
                clock = new KRDebugTimeWarp();
                clock->reset();
                for (int step=1; step<speed; ++step) clock->fastForwardByOne();
            }
            clock->updateSchedulerTimeScale();
        }];
    });
}

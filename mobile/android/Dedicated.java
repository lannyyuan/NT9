package app.nt9.remote;

import java.util.HashSet;
import java.util.Set;

/** Activity-local input policy. No screen or device settings are persisted here. */
final class Dedicated {
    static final long IDLE_MS = 60_000;
    private final Set<Integer> held = new HashSet<>(), blocked = new HashSet<>();
    private boolean touching, eatingTouch;

    boolean idle() { return !touching && held.isEmpty(); }
    boolean touch(boolean begin, boolean end, boolean dimmed) {
        if (begin) { eatingTouch = dimmed; touching = true; }
        if (end) touching = false;
        return eatingTouch;
    }
    boolean key(int code, boolean down, boolean repeat, boolean wakeOnly) {
        if (down && !repeat) {
            blocked.remove(code);
            if (wakeOnly) blocked.add(code);
            held.add(code);
        }
        if (!down) held.remove(code);
        return down ? blocked.contains(code) : blocked.remove(code);
    }
    void cancel() {
        blocked.addAll(held);
        held.clear();
        touching = false;
    }
    // Only an Opus frame can use a write without response. Never route
    // microphone selection, pairing or stop over the lossy BLE channel.
    static boolean validAudio(Object version,Object type,Object op,Object sid,
                              Object conn,Object sequence,int frames) {
        return Integer.valueOf(1).equals(version) && "mic".equals(type)
            && ("data".equals(op) || (op==null && positive(sid)))
            && conn instanceof String && !((String)conn).isEmpty()
            && positive(sequence) && (frames==1 || frames==2);
    }
    private static boolean positive(Object value) {
        return (value instanceof Integer || value instanceof Long)
            && ((Number)value).longValue()>0;
    }
    static boolean accepts(String operation, int ticket, int current) {
        switch (operation) {
        case "close": case "notify": case "write": case "audio": return ticket == current;
        default: return true;
        }
    }

    // Slots 0/1 own USB and BLE identities. Slots 2/3 are for manual Wi-Fi.
    // Slot 4 preserves the old BLE origin. Slot 5 owns the new Intel identity. Never use the old tentative "host"
    // preference as evidence of a completed authentication.
    static final class Hosts {
        static final String[] NAMES={"NT9","NT9 Leo","NT9","NT9 Leo","NT9-I","NT9-I"};
        private int lastReady;
        int selected;
        Hosts(int saved,int hint){
            lastReady=valid(saved)?preferred(saved):-1;
            selected=lastReady>=0?lastReady:valid(hint)?preferred(hint):0;
        }
        static boolean valid(int slot){return slot>=0&&slot<NAMES.length;}
        static int preferred(int slot){return slot>=4?slot:slot%2;}
        int startup(){return preferred(lastReady<0?selected:lastReady);}
        int fallback(){return lastReady==selected?-1:lastReady;}
        boolean ready(int slot){
            if(slot!=selected||!valid(slot))return false;
            lastReady=slot;
            return true;
        }
    }
}

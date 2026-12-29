use serde_json::{json, Value};
use std::io::{self, BufRead};
#[cfg(windows)]
mod win;
#[cfg(windows)]
use win::Backend;
#[cfg(target_os = "linux")]
mod x11;
#[cfg(target_os = "linux")]
use x11::Backend;
#[cfg(not(any(windows, target_os = "linux")))]
struct Backend;
#[cfg(not(any(windows, target_os = "linux")))]
impl Backend {
    fn open() -> Option<Self> {
        None
    }
    fn emit(&self, _: &[Event]) -> bool {
        false
    }
}

#[derive(Debug, PartialEq, Clone, Copy)]
enum Event {
    Key(u16, bool),
    Button(u8, bool),
    Move(i32, i32),
    Wheel(i32),
}
use Event::*;
type ResultT<T> = Result<T, &'static str>;
fn number(m: &Value, k: &str, min: i32, max: i32) -> ResultT<i32> {
    m[k].as_i64()
        .filter(|n| (min as i64..=max as i64).contains(n))
        .map(|n| n as i32)
        .ok_or("bad_request")
}
// R4 wire codes are Apple hardware positions. Use US virtual keys internally.
fn vk(code: i32) -> ResultT<u16> {
    const KEYS: [u16; 52] = [
        65, 83, 68, 70, 72, 71, 90, 88, 67, 86, 0, 66, 81, 87, 69, 82, 89, 84, 49, 50, 51, 52, 54,
        53, 187, 57, 55, 189, 56, 48, 221, 79, 85, 219, 73, 80, 13, 76, 74, 222, 75, 186, 220, 188,
        191, 78, 77, 190, 9, 32, 192, 8,
    ];
    match code {
        0..=51 if code != 10 => Ok(KEYS[code as usize]),
        53 => Ok(27),
        123 => Ok(37),
        124 => Ok(39),
        125 => Ok(40),
        126 => Ok(38),
        _ => Err("bad_hotkey"),
    }
}
fn chord(key: u16, mods: i32) -> Vec<Event> {
    let mut v = vec![];
    for (mask, k) in [(6, 17), (8, 18), (1, 16)] {
        if mods & mask != 0 {
            v.push(Key(k, true))
        }
    }
    v.push(Key(key, true));
    for i in (0..v.len()).rev() {
        if let Key(k, _) = v[i] {
            v.push(Key(k, false))
        }
    }
    v
}
fn plan(m: &Value, drag: bool) -> ResultT<Vec<Event>> {
    let cmd = m["cmd"].as_str().ok_or("bad_request")?;
    if drag && !matches!(cmd, "move" | "dragEnd") {
        return Err("busy");
    }
    Ok(match cmd {
        "move" => vec![Move(
            number(m, "dx", -2000, 2000)?,
            number(m, "dy", -2000, 2000)?,
        )],
        "dragStart" => vec![Button(1, true)],
        "dragEnd" if drag => vec![Button(1, false)],
        "dragEnd" | "cursorHide" => vec![],
        "tap" | "middle" | "rightClick" => {
            let b = match cmd {
                "tap" => 1,
                "middle" => 2,
                _ => 3,
            };
            vec![Button(b, true), Button(b, false)]
        }
        "scroll" => vec![Wheel(-number(m, "dy", -300, 300)?)],
        "inputKey" => chord(vk(number(m, "code", 0, 126)?)?, number(m, "mods", 0, 15)?),
        "enter" => chord(13, 0),
        "lineBreak" => chord(13, 1),
        "copy" => chord(67, 4),
        "paste" => chord(86, 4),
        "undo" => chord(90, 4),
        "goBack" => chord(37, 8),
        "nav" => {
            let (k, f) = match m["dir"].as_str() {
                Some("left") => (37, 0),
                Some("up") => (38, 0),
                Some("right") => (39, 0),
                Some("down") => (40, 0),
                Some("prevWord") => (37, 4),
                Some("nextWord") => (39, 4),
                _ => return Err("bad_request"),
            };
            chord(k, f).repeat(number(m, "count", 1, 6)? as usize)
        }
        "step" if cfg!(windows) => {
            let k = match number(m, "dir", -1, 1)? {
                -1 => 37,
                1 => 39,
                _ => return Err("bad_request"),
            };
            let mut v = chord(k, 4);
            v.insert(0, Key(91, true));
            v.push(Key(91, false));
            v
        }
        _ => return Err("unbound"),
    })
}
struct Session {
    backend: Option<Backend>,
    drag: bool,
    dry: bool,
}
impl Drop for Session {
    fn drop(&mut self) {
        if self.drag {
            if let Some(b) = &self.backend {
                b.emit(&[Button(1, false)]);
            }
        }
    }
}
impl Session {
    fn run(&mut self, m: &Value) -> ResultT<Value> {
        if m["cmd"] == "caps" {
            return Ok(
                json!({"available":self.backend.is_some(),"dry":self.dry,"step":cfg!(windows),"platform":std::env::consts::OS}),
            );
        }
        let events = plan(m, self.drag)?;
        if self.dry {
            return Err("dry_run");
        }
        let b = self.backend.as_ref().ok_or("helper_down")?;
        if !events.is_empty() && !b.emit(&events) {
            return Err("input_failed");
        }
        if m["cmd"] == "dragStart" {
            self.drag = true
        }
        if m["cmd"] == "dragEnd" {
            self.drag = false
        }
        Ok(Value::Null)
    }
}
fn main() {
    let dry = std::env::args().skip(1).collect::<Vec<_>>() != ["--live"];
    let mut s = Session {
        backend: if dry { None } else { Backend::open() },
        drag: false,
        dry,
    };
    println!("{}", json!({"event":"up"}));
    for line in io::stdin().lock().lines().map_while(Result::ok) {
        let m: Value = serde_json::from_str(&line).unwrap_or_default();
        let mut r = match s.run(&m) {
            Ok(Value::Null) => json!({"status":"dispatched"}),
            Ok(v) => json!({"status":"ok","detail":v}),
            Err(e) => json!({"status":"rejected","reason":e}),
        };
        r["id"] = m["id"].clone();
        r["final"] = json!(true);
        println!("{r}");
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keys() {
        assert_eq!(vk(10), Err("bad_hotkey"));
        assert_eq!(vk(123), Ok(37));
        assert_eq!(vk(36), Ok(13));
        assert_eq!(
            chord(vk(8).unwrap(), 6),
            [Key(17, true), Key(67, true), Key(67, false), Key(17, false)]
        );
    }
    #[test]
    fn limits() {
        for m in [
            json!({"cmd":"move","dx":0,"dy":2001}),
            json!({"cmd":"nav","count":7,"dir":"left"}),
            json!({"cmd":"inputKey","code":1,"mods":16}),
            json!({"cmd":"app"}),
        ] {
            assert!(plan(&m, false).is_err())
        }
    }
    #[test]
    fn drag() {
        assert!(plan(&json!({"cmd":"tap"}), true).is_err());
        assert_eq!(
            plan(&json!({"cmd":"dragEnd"}), true).unwrap(),
            [Button(1, false)]
        );
    }
}

use super::*;
use std::ffi::{c_int, c_ulong, c_void};
type Display = *mut c_void;
#[link(name = "X11")]
extern "C" {
    fn XOpenDisplay(name: *const i8) -> Display;
    fn XCloseDisplay(d: Display) -> c_int;
    fn XKeysymToKeycode(d: Display, k: c_ulong) -> u8;
    fn XFlush(d: Display) -> c_int;
}
#[link(name = "Xtst")]
extern "C" {
    fn XTestQueryExtension(d: Display, a: *mut i32, b: *mut i32, c: *mut i32, e: *mut i32) -> i32;
    fn XTestFakeKeyEvent(d: Display, key: u32, down: i32, delay: c_ulong) -> i32;
    fn XTestFakeButtonEvent(d: Display, b: u32, down: i32, delay: c_ulong) -> i32;
    fn XTestFakeRelativeMotionEvent(d: Display, x: i32, y: i32, delay: c_ulong) -> i32;
}
fn sym(k: u16) -> c_ulong {
    match k {
        8 => 0xff08,
        9 => 0xff09,
        13 => 0xff0d,
        16 => 0xffe1,
        17 => 0xffe3,
        18 => 0xffe9,
        27 => 0xff1b,
        37..=40 => 0xff51 + (k - 37) as c_ulong,
        65..=90 => (k + 32) as c_ulong,
        186..=192 => b";=,-./`"[(k - 186) as usize] as c_ulong,
        219..=222 => b"[\\]'"[(k - 219) as usize] as c_ulong,
        _ => k as c_ulong,
    }
}
pub struct Backend(Display);
impl Drop for Backend {
    fn drop(&mut self) {
        unsafe {
            XCloseDisplay(self.0);
        }
    }
}
impl Backend {
    pub fn open() -> Option<Self> {
        if std::env::var_os("WAYLAND_DISPLAY").is_some()
            || std::env::var("XDG_SESSION_TYPE").as_deref() == Ok("wayland")
        {
            return None;
        }
        unsafe {
            let d = XOpenDisplay(std::ptr::null());
            if d.is_null() {
                return None;
            }
            let b = Self(d);
            if XTestQueryExtension(d, &mut 0, &mut 0, &mut 0, &mut 0) == 0 {
                return None;
            }
            Some(b)
        }
    }
    pub fn emit(&self, events: &[Event]) -> bool {
        unsafe {
            let d = self.0;
            let code = |k| XKeysymToKeycode(d, sym(k)) as u32;
            if events.iter().any(|e| matches!(e,Key(k,_) if code(*k)==0)) {
                return false;
            }
            let mut ok = true;
            for &e in events {
                ok &= match e {
                    Key(k, on) => XTestFakeKeyEvent(d, code(k), on as i32, 0) != 0,
                    Button(b, on) => XTestFakeButtonEvent(d, b as u32, on as i32, 0) != 0,
                    Move(x, y) => XTestFakeRelativeMotionEvent(d, x, y, 0) != 0,
                    Wheel(v) => {
                        let b = if v > 0 { 4 } else { 5 };
                        for _ in 0..((v.abs() + 39) / 40) {
                            ok &= XTestFakeButtonEvent(d, b, 1, 0) != 0;
                            ok &= XTestFakeButtonEvent(d, b, 0, 0) != 0;
                        }
                        true
                    }
                }
            }
            XFlush(d);
            ok
        }
    }
}
#[test]
fn symbols() {
    assert_eq!(sym(39), 0xff53);
    assert_eq!(sym(219), 91);
    assert_eq!(sym(65), 97);
}

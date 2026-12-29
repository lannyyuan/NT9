use super::*;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;
pub struct Backend;
fn input(e: Event) -> INPUT {
    let mut i = INPUT::default();
    match e {
        Key(k, down) => {
            i.r#type = INPUT_KEYBOARD;
            i.Anonymous.ki = KEYBDINPUT {
                wVk: k,
                dwFlags: if down { 0 } else { KEYEVENTF_KEYUP }
                    | if matches!(k, 37..=40 | 91) {
                        KEYEVENTF_EXTENDEDKEY
                    } else {
                        0
                    },
                ..Default::default()
            };
        }
        _ => {
            let mut m = MOUSEINPUT::default();
            m.dwFlags = match e {
                Move(x, y) => {
                    m.dx = x;
                    m.dy = y;
                    MOUSEEVENTF_MOVE
                }
                Wheel(d) => {
                    m.mouseData = (d * 3) as u32;
                    MOUSEEVENTF_WHEEL
                }
                Button(1, true) => MOUSEEVENTF_LEFTDOWN,
                Button(1, false) => MOUSEEVENTF_LEFTUP,
                Button(2, true) => MOUSEEVENTF_MIDDLEDOWN,
                Button(2, false) => MOUSEEVENTF_MIDDLEUP,
                Button(3, true) => MOUSEEVENTF_RIGHTDOWN,
                Button(3, false) => MOUSEEVENTF_RIGHTUP,
                _ => unreachable!(),
            };
            i.r#type = INPUT_MOUSE;
            i.Anonymous.mi = m;
        }
    }
    i
}
impl Backend {
    pub fn open() -> Option<Self> {
        Some(Self)
    }
    pub fn emit(&self, events: &[Event]) -> bool {
        let batch: Vec<_> = events.iter().copied().map(input).collect();
        let send = |v: &[INPUT]| unsafe {
            SendInput(
                v.len() as u32,
                v.as_ptr(),
                std::mem::size_of::<INPUT>() as i32,
            ) as usize
        };
        let n = send(&batch);
        if n > 0 && n < batch.len() {
            let release: Vec<_> = events[n..]
                .iter()
                .copied()
                .filter(|e| matches!(e, Key(_, false) | Button(_, false)))
                .map(input)
                .collect();
            if !release.is_empty() {
                send(&release);
            }
        }
        n == batch.len()
    }
}
#[test]
fn layout() {
    let right = input(Key(39, false));
    let wheel = input(Wheel(-40));
    unsafe {
        assert_eq!(
            right.Anonymous.ki.dwFlags,
            KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP
        );
        assert_eq!(wheel.Anonymous.mi.mouseData as i32, -120);
    }
}

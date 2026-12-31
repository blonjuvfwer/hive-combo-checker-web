mod planner;
mod vision;
use planner::*;
use serde_json::{json, Value};
use std::cell::RefCell;

// The JS caller writes one RGBA frame or JSON request into the input buffer.
// The result remains valid until the next call.
thread_local! {
 static INPUT: RefCell<Vec<u8>>=const {RefCell::new(Vec::new())};
 static OUTPUT: RefCell<Vec<u8>>=const {RefCell::new(Vec::new())};
}
#[no_mangle]
pub extern "C" fn input(size: usize) -> *mut u8 {
    INPUT.with(|v| {
        let mut v = v.borrow_mut();
        v.resize(size, 0);
        v.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn length() -> usize {
    OUTPUT.with(|v| v.borrow().len())
}
#[no_mangle]
pub extern "C" fn run(w: u32, h: u32) -> *const u8 {
    let value = INPUT.with(|v| {
        let v = v.borrow();
        if w == 0 {
            return solve(serde_json::from_slice(&v).unwrap());
        }
        let pixels = v
            .chunks_exact(4)
            .flat_map(|p| p[..3].iter().copied())
            .collect();
        let img = image::RgbImage::from_raw(w, h, pixels).unwrap();
        let top = vision::find_exit(&img).map_or(0, |r| r.y + r.h);
        let Some(g) = vision::grid(&img, top) else {
            return Value::Null;
        };
        let cells: Vec<_> = g
            .cells
            .iter()
            .map(|&(p, (x, y))| json!([p, x, y, vision::outlined(&img, (x, y), g.pitch)]))
            .collect();
        json!({"pitch":g.pitch,"cells":cells})
    });
    OUTPUT.with(|o| {
        let mut o = o.borrow_mut();
        *o = serde_json::to_vec(&value).unwrap();
        o.as_ptr()
    })
}
fn step(p: &Plan) -> Value {
    json!({"id":p.combo.id,"cells":p.cells,"swaps":p.swaps})
}
fn solve(req: Value) -> Value {
    let mut b = [None; 50];
    for (p, s) in req["board"].as_array().unwrap().iter().take(50).enumerate() {
        if s.is_null() {
            continue;
        }
        let name = NAMES
            .get(s["name"].as_str().unwrap_or(""))
            .copied()
            .unwrap_or("");
        let mutation = TRAITS
            .get(s["mutation"].as_str().unwrap_or(""))
            .copied()
            .unwrap_or("");
        b[p] = Some(Bee {
            name,
            mutation,
            gifted: s["gifted"] == true,
            locked: s["locked"] == true,
        });
    }
    let gs = groups(&b);
    let released: Released = gs
        .iter()
        .filter(|g| {
            req["release"]
                .as_array()
                .unwrap()
                .iter()
                .any(|id| id == g.combo.id)
        })
        .map(|g| g.combo.name)
        .collect();
    let mut board = prepare(b, &gs, &released);
    let mut history = vec![];
    for id in req["plan"].as_array().unwrap() {
        let a = analyze(&board, &history, &gs);
        if let Some(p) = a.ready.into_iter().find(|p| p.combo.id == id) {
            board = p.commit();
            history.push(p);
        }
    }
    let a = analyze(&board, &history, &gs);
    json!({"ready":a.ready.iter().map(step).collect::<Vec<_>>(),"traits":a.conditional.iter().map(|c|c.id).collect::<Vec<_>>(),"history":history.iter().map(step).collect::<Vec<_>>(),"groups":gs.iter().map(|g|json!({"id":g.combo.id,"cells":g.cells})).collect::<Vec<_>>()})
}

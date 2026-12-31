use serde::Deserialize;
use std::{collections::BTreeSet, sync::LazyLock};

pub type Name = &'static str;
pub type Pos = usize; // column * 10 + bottom-up row
pub type Board = [Option<Bee>; 50];

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Bee {
    pub name: Name,
    pub gifted: bool,
    pub mutation: Name,
    pub locked: bool,
}
#[derive(Deserialize, Debug)]
pub struct Slot<'a>(pub i32, pub i32, #[serde(borrow)] pub &'a str, pub bool);

#[derive(Deserialize, Debug)]
pub struct Pattern<'a> {
    pub id: &'a str,
    pub name: &'a str,
    pub mutation: &'a str,
    #[serde(borrow)]
    pub slots: Vec<Slot<'a>>,
}
pub type Combo = &'static Pattern<'static>;
pub static CATALOG: LazyLock<Vec<Pattern<'static>>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../public/combos.json")).expect("Embedded combo data")
});
pub static NAMES: LazyLock<BTreeSet<Name>> = LazyLock::new(|| {
    CATALOG
        .iter()
        .flat_map(|c| c.slots.iter().map(|s| s.2))
        .collect()
});
pub static TRAITS: LazyLock<BTreeSet<Name>> = LazyLock::new(|| {
    CATALOG
        .iter()
        .map(|c| c.mutation)
        .filter(|m| !m.is_empty())
        .collect()
});

#[derive(Clone)]
pub struct Plan {
    pub combo: Combo,
    pub cells: Vec<Pos>,
    pub swaps: Vec<(Pos, Pos)>,
    pub board: Board,
}
impl Plan {
    pub fn commit(&self) -> Board {
        let mut board = self.board;
        for &p in &self.cells {
            board[p].as_mut().unwrap().locked = true;
        }
        board
    }
}
#[derive(Default)]
pub struct Analysis {
    pub ready: Vec<Plan>,
    pub conditional: Vec<Combo>,
    pub reserved: BTreeSet<Pos>,
    pub active: Vec<Name>,
}
fn matches(b: Bee, s: &Slot<'_>, m: Name) -> bool {
    b.name == s.2 && (!s.3 || b.gifted) && (m.is_empty() || m == b.mutation)
}

// Work in half-rows, so translating a pattern to the next column preserves its shape.
fn placement(board: &Board, c: Combo, anchor: Pos) -> Option<Vec<Pos>> {
    let origin = &c.slots[0];
    let col = (anchor / 10) as i32;
    let y0 = 2 * (anchor % 10) as i32 + col % 2;
    c.slots
        .iter()
        .map(|s| {
            let x = col + s.0 - origin.0;
            let y = y0 + 2 * (s.1 - origin.1) + (s.0 - 1) % 2 - (origin.0 - 1) % 2;
            if !(0..5).contains(&x) || !(0..20).contains(&y) {
                return None;
            }
            let p = (10 * x + y / 2) as usize;
            board[p].map(|_| p)
        })
        .collect()
}

fn enough(c: Combo, board: &Board, free: &[Pos]) -> bool {
    c.slots.iter().enumerate().all(|(i, s)| {
        let count = c.slots[..=i].iter().filter(|t| t.2 == s.2).count();
        free.iter()
            .filter(|&&p| board[p].unwrap().name == s.2)
            .count()
            >= count
    })
}

fn arrange(board: &Board, c: Combo, cells: &[Pos], choices: &[Vec<Pos>]) -> Option<Plan> {
    let mut order: Vec<_> = (0..cells.len()).collect();
    order.sort_by_key(|&i| (choices[i].len(), !choices[i].contains(&cells[i])));
    let mut used = [false; 50];
    let mut at: [usize; 50] = std::array::from_fn(|i| i);
    let mut layout = *board;
    let mut swaps = vec![];
    for i in order {
        let target = cells[i];
        let source = *choices[i].iter().filter(|&&p| !used[p]).min_by_key(|&&p| {
            let b = board[p].unwrap();
            (
                p != target,
                !cells.contains(&p),
                b.gifted,
                !b.mutation.is_empty(),
                p,
            )
        })?;
        used[source] = true;
        // Track identity as swaps displace other source bees.
        let current = at.iter().position(|&p| p == source)?;
        if target != current {
            swaps.push((target, current));
            layout.swap(target, current);
            at.swap(target, current);
        }
    }
    Some(Plan {
        combo: c,
        cells: cells.to_vec(),
        swaps,
        board: layout,
    })
}

pub type Released = BTreeSet<Name>;
pub struct Group {
    pub combo: Combo,
    pub cells: Vec<Pos>,
}

// Detect on the original layout only. A preview or intermediate swap can
// accidentally spell another pattern and must not silently reserve more bees.
pub fn groups(board: &Board) -> Vec<Group> {
    let mut candidates = vec![];
    for c in CATALOG.iter() {
        for anchor in 0..50 {
            if board[anchor].is_none_or(|b| b.name != c.slots[0].2) {
                continue;
            }
            let Some(cells) = placement(board, c, anchor) else {
                continue;
            };
            let outlined = cells.iter().filter(|&&p| board[p].unwrap().locked).count();
            let complete = outlined == cells.len();
            // A partial overlap could include a separately reserved bee.
            if !complete && outlined != 0 {
                continue;
            }
            if cells.iter().zip(&c.slots).all(|(&p, s)| {
                let bee = board[p].unwrap();
                bee.name == s.2 && (complete || matches(bee, s, c.mutation))
            }) {
                candidates.push((
                    !complete,
                    std::cmp::Reverse(outlined),
                    Group { combo: c, cells },
                ));
            }
        }
    }
    // Prefer fully outlined groups over coincidental adjacent matches.
    candidates.sort_by_key(|(partial, count, _)| (*partial, *count));
    let mut taken = BTreeSet::new();
    let mut names = BTreeSet::new();
    let mut found = vec![];
    for (_, _, g) in candidates {
        if g.cells.iter().any(|p| taken.contains(p)) || !names.insert(g.combo.name) {
            continue;
        }
        taken.extend(g.cells.iter().copied());
        found.push(g);
    }
    found
}

pub fn prepare(mut board: Board, groups: &[Group], released: &Released) -> Board {
    for g in groups {
        for &p in &g.cells {
            board[p].as_mut().unwrap().locked = !released.contains(g.combo.name);
        }
    }
    board
}

pub fn analyze(board: &Board, history: &[Plan], groups: &[Group]) -> Analysis {
    let mut a = Analysis::default();
    let space: Vec<_> = (0..50).filter(|&p| board[p].is_some()).collect();
    a.reserved
        .extend(space.iter().copied().filter(|&p| board[p].unwrap().locked));
    a.active.extend(groups.iter().map(|g| g.combo.name));
    let free: Vec<_> = space
        .into_iter()
        .filter(|&p| !a.reserved.contains(&p) && !board[p].unwrap().name.is_empty())
        .collect();
    for c in CATALOG.iter() {
        if a.active.contains(&c.name)
            || history.iter().any(|p| p.combo.name == c.name)
            || !enough(c, board, &free)
        {
            continue;
        }
        let fits: Vec<_> = free
            .iter()
            .filter_map(|&p| placement(board, c, p))
            .filter(|cells| cells.iter().all(|p| free.contains(p)))
            .collect();
        if fits.is_empty() {
            continue;
        }
        let choices: Vec<Vec<Pos>> = c
            .slots
            .iter()
            .map(|s| {
                free.iter()
                    .copied()
                    .filter(|&p| matches(board[p].unwrap(), s, c.mutation))
                    .collect()
            })
            .collect();
        match fits
            .iter()
            .filter_map(|cells| arrange(board, c, cells, &choices))
            .min_by_key(|plan| plan.swaps.len())
        {
            Some(plan) if !plan.swaps.is_empty() => a.ready.push(plan),
            None => a.conditional.push(c),
            _ => {}
        }
    }
    a.ready.sort_by_key(|p| (p.swaps.len(), p.combo.name));
    a
}

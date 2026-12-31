//! Coordinates are physical client pixels. The detector works on RGB images.
use crate::planner::Pos;
use image::{
    imageops::{self, FilterType},
    RgbImage,
};
use std::{collections::HashSet, f64::consts::TAU, sync::LazyLock};
pub type Point = (i32, i32);
#[derive(Clone, Copy, Debug)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}
impl Rect {
    pub fn crop(self, img: &RgbImage) -> RgbImage {
        imageops::crop_imm(
            img,
            self.x as u32,
            self.y as u32,
            self.w as u32,
            self.h as u32,
        )
        .to_image()
    }
}

fn rgb(img: &RgbImage, x: i32, y: i32) -> [u8; 3] {
    img.get_pixel(
        x.clamp(0, img.width() as i32 - 1) as u32,
        y.clamp(0, img.height() as i32 - 1) as u32,
    )
    .0
}
fn gray([r, g, b]: [u8; 3]) -> u8 {
    ((77 * r as u32 + 150 * g as u32 + 29 * b as u32) >> 8) as u8
}

// Connected components for the button, label background, numbers and star.
fn boxes(img: &RgbImage, region: Rect, rule: impl Fn([u8; 3]) -> bool) -> Vec<(Rect, usize)> {
    let stride = region.w as usize + 2;
    let mut pixels = vec![false; stride * (region.h as usize + 2)];
    for y in 0..region.h {
        for x in 0..region.w {
            pixels[(y as usize + 1) * stride + x as usize + 1] =
                rule(rgb(img, region.x + x, region.y + y));
        }
    }
    let mut work = Vec::new();
    let mut out = vec![];
    for seed in 0..pixels.len() {
        if !pixels[seed] {
            continue;
        }
        let (mut x0, mut y0, mut x1, mut y1) = (stride, usize::MAX, 0, 0);
        work.push(seed);
        pixels[seed] = false;
        let mut count = 0;
        while let Some(i) = work.pop() {
            count += 1;
            let (x, y) = (i % stride, i / stride);
            x0 = x0.min(x);
            x1 = x1.max(x);
            y0 = y0.min(y);
            y1 = y1.max(y);
            for j in [
                i - stride - 1,
                i - stride,
                i - stride + 1,
                i - 1,
                i + 1,
                i + stride - 1,
                i + stride,
                i + stride + 1,
            ] {
                if pixels[j] {
                    pixels[j] = false;
                    work.push(j);
                }
            }
        }
        if count >= 5 {
            out.push((
                Rect {
                    x: region.x + x0 as i32 - 1,
                    y: region.y + y0 as i32 - 1,
                    w: (x1 - x0 + 1) as i32,
                    h: (y1 - y0 + 1) as i32,
                },
                count,
            ));
        }
    }
    out
}
fn full(img: &RgbImage) -> Rect {
    Rect {
        x: 0,
        y: 0,
        w: img.width() as i32,
        h: img.height() as i32,
    }
}

static EXIT: LazyLock<image::GrayImage> = LazyLock::new(|| {
    image::load_from_memory(include_bytes!("../exit.png"))
        .unwrap()
        .to_luma8()
});
pub fn exit_match(img: &RgbImage) -> bool {
    let mask = image::GrayImage::from_fn(img.width(), img.height(), |x, y| {
        let [r, g, b] = img.get_pixel(x, y).0;
        image::Luma([if r >= 195 && g >= 170 && b >= 160 {
            255
        } else {
            0
        }])
    });
    let mask = imageops::resize(&mask, EXIT.width(), EXIT.height(), FilterType::Triangle);
    let (mut x, mut y, mut xx, mut yy, mut xy) = (0., 0., 0., 0., 0.);
    for (&a, &b) in mask.as_raw().iter().zip(EXIT.as_raw()) {
        let (a, b) = (a as f64, b as f64);
        x += a;
        y += b;
        xx += a * a;
        yy += b * b;
        xy += a * b;
    }
    let n = mask.len() as f64;
    (xy - x * y / n) > 0.48 * ((xx - x * x / n) * (yy - y * y / n)).sqrt()
}

pub fn find_exit(img: &RgbImage) -> Option<Rect> {
    let area = Rect {
        h: img.height() as i32 / 3,
        ..full(img)
    };
    boxes(img, area, |[r, g, b]| {
        (179..=235).contains(&r) && (53..=117).contains(&g) && (12..=71).contains(&b)
    })
    .into_iter()
    .map(|p| p.0)
    .find(|r| {
        r.h >= 13 && (4.4..5.6).contains(&(r.w as f64 / r.h as f64)) && exit_match(&r.crop(img))
    })
}

type Marker = (f64, f64, f64);
fn markers(img: &RgbImage, top: f64) -> Vec<Marker> {
    let mut seen = HashSet::new();
    let mut result = vec![];
    for tinted in [false, true] {
        for (r, _) in boxes(img, full(img), |[r, g, b]| {
            if tinted {
                r.max(g).max(b) > 195
            } else {
                r.min(g).min(b) >= 185
            }
        }) {
            let (h, w) = (r.h as f64, r.w as f64);
            if h < 7. || h > img.height() as f64 * 0.13 || !(0.16..1.46).contains(&(w / h)) {
                continue;
            }
            let (x, y) = (r.x as f64 + w / 2., r.y as f64 + h / 2.);
            if y <= top {
                continue;
            }
            let k = (h * 0.16).round().max(2.) as i32;
            let mut dark = 0;
            for iy in r.y - k..r.y + r.h + k {
                for ix in r.x - k..r.x + r.w + k {
                    if gray(rgb(img, ix, iy)) < if tinted { 100 } else { 165 } {
                        dark += 1;
                    }
                }
            }
            let ratio = dark as f64 / ((r.h + 2 * k) * (r.w + 2 * k)) as f64;
            if ratio >= if tinted { 0.17 } else { 0.105 }
                && seen.insert(((x / 4.).round() as i32, (y / 4.).round() as i32))
            {
                result.push((x, y, h));
            }
        }
    }
    result
}

struct Fit {
    mid: f64,
    base: f64,
    pitch: f64,
    highest: [i32; 5],
}
// Each pitch and horizontal offset gets a vote from the repeating label pattern.
// Circular mean aligns the half-row stagger even when the hive is off center.
fn fit(ms: &[Marker], center: f64, height: f64, width: f64) -> Option<Fit> {
    let mut best = 2.;
    let mut result = None;
    let mut pitch = (height / 12.).max(30.);
    let mut votes = Vec::with_capacity(ms.len());
    while pitch < (width / 4.85).min(height * 0.88) {
        let dx = pitch * 1.063;
        for shift in [0., -0.14, 0.14, -0.28, 0.28, -0.42, 0.42, -0.56, 0.56] {
            votes.clear();
            let (mut sx, mut sy) = (0., 0.);
            for &(x, y, h) in ms {
                let col = (x - center) / dx + 2.4 - shift;
                let i = col.round();
                let res = (i - col).abs();
                if res >= 0.16 || !(0.0..=4.).contains(&i) || !(0.11..0.36).contains(&(h / pitch)) {
                    continue;
                }
                let offset = y / pitch + i % 2. * 0.5;
                let weight = (1. - res * 0.9) * (1. - (h / pitch - 0.26).abs() * 1.5);
                let (s, c) = (offset * TAU).sin_cos();
                sx += c * weight;
                sy += s * weight;
                votes.push((i as usize, offset, weight, x - (i - 2.4) * dx));
            }
            if votes.len() < 3 {
                continue;
            }
            let phase = sy.atan2(sx) / TAU;
            let dev = |y: f64| (y - phase - (y - phase).round()).abs();
            let score = votes
                .iter()
                .map(|v| v.2 * (1. - dev(v.1) * 6.).max(0.))
                .sum::<f64>()
                * (1. - shift.abs() * 0.09);
            if score <= best {
                continue;
            }
            votes.retain(|v| dev(v.1) < 0.105);
            if votes.len() < 3 {
                continue;
            }
            votes.sort_unstable_by(|a, b| a.3.total_cmp(&b.3));
            let mut mid = (votes[(votes.len() - 1) / 2].3 + votes[votes.len() / 2].3) * 0.5;
            if (mid - center).abs() < 0.035 * dx {
                mid = center;
            }
            let bottom = votes.iter().map(|v| (v.1 - phase).round() as i32).max()?;
            let mut highest = [-1; 5];
            for &(i, y, _, _) in &votes {
                highest[i] = highest[i].max(bottom - (y - phase).round() as i32);
            }
            best = score;
            result = Some(Fit {
                mid,
                base: (bottom as f64 + phase - 0.035) * pitch,
                pitch,
                highest,
            });
        }
        pitch += 0.5;
    }
    result
}

fn band(img: &RgbImage, center: Point, pitch: f64, side: usize, step: usize, rad: f64) -> [u8; 3] {
    let v = [
        (2., 0.),
        (1., 0.5),
        (-1., 0.5),
        (-2., 0.),
        (-1., -0.5),
        (1., -0.5),
    ];
    let (x, y) = v[side];
    let (u, w) = v[(side + 1) % 6];
    let t = 0.23 + step as f64 * 0.045;
    rgb(
        img,
        center.0 + ((x + (u - x) * t) * pitch * rad * 1.063 / 3.).round() as i32,
        center.1 + ((y + (w - y) * t) * pitch * rad).round() as i32,
    )
}

fn has_slot(img: &RgbImage, center: Point, pitch: f64) -> bool {
    let sides = (0..6)
        .filter(|&i| {
            (0..13)
                .filter(|&j| {
                    (0..9).any(|k| {
                        let [r, g, b] = band(img, center, pitch, i, j, 0.86 + 0.02 * k as f64);
                        r > 105 && g > 72 && b < 32 && (g as f64) < r as f64 * 0.94
                    })
                })
                .count()
                >= 8
        })
        .count();
    if sides < 4 {
        return false;
    }
    let mut sum = [0.; 3];
    let mut sq = [0.; 3];
    for y in -16..16 {
        for x in -16..16 {
            let pixel = rgb(
                img,
                center.0 + (pitch * 0.27 * x as f64 / 16.) as i32,
                center.1 + (pitch * 0.27 * y as f64 / 16.) as i32,
            );
            for i in 0..3 {
                let v = pixel[i] as f64;
                sum[i] += v;
                sq[i] += v * v;
            }
        }
    }
    (0..3).any(|i| sq[i] / 1024. - (sum[i] / 1024.).powi(2) > 169.)
}

pub fn outlined(img: &RgbImage, center: Point, pitch: f64) -> bool {
    (0..6)
        .filter(|&side| {
            (0..13)
                .filter(|&j| {
                    let levels: [u16; 51] = std::array::from_fn(|k| {
                        let [r, g, b] = band(img, center, pitch, side, j, 0.53 + 0.0099 * k as f64);
                        r.max(g).max(b) as u16
                    });
                    (14..44).any(|k| {
                        levels[k] > 164
                            && [5, 7, 9, 11, 13].into_iter().any(|n| {
                                if k + n > 50 {
                                    return false;
                                }
                                let rim = levels[k - n].max(levels[k + n]);
                                rim < 138 && levels[k] > rim + 67
                            })
                    })
                })
                .count()
                >= 7
        })
        .count()
        >= 2
}

pub struct Grid {
    pub cells: Vec<(Pos, Point)>,
    pub pitch: f64,
}
pub fn grid(img: &RgbImage, top: i32) -> Option<Grid> {
    let scale = (1150. / img.height() as f64).min(1.);
    let small;
    let input = if scale < 1. {
        small = imageops::resize(
            img,
            (img.width() as f64 * scale).round() as u32,
            1150,
            FilterType::Triangle,
        );
        &small
    } else {
        img
    };
    let w = img.width() as f64 * scale;
    let mut ms = markers(input, top as f64 * scale);
    ms.retain(|m| (m.0 - w / 2.).abs() < w * 0.49);
    let fit = fit(&ms, w / 2., (img.height() as i32 - top) as f64 * scale, w)?;
    let pitch = fit.pitch / scale;
    let mut cells = vec![];
    for col in 0..5 {
        let x = (fit.mid / scale + (col as f64 - 2.) * 1.063 * pitch).round() as i32;
        for row in 0..10 {
            let y =
                (fit.base / scale - (row as f64 + (col % 2) as f64 * 0.5) * pitch).round() as i32;
            if x < 0 || x >= img.width() as i32 || y <= top || y >= img.height() as i32 {
                continue;
            }
            if row as i32 > fit.highest[col] && !has_slot(img, (x, y), pitch) {
                break;
            }
            cells.push((col * 10 + row, (x, y)));
        }
    }
    Some(Grid { cells, pitch })
}

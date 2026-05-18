//! Font loader for the visible watermark engine.
//!
//! Strategy:
//! - Inter Variable (Latin / regular) is **embedded at compile time**
//!   from the frontend `public/fonts/` directory so the build is
//!   self-contained.
//! - **Inter Bold (static)** is loaded at runtime if the user drops
//!   `Inter-Bold.ttf` into `src-tauri/resources/fonts/`. When present
//!   the renderer uses it directly for pixel-accurate bold output.
//!   When absent the renderer falls back to "synthetic bold" by
//!   drawing each line twice with a 1-px horizontal offset; the
//!   limitation is honestly documented in
//!   `docs/watermark-engine-references.md`.
//! - Noto Sans TC (CJK) is **optional at runtime** the same way.
//!   When missing, exporting Latin text still works; exporting any
//!   non-ASCII text returns a clear error to the caller (no tofu).
//!
//! Why this matters: `ab_glyph` cannot set the `wght` axis on a
//! variable font, so the embedded Inter Variable always renders as
//! Regular regardless of what we want. The only paths to a real bold
//! glyph outline are (a) ship a static bold file or (b) swap to a
//! font library that supports variation axes. (a) is cheaper.

use ab_glyph::FontVec;
use std::path::PathBuf;

const INTER_BYTES: &[u8] =
    include_bytes!("../../../public/fonts/Inter-VariableFont_opsz,wght.ttf");

/// Filenames Lumark will try for the optional CJK font, in order.
const CJK_FONT_FILENAMES: &[&str] = &[
    "NotoSansTC-Regular.otf",
    "NotoSansTC-Regular.ttf",
    "NotoSansCJKtc-Regular.otf",
];

/// Filenames Lumark will try for the optional Latin Bold font, in
/// order. Drop any of these into `src-tauri/resources/fonts/` to
/// upgrade the export from synthetic-bold to true-bold rendering.
const LATIN_BOLD_FILENAMES: &[&str] = &[
    "Inter-Bold.ttf",
    "Inter-Bold.otf",
    "InterBold.ttf",
];

fn candidate_font_dirs() -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = vec![
        PathBuf::from("resources/fonts"),
        PathBuf::from("src-tauri/resources/fonts"),
        PathBuf::from("../resources/fonts"),
    ];

    if let Ok(cwd) = std::env::current_dir() {
        out.push(cwd.join("resources/fonts"));
        out.push(cwd.join("src-tauri/resources/fonts"));
    }

    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            out.push(parent.join("resources/fonts"));
            out.push(parent.join("../Resources/fonts")); // macOS bundle layout
        }
    }

    out
}

/// Walk every candidate font directory, try each filename in order,
/// return the first successfully-parsed font.
fn try_load_optional_font(filenames: &[&str]) -> Option<FontVec> {
    for dir in candidate_font_dirs() {
        for name in filenames {
            let path = dir.join(name);
            if !path.exists() {
                continue;
            }
            if let Ok(bytes) = std::fs::read(&path) {
                if let Ok(font) = FontVec::try_from_vec(bytes) {
                    return Some(font);
                }
            }
        }
    }
    None
}

/// All fonts the renderer can draw from. `latin` is guaranteed
/// present (compile-time embed); everything else is best-effort.
pub struct Fonts {
    /// Inter Variable, always present. ab_glyph renders this at the
    /// file's default wght axis (= regular).
    pub latin: FontVec,
    /// Inter Bold static, optionally dropped in by the user. When
    /// present the renderer uses it directly. When absent the
    /// renderer falls back to synthetic bold.
    pub latin_bold: Option<FontVec>,
    /// Noto Sans TC, optionally dropped in.
    pub cjk: Option<FontVec>,
    /// If the CJK font was attempted but failed to parse, this
    /// carries the reason so the export command can surface it
    /// instead of generically saying "missing".
    pub cjk_error: Option<String>,
}

impl Fonts {
    /// Load fonts on demand. Inter Variable is always returned.
    /// Inter Bold + Noto Sans TC are best-effort.
    pub fn load() -> Result<Self, String> {
        let latin = FontVec::try_from_vec(INTER_BYTES.to_vec())
            .map_err(|e| format!("Bundled Inter font is invalid: {e}"))?;

        let latin_bold = try_load_optional_font(LATIN_BOLD_FILENAMES);

        let mut cjk: Option<FontVec> = None;
        let mut cjk_error: Option<String> = None;
        'search: for dir in candidate_font_dirs() {
            for name in CJK_FONT_FILENAMES {
                let path = dir.join(name);
                if !path.exists() {
                    continue;
                }
                match std::fs::read(&path) {
                    Ok(bytes) => match FontVec::try_from_vec(bytes) {
                        Ok(font) => {
                            cjk = Some(font);
                            break 'search;
                        }
                        Err(e) => {
                            cjk_error = Some(format!(
                                "Found '{}' but it could not be parsed: {}",
                                path.display(),
                                e
                            ));
                            break 'search;
                        }
                    },
                    Err(e) => {
                        cjk_error = Some(format!(
                            "Failed to read '{}': {}",
                            path.display(),
                            e
                        ));
                        break 'search;
                    }
                }
            }
        }

        Ok(Self {
            latin,
            latin_bold,
            cjk,
            cjk_error,
        })
    }

    /// Returns true if `text` contains any character that requires a
    /// CJK-aware font.
    pub fn text_needs_cjk(text: &str) -> bool {
        text.chars().any(|c| (c as u32) > 0x024F && !c.is_ascii_whitespace())
    }

    /// Pick the best **regular** font for the given text. Returns an
    /// error if CJK is needed but no CJK font is available.
    pub fn font_for<'a>(&'a self, text: &str) -> Result<&'a FontVec, String> {
        if Self::text_needs_cjk(text) {
            self.cjk.as_ref().ok_or_else(|| {
                let detail = self
                    .cjk_error
                    .clone()
                    .unwrap_or_else(|| "no font file found in resources/fonts".to_string());
                format!(
                    "This watermark needs a CJK font. Place NotoSansTC-Regular.otf in src-tauri/resources/fonts/ \
                     and restart. Details: {detail}"
                )
            })
        } else {
            Ok(&self.latin)
        }
    }

    /// Pick the best **bold** font for the given text. `None` means
    /// no real bold is available — caller should synthesize bold from
    /// the regular font (see `engine::visible::render`).
    ///
    /// CJK bold is not yet wired (would need `NotoSansTC-Bold.otf`);
    /// CJK text always falls back to synthetic bold over CJK regular.
    pub fn bold_font_for<'a>(&'a self, text: &str) -> Option<&'a FontVec> {
        if Self::text_needs_cjk(text) {
            None
        } else {
            self.latin_bold.as_ref()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inter_loads() {
        let fonts = Fonts::load().expect("inter must load");
        let _ = &fonts.latin;
    }

    #[test]
    fn detects_cjk_text() {
        assert!(!Fonts::text_needs_cjk("Hello world 2026"));
        assert!(!Fonts::text_needs_cjk("© Lumark · draft"));
        assert!(Fonts::text_needs_cjk("僅供 ID 驗證使用"));
        assert!(Fonts::text_needs_cjk("プレビュー"));
        assert!(Fonts::text_needs_cjk("身份验证"));
    }

    #[test]
    fn ascii_uses_latin_even_without_cjk() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: None,
            cjk: None,
            cjk_error: None,
        };
        assert!(fonts.font_for("Hello").is_ok());
    }

    #[test]
    fn cjk_without_font_errors_cleanly() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: None,
            cjk: None,
            cjk_error: Some("test missing".to_string()),
        };
        let err = fonts.font_for("僅供使用").unwrap_err();
        assert!(err.contains("NotoSansTC"));
        assert!(err.contains("test missing"));
    }

    #[test]
    fn bold_font_for_ascii_when_no_bold_bundled_returns_none() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: None,
            cjk: None,
            cjk_error: None,
        };
        assert!(fonts.bold_font_for("Hello").is_none());
    }

    #[test]
    fn bold_font_for_cjk_is_always_none_today() {
        let fonts = Fonts {
            latin: FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap(),
            latin_bold: Some(FontVec::try_from_vec(INTER_BYTES.to_vec()).unwrap()),
            cjk: None,
            cjk_error: None,
        };
        // Even with a Latin bold file present, CJK text doesn't get a
        // bold font — synthetic bold over CJK regular is the
        // documented behaviour until NotoSansTC-Bold support lands.
        assert!(fonts.bold_font_for("僅供").is_none());
    }
}

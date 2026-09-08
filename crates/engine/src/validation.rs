//! Shared validation at native and WASM rendering boundaries.
use crate::{ImageWatermarkConfig, VisibleConfig, WatermarkPosition};

pub fn position(value: WatermarkPosition) -> Result<(), String> {
    if let WatermarkPosition::Custom { x, y } = value {
        if !x.is_finite() || !y.is_finite() || x.abs() > 10.0 || y.abs() > 10.0 {
            return Err("Custom position must be finite and between -10 and 10.".into());
        }
    }
    Ok(())
}

pub fn color(value: &str) -> bool {
    let value = value.strip_prefix('#').unwrap_or(value);
    matches!(value.len(), 3 | 6) && value.bytes().all(|c| c.is_ascii_hexdigit())
}

pub fn visible(config: &VisibleConfig) -> Result<(), String> {
    position(config.position)?;
    if !(1..=1000).contains(&config.font_size)
        || config.opacity > 100
        || !config.rotation.is_finite()
        || config.rotation.abs() > 180.0
        || config.margin > 1000
        || config.stroke_width > 8
        || config.stroke_opacity > 100
        || !(10..=2000).contains(&config.tile.spacing)
        || config.visible_mark_text.len() > 4096
        || !color(&config.color)
        || !color(&config.stroke_color)
    {
        return Err("Invalid visible watermark settings (size, color, opacity, rotation, margin, stroke, tile, or text length).".into());
    }
    Ok(())
}

pub fn image(config: &ImageWatermarkConfig) -> Result<(), String> {
    position(config.position)?;
    if config.opacity > 100 || !(1..=500).contains(&config.scale) || config.margin > 1000 {
        return Err("Invalid logo settings (scale, opacity, or margin).".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn invalid_profile_values_are_rejected_before_rendering() {
        let mut cfg = VisibleConfig::default();
        cfg.color = "字".into();
        assert!(visible(&cfg).is_err());
        cfg = VisibleConfig::default();
        cfg.font_size = u32::MAX;
        assert!(visible(&cfg).is_err());
        cfg = VisibleConfig::default();
        cfg.rotation = f32::NAN;
        assert!(visible(&cfg).is_err());
        assert!(position(WatermarkPosition::Custom { x: -0.2, y: 1.2 }).is_ok());
    }
}

struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// scalars = (intensity 0..2, radius en píxeles, threshold 0..1, 0)
struct EffectUniforms {
    resolution: vec2f,
    direction: vec2f,
    scalars: vec4f,
}

@group(0) @binding(0) var input_texture: texture_2d<f32>;
@group(0) @binding(1) var input_sampler: sampler;
@group(1) @binding(0) var<uniform> uniforms: EffectUniforms;

@fragment
fn fragment_main(input: VertexOutput) -> @location(0) vec4f {
    let source = textureSample(input_texture, input_sampler, input.tex_coord);
    let intensity = uniforms.scalars.x;
    let radius = uniforms.scalars.y;
    let threshold = uniforms.scalars.z;

    // Resplandor: se promedian las zonas brillantes que rodean al píxel en tres anillos.
    var bloom = vec3f(0.0, 0.0, 0.0);
    var coverage = 0.0;
    for (var ring = 1; ring <= 3; ring = ring + 1) {
        let distance = radius * f32(ring) / 3.0;
        for (var step = 0; step < 16; step = step + 1) {
            let angle = f32(step) * 0.3926991;
            let offset = vec2f(cos(angle), sin(angle)) * distance / uniforms.resolution;
            let sample_color = textureSample(input_texture, input_sampler, input.tex_coord + offset);
            let bright = max(sample_color.rgb - vec3f(threshold) * sample_color.a, vec3f(0.0));
            bloom = bloom + bright;
            coverage = coverage + max(max(bright.r, bright.g), bright.b);
        }
    }
    bloom = bloom / 48.0 * intensity;
    coverage = clamp(coverage / 48.0 * intensity, 0.0, 1.0);

    let alpha = clamp(max(source.a, coverage), 0.0, 1.0);
    let rgb = clamp(source.rgb + bloom, vec3f(0.0), vec3f(alpha));
    return vec4f(rgb, alpha);
}

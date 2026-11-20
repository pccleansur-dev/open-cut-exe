struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// scalars = (líneas de barrido 0..1, desfase de color en píxeles, ruido 0..1, 0)
struct EffectUniforms {
    resolution: vec2f,
    direction: vec2f,
    scalars: vec4f,
}

@group(0) @binding(0) var input_texture: texture_2d<f32>;
@group(0) @binding(1) var input_sampler: sampler;
@group(1) @binding(0) var<uniform> uniforms: EffectUniforms;

fn hash(point: vec2f) -> f32 {
    return fract(sin(dot(point, vec2f(12.9898, 78.233))) * 43758.5453);
}

@fragment
fn fragment_main(input: VertexOutput) -> @location(0) vec4f {
    let scanlines = uniforms.scalars.x;
    let offset = uniforms.scalars.y / uniforms.resolution.x;
    let noise = uniforms.scalars.z;

    let center = textureSample(input_texture, input_sampler, input.tex_coord);
    let red = textureSample(input_texture, input_sampler, input.tex_coord + vec2f(offset, 0.0));
    let blue = textureSample(input_texture, input_sampler, input.tex_coord - vec2f(offset, 0.0));

    var rgb = vec3f(red.r, center.g, blue.b);

    // Líneas de barrido: oscurece de forma periódica cada par de filas.
    let line = 0.5 + 0.5 * sin(input.tex_coord.y * uniforms.resolution.y * 3.14159265);
    rgb = rgb * (1.0 - scanlines * 0.45 * line);

    // Ruido estático por píxel.
    let grain = hash(floor(input.tex_coord * uniforms.resolution)) - 0.5;
    rgb = rgb + vec3f(grain * noise * 0.25) * center.a;

    let alpha = max(center.a, max(red.a, blue.a));
    return vec4f(clamp(rgb, vec3f(0.0), vec3f(alpha)), alpha);
}

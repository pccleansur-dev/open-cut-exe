struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// scalars = (amount en píxeles, angle en radianes, 0, 0)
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
    let amount = uniforms.scalars.x;
    let angle = uniforms.scalars.y;
    let offset = vec2f(cos(angle), sin(angle)) * amount / uniforms.resolution;

    let center = textureSample(input_texture, input_sampler, input.tex_coord);
    let red = textureSample(input_texture, input_sampler, input.tex_coord + offset);
    let blue = textureSample(input_texture, input_sampler, input.tex_coord - offset);

    let alpha = max(center.a, max(red.a, blue.a));
    return vec4f(red.r, center.g, blue.b, alpha);
}

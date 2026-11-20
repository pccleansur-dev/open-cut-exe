struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// scalars = (tamaño del bloque en píxeles, 0, 0, 0)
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
    let cell = max(uniforms.scalars.x, 1.0);
    let pixel = input.tex_coord * uniforms.resolution;
    let snapped = (floor(pixel / cell) + vec2f(0.5, 0.5)) * cell;
    return textureSample(input_texture, input_sampler, snapped / uniforms.resolution);
}

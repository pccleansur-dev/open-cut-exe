struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// scalars = (modo: 0 horizontal, 1 vertical, 2 ambos, 0, 0, 0)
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
    let mode = uniforms.scalars.x;
    var uv = input.tex_coord;

    // Se refleja la mitad izquierda (y/o la superior) sobre la otra.
    if (mode < 0.5 || mode > 1.5) {
        if (uv.x > 0.5) {
            uv.x = 1.0 - uv.x;
        }
    }
    if (mode > 0.5) {
        if (uv.y > 0.5) {
            uv.y = 1.0 - uv.y;
        }
    }
    return textureSample(input_texture, input_sampler, uv);
}

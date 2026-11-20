struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// scalars = (cantidad 0..1, 0, 0, 0)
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
    if (source.a <= 0.0) {
        return source;
    }
    let color = source.rgb / source.a;
    let inverted = mix(color, vec3f(1.0) - color, clamp(uniforms.scalars.x, 0.0, 1.0));
    return vec4f(inverted * source.a, source.a);
}

struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// direction = (suavidad, 0)
// scalars   = (rojo, verde, azul del color a quitar, tolerancia)
struct EffectUniforms {
    resolution: vec2f,
    direction: vec2f,
    scalars: vec4f,
}

@group(0) @binding(0) var input_texture: texture_2d<f32>;
@group(0) @binding(1) var input_sampler: sampler;
@group(1) @binding(0) var<uniform> uniforms: EffectUniforms;

// Crominancia (Cb, Cr): se compara el color sin tener en cuenta el brillo.
fn chroma(color: vec3f) -> vec2f {
    return vec2f(
        -0.168736 * color.r - 0.331264 * color.g + 0.5 * color.b,
        0.5 * color.r - 0.418688 * color.g - 0.081312 * color.b,
    );
}

@fragment
fn fragment_main(input: VertexOutput) -> @location(0) vec4f {
    let source = textureSample(input_texture, input_sampler, input.tex_coord);
    if (source.a <= 0.0) {
        return source;
    }

    let color = source.rgb / source.a;
    let key = vec3f(uniforms.scalars.x, uniforms.scalars.y, uniforms.scalars.z);
    let tolerance = uniforms.scalars.w;
    let softness = max(uniforms.direction.x, 0.0001);

    let difference = distance(chroma(color), chroma(key));
    let keep = smoothstep(tolerance, tolerance + softness, difference);

    return vec4f(source.rgb * keep, source.a * keep);
}

struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

// direction = (vignette, tint)
// scalars   = (brightness, contrast, saturation, temperature)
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
    let alpha = source.a;
    if (alpha <= 0.0) {
        return source;
    }

    // La textura llega con alfa premultiplicado: se separa para corregir el color.
    var rgb = source.rgb / alpha;

    let brightness = uniforms.scalars.x;
    let contrast = uniforms.scalars.y;
    let saturation = uniforms.scalars.z;
    let temperature = uniforms.scalars.w;
    let vignette = uniforms.direction.x;
    let tint = uniforms.direction.y;

    rgb = rgb + vec3f(brightness);
    rgb = (rgb - vec3f(0.5)) * contrast + vec3f(0.5);

    let luma = dot(rgb, vec3f(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3f(luma), rgb, saturation);

    // Temperatura: positiva = cálido (más rojo, menos azul). Tinte: positivo = verdoso.
    rgb.r = rgb.r + temperature * 0.12;
    rgb.b = rgb.b - temperature * 0.12;
    rgb.g = rgb.g + tint * 0.06;

    let distance_to_center = distance(input.tex_coord, vec2f(0.5, 0.5));
    let falloff = smoothstep(0.85, 0.25, distance_to_center);
    rgb = rgb * mix(1.0, falloff, vignette);

    rgb = clamp(rgb, vec3f(0.0), vec3f(1.0));
    return vec4f(rgb * alpha, alpha);
}

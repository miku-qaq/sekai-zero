// Rig coordinates are in the 512px watercolor's own top-left coordinate system.
const vertexShader = `
attribute vec2 point;
uniform float time;
uniform mediump vec2 look;
uniform vec2 hairLag;
uniform float gesture;
varying mediump vec2 uv;

float oval(vec2 p, vec2 center, vec2 radius) {
  return 1.0 - smoothstep(0.32, 1.0, length((p - center) / radius));
}
vec2 turn(vec2 offset, float angle) {
  float s = sin(angle), c = cos(angle);
  return vec2(c * offset.x - s * offset.y, s * offset.x + c * offset.y) - offset;
}

void main() {
  uv = point;
  vec2 p = uv * 512.0;
  float breath = sin(time * 1.55);
  // The lower edge is the anchor. The chest rises with the collar and the head.
  float shoulder = oval(p, vec2(253., 254.), vec2(211., 237.));
  vec2 delta = vec2((p.x - 256.) * 0.004 * breath, -2.6 * breath) * shoulder;
  float head = oval(p, vec2(247., 132.), vec2(164., 150.));
  delta += head * (vec2(5.5 * look.x, 3.5 * look.y) +
    turn(p - vec2(252., 246.), 0.022 * look.x + 0.007 * sin(time * 0.83)));

  // The tied roots follow the head; lower locks trail it and catch the breeze separately.
  float depth = smoothstep(59., 447., p.y);
  float left = (1.0 - smoothstep(104., 190., p.x)) * depth;
  float right = smoothstep(337., 432., p.x) * depth;
  delta += left * vec2(5.4 * sin(time * 1.25 - depth * 1.7) +
    1.6 * sin(time * 2.05 - depth) + 6.5 * hairLag.x,
    2.7 * cos(time * 1.25 - depth * 1.7) + 1.6 * hairLag.y);
  delta += right * vec2(5.8 * sin(time * 1.17 - depth * 2.2 - 0.7) +
    1.3 * sin(time * 1.88 + depth) + 6.2 * hairLag.x,
    -2.7 * cos(time * 1.17 - depth * 2.2 - 0.7) + 1.4 * hairLag.y);

  // The raised palm waves from the cuff, the collar and supporting elbow stay put.
  float hand = oval(p, vec2(163., 249.), vec2(66., 94.));
  delta += hand * turn(p - vec2(166., 309.), gesture * 0.17);
  // The slim tie also has a loose end and a fixed knot.
  float tie = oval(p, vec2(247., 365.), vec2(26., 74.)) * smoothstep(285., 400., p.y);
  delta.x += tie * (1.7 * sin(time * 1.55 - 0.6) + look.x);
  vec2 pos = (p + delta) / 512.0;
  gl_Position = vec4(pos.x * 2.0 - 1.0, 1.0 - 2.0 * pos.y, 0.0, 1.0);
}
`;

const fragmentShader = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying mediump vec2 uv;
uniform sampler2D portrait;
uniform sampler2D eyelids;
uniform mediump vec2 look;
uniform float blink;
void main() {
  vec2 p = uv * 512.0;
  vec2 eye = p.x < 246.0 ? vec2(214., 184.) : vec2(275., 154.);
  vec2 d = p - eye;
  // Fade the pupil displacement before it reaches the ink at the outer eyelid.
  float iris = 1.0 - smoothstep(0.46, 1.15, length(d / vec2(11.5, 12.0)));
  vec2 gaze = vec2(2.2 * look.x, 1.6 * look.y);
  vec4 base = texture2D(portrait, uv - iris * (1.0 - blink) * gaze / 512.0);
  vec4 lid = texture2D(eyelids, uv);
  // Reveal the retouched lid from the upper lashes downward to avoid double irises.
  float alongLid = d.y + 0.23 * d.x;
  float sweep = 1.0 - smoothstep(-3.5, 3.5, alongLid - mix(-21., 24., blink));
  float cover = mix(sweep * smoothstep(0., 0.12, blink), 1., smoothstep(0.82, 1., blink));
  gl_FragColor = lid * cover + base * (1.0 - lid.a * cover);
}
`;

export type PuppetFrame = {
  time: number;
  lookX: number;
  lookY: number;
  lagX: number;
  lagY: number;
  blink: number;
  gesture: number;
};

function buildProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) throw Error("Puppet program unavailable");
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexShader],
      [gl.FRAGMENT_SHADER, fragmentShader],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw Error("Puppet shader unavailable");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      const compiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
      if (compiled) gl.attachShader(program, shader);
      gl.deleteShader(shader);
      if (!compiled) throw Error("Puppet shader compilation failed");
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error("Puppet link failed");
    return program;
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
}

function mesh() {
  // 8px cells resolve the cuff, hair roots and jaw without moving an entire cutout.
  const cells = 64;
  const points = new Float32Array((cells + 1) ** 2 * 2);
  const triangles = new Uint16Array(cells * cells * 6);
  let index = 0;
  for (let y = 0; y <= cells; y++) {
    for (let x = 0; x <= cells; x++) {
      const at = y * (cells + 1) + x;
      points[at * 2] = x / cells;
      points[at * 2 + 1] = y / cells;
      if (y < cells && x < cells) {
        const below = at + cells + 1;
        triangles.set([at, below, at + 1, at + 1, below, below + 1], index);
        index += 6;
      }
    }
  }
  return { points, triangles };
}

export function createPuppetRenderer(
  canvas: HTMLCanvasElement,
  openEyes: HTMLImageElement,
  closedEyes: HTMLImageElement,
) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) throw Error("Puppet WebGL unavailable");
  const program = buildProgram(gl);
  const vertices = gl.createBuffer();
  const elements = gl.createBuffer();
  const textures: WebGLTexture[] = [];
  const dispose = () => {
    for (const texture of textures) gl.deleteTexture(texture);
    gl.deleteBuffer(vertices);
    gl.deleteBuffer(elements);
    gl.deleteProgram(program);
  };

  try {
    if (!vertices || !elements) throw Error("Puppet mesh unavailable");
    gl.useProgram(program);
    const { points, triangles } = mesh();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "point");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const [i, image] of [openEyes, closedEyes].entries()) {
      const texture = gl.createTexture();
      if (!texture) throw Error("Puppet texture unavailable");
      textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(program, i === 0 ? "portrait" : "eyelids"), i);
    }
    const time = gl.getUniformLocation(program, "time");
    const look = gl.getUniformLocation(program, "look");
    const lag = gl.getUniformLocation(program, "hairLag");
    const blink = gl.getUniformLocation(program, "blink");
    const gesture = gl.getUniformLocation(program, "gesture");
    return {
      resize(size: number) {
        if (canvas.width !== size || canvas.height !== size)
          canvas.width = canvas.height = size;
        gl.viewport(0, 0, size, size);
      },
      draw(f: PuppetFrame) {
        gl.uniform1f(time, f.time);
        gl.uniform2f(look, f.lookX, f.lookY);
        gl.uniform2f(lag, f.lagX, f.lagY);
        gl.uniform1f(blink, f.blink);
        gl.uniform1f(gesture, f.gesture);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

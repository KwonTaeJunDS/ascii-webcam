import { FONT, MATRIX, RAMP } from '../config';
export async function createGlyphAtlas(gl: WebGL2RenderingContext): Promise<{ texture: WebGLTexture; chars: string; matrixStart: number; matrixCount: number }> {
  const font = new FontFace(FONT.family, `url(${FONT.url})`);
  await font.load(); document.fonts.add(font);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const render = (character: string): Uint8ClampedArray => {
    canvas.width = FONT.tileWidth; canvas.height = FONT.tileHeight;
    context.imageSmoothingEnabled = false; context.font = `${FONT.size}px ${FONT.family}`;
    context.textBaseline = 'top'; context.fillStyle = '#fff'; context.fillText(character, 0, 0);
    return context.getImageData(0, 0, FONT.tileWidth, FONT.tileHeight).data;
  };
  const missing = render('\ufffd');
  const kana = render('\uff66');
  const kanaAvailable = !kana.every((value, i) => value === missing[i]);
  if (!kanaAvailable) console.warn('DotGothic16 half-width kana unavailable; using numbers and symbols.');
  const matrix = kanaAvailable ? MATRIX : '0123456789:.=*+-<>|';
  // Ramp remains contiguous; duplicated symbols deliberately preserve shader indexes.
  const chars = RAMP + '01' + matrix;
  canvas.width = chars.length * FONT.tileWidth; canvas.height = FONT.tileHeight;
  context.imageSmoothingEnabled = false; context.font = `${FONT.size}px ${FONT.family}`; context.textBaseline = 'top'; context.fillStyle = '#fff';
  [...chars].forEach((char,i) => context.fillText(char, i * FONT.tileWidth, 0));
  const rgba = context.getImageData(0,0,canvas.width,canvas.height).data;
  const pixels = new Uint8Array(canvas.width * canvas.height);
  pixels.forEach((_,i) => { pixels[i] = rgba[i*4+3] >= 128 ? 255 : 0; });
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,canvas.width,canvas.height,0,gl.RED,gl.UNSIGNED_BYTE,pixels);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return { texture, chars, matrixStart: RAMP.length+2, matrixCount: matrix.length };
}

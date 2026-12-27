import * as THREE from 'three';

/**
 * Des ombres douces : nettes au pied d'un mur, floues loin de ce qui les fait, comme sous un vrai soleil.
 * On cherche d'abord ce qui cache la lumière et à quelle distance, puis on adoucit d'autant plus que c'est loin.
 *
 * Three.js n'a pas ce réglage : on complète son calcul d'ombre « simple », le seul qui laisse lire les distances.
 * Les scènes qui n'annoncent pas un grand rayon (la Lune) gardent leurs ombres d'avant.
 */

/** Rayon à partir duquel l'ombre est douce, et flou le plus large (en points de la carte d'ombre). */
const SOFT_FROM = 4, WIDEST = 22;

const SOFT = /* glsl */ `
  float softShadow( sampler2D map, vec2 size, float reach, vec3 c ) {
    vec2 texel = 1.0 / size;
    // La pente de la surface, vue de la lumière : sans elle, un sol en biais se ferait de l'ombre à lui-même.
    vec3 dx = dFdx( c ), dy = dFdy( c );
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = abs( det ) > 1e-14 ? vec2( dx.z * dy.y - dy.z * dx.y, dy.z * dx.x - dx.z * dy.x ) / det : vec2( 0.0 );
    slope *= min( 1.0, 2.5 / max( 1e-5, length( slope ) ) );
    float turn = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    float near = 0.0, found = 0.0;
    for ( int i = 0; i < 8; i ++ ) {
      float a = float( i ) * 2.39996323 + turn;
      vec2 off = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / 8.0 ) * ${WIDEST.toFixed(1)} * texel;
      float d = textureLod( map, c.xy + off, 0.0 ).r;
      if ( d < c.z + dot( slope, off ) ) { near += d; found += 1.0; }
    }
    if ( found < 0.5 ) return 1.0;
    float wide = clamp( ( c.z - near / found ) * reach, 1.3, ${WIDEST.toFixed(1)} );
    float lit = 0.0;
    for ( int i = 0; i < 14; i ++ ) {
      float a = float( i ) * 2.39996323 + turn;
      vec2 off = vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / 14.0 ) * wide * texel;
      lit += step( c.z + dot( slope, off ), textureLod( map, c.xy + off, 0.0 ).r );
    }
    return lit / 14.0;
  }
`;

const HEAD = '#else // SHADOWMAP_TYPE_BASIC', READ = 'float depth = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;';

/** Le code d'ombre de Three.js, complété ; null si une mise à jour l'a trop changé (les ombres restent alors simples). */
export function softened(chunk: string): string | null {
  if (!chunk.includes(HEAD) || chunk.split(READ).length !== 2) return null;
  return chunk.replace(HEAD, `${HEAD}\n${SOFT}`).replace(READ, `if ( shadowRadius > ${SOFT_FROM.toFixed(1)} ) return mix( 1.0, softShadow( shadowMap, shadowMapSize, shadowRadius, shadowCoord.xyz ), shadowIntensity );\n${READ}`);
}

let done = false;
/** À appeler avant de préparer les matériaux. */
export function installSoftShadows(): void {
  if (done) return;
  done = true;
  const next = softened(THREE.ShaderChunk.shadowmap_pars_fragment);
  if (next) THREE.ShaderChunk.shadowmap_pars_fragment = next;
}

/** Le rayon à donner à l'ombre : `spread`, largeur du flou pour une unité de distance ; `size`, côté de la carte ; `depth` et `width`, étendue de la carte d'ombre. */
export const softRadius = (spread: number, size: number, depth: number, width: number): number => (spread * size * depth) / width;

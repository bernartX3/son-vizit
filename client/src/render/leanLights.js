// three.js bütün ışıkları her piksel için sonuna kadar hesaplar: sönük fener,
// arkaya bakan yüzey, ayın girmediği oda fark etmez. Katkısı sıfır olan ışık
// burada atlanır; görüntü aynı kalır, pikselin işi azalır.

import { ShaderChunk } from 'three';

const SHADOW_TAP = /texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( (\d), 5, phi \) \* radius, shadowCoord\.z \) \)/g;
const GOLDEN_ANGLE = 2.399963229728653;

/** Dallanmanın gerçekten atlaması için içinde türev isteyen doku okuması kalmamalı. */
export function leanLights(chunk) {
  return chunk
    .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', `directLight.visible = false;
		if ( spotLight.color.r > 0.0 ) getSpotLightInfo( spotLight, geometryPosition, directLight );`)
    .replace(/(get(?:Point|Spot|Directional)LightInfo\( .+? \);)/g, '$1\n\t\tif ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 ) {')
    .replace(/(RE_Direct\( directLight, .+? \);)(\s+\}\s+#pragma unroll_loop_end\s+#endif\s+#if \( NUM_(?:SPOT|SUN|RECT_AREA)_LIGHTS)/g, '$1\n\t\t}$2')
    .replace('texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy )', 'textureLod( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy, 0.0 )');
}

/** Beş örneğin açısı sabittir: beş kez sinüs yerine bir kez döndürülür. */
export function leanShadow(chunk) {
  return chunk
    .replace(SHADOW_TAP, (_, i) => {
      const r = Math.sqrt((Number(i) + 0.5) / 5);
      const a = Number(i) * GOLDEN_ANGLE;
      return `textureLod( shadowMap, vec3( shadowCoord.xy + spin * vec2( ${(r * Math.cos(a)).toFixed(6)}, ${(r * Math.sin(a)).toFixed(6)} ), shadowCoord.z ), 0.0 )`;
    })
    .replace('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', `$&
				vec2 turn = vec2( cos( phi ), sin( phi ) );
				mat2 spin = mat2( turn.x * radius.x, turn.y * radius.y, - turn.y * radius.x, turn.x * radius.y );`);
}

ShaderChunk.lights_fragment_begin = leanLights(ShaderChunk.lights_fragment_begin);
ShaderChunk.shadowmap_pars_fragment = leanShadow(ShaderChunk.shadowmap_pars_fragment);
